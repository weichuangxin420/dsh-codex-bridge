import { mkdir, readFile, writeFile } from 'node:fs/promises';
import nodePath from 'node:path';
import { BridgeError } from './errors.js';

const NAME_PATTERN = /^[a-z0-9][a-z0-9._-]{0,40}$/;
const WORKTREE_ROOT = '.codex/worktrees';
const EXCLUDE_ENTRIES = new Set(['.codex', '.codex/']);
const WORKSPACE_MAX = 2048;
const PATH_MAX = 4096;
const WORKSPACE_CONTROLS = /[\x00-\x1f]/;
const PATH_CONTROLS = /[\x00-\x1f]/;

/**
 * `exec` is injected by the host and receives an argv array, never a shell string:
 *   exec({ command: string[], cwd?: string, timeoutMs?: number })
 *     -> Promise<{ stdout: string, stderr: string, exitCode: number }>
 */
function workspaceOf(workspace) {
  if (typeof workspace !== 'string' || !workspace || workspace.length > WORKSPACE_MAX
    || WORKSPACE_CONTROLS.test(workspace) || !nodePath.isAbsolute(workspace)) {
    throw new BridgeError('invalid_workspace', 'Choose an absolute workspace directory.');
  }
  return workspace;
}

function failure(args, stderr, exitCode) {
  const detail = (stderr ?? '').trim().slice(0, 800) || 'exit code ' + exitCode;
  return new BridgeError('git_failed', 'git ' + args.filter(arg => arg !== '--').slice(0, 2).join(' ')
    + ' failed: ' + detail);
}

async function git(exec, workspace, args, { allowFailure = false } = {}) {
  let result;
  try {
    result = await exec({ command: ['git', '-C', workspace, ...args] });
  } catch (error) {
    if (error instanceof BridgeError) throw error;
    throw new BridgeError('git_failed', 'Git could not run: '
      + (error instanceof Error ? error.message : String(error)).slice(0, 800));
  }
  const stdout = typeof result?.stdout === 'string' ? result.stdout : '';
  const stderr = typeof result?.stderr === 'string' ? result.stderr : '';
  const exitCode = Number.isInteger(result?.exitCode) ? result.exitCode : 1;
  if (exitCode !== 0 && !allowFailure) throw failure(args, stderr, exitCode);
  return { stdout, stderr, exitCode };
}

function normalized(value) {
  const resolved = nodePath.resolve(value);
  return process.platform === 'win32' ? resolved.replaceAll('\\', '/').toLowerCase() : resolved;
}

function includesPath(parent, child) {
  const base = normalized(parent);
  const target = normalized(child);
  return target === base || target.startsWith(base.endsWith('/') ? base : base + '/');
}

function parseWorktrees(stdout) {
  const worktrees = [];
  let record = null;
  const flush = () => {
    if (record) worktrees.push(record);
    record = null;
  };
  for (const line of stdout.split('\n')) {
    if (line === '') {
      flush();
      continue;
    }
    const space = line.indexOf(' ');
    const key = space === -1 ? line : line.slice(0, space);
    const value = space === -1 ? '' : line.slice(space + 1);
    if (key === 'worktree') {
      flush();
      if (value) record = { path: value, head: null, branch: null, bare: false };
      continue;
    }
    if (!record) continue;
    if (key === 'HEAD') record.head = value || null;
    else if (key === 'branch') record.branch = value.replace(/^refs\/heads\//, '') || null;
    else if (key === 'bare') record.bare = true;
  }
  flush();
  return worktrees;
}

/** List the Git worktrees of the workspace. */
export async function worktreeList(exec, { workspace } = {}) {
  const root = workspaceOf(workspace);
  const { stdout } = await git(exec, root, ['worktree', 'list', '--porcelain']);
  return {
    worktrees: parseWorktrees(stdout).map(record => ({
      path: record.path,
      branch: record.branch,
      head: record.head,
      current: includesPath(record.path, root),
      bare: record.bare,
    })),
  };
}

async function appendExclude(root) {
  try {
    const file = nodePath.join(root, '.git', 'info', 'exclude');
    let text = '';
    try {
      text = await readFile(file, 'utf8');
    } catch (error) {
      if (error?.code !== 'ENOENT') return; // A linked worktree has a .git file; leave it alone.
    }
    if (text.split(/\r?\n/).some(line => EXCLUDE_ENTRIES.has(line.trim()))) return;
    const separator = text && !text.endsWith('\n') ? '\n' : '';
    await mkdir(nodePath.dirname(file), { recursive: true });
    await writeFile(file, text + separator + '.codex/\n');
  } catch {
    // Tracking .codex/ in .git/info/exclude is best-effort; the worktree already exists.
  }
}

/** Create a branch-backed worktree under <workspace>/.codex/worktrees/<name>. */
export async function worktreeCreate(exec, { workspace, name } = {}) {
  const root = workspaceOf(workspace);
  if (typeof name !== 'string' || !NAME_PATTERN.test(name)) {
    throw new BridgeError('invalid_name', 'Use 1-41 lowercase letters, digits, dots, dashes, or underscores, starting with a letter or digit.');
  }
  const directory = nodePath.join(root, ...WORKTREE_ROOT.split('/'));
  const target = nodePath.join(directory, name);
  const branch = 'codex/' + name;
  await mkdir(directory, { recursive: true }).catch(() => {});
  await git(exec, root, ['worktree', 'add', '-b', branch, '--', target]);
  await appendExclude(root);
  return { path: target, branch };
}

/** Remove a worktree that Git reports for this workspace, but never the main workspace. */
export async function worktreeRemove(exec, { workspace, path, force = false } = {}) {
  const root = workspaceOf(workspace);
  if (typeof force !== 'boolean') throw new BridgeError('invalid_request', 'force must be a boolean.');
  if (typeof path !== 'string' || !path || path.length > PATH_MAX
    || PATH_CONTROLS.test(path) || !nodePath.isAbsolute(path)) {
    throw new BridgeError('invalid_path', 'Choose an absolute worktree path.');
  }
  const { worktrees } = await worktreeList(exec, { workspace: root });
  const match = worktrees.find(entry => normalized(entry.path) === normalized(path));
  if (!match) throw new BridgeError('worktree_not_found', 'This path is not a Git worktree of the current workspace.');
  if (includesPath(match.path, root)) {
    throw new BridgeError('invalid_path', 'The main workspace cannot be removed.');
  }
  await git(exec, root, ['worktree', 'remove', ...(force ? ['--force'] : []), '--', match.path]);
  return { ok: true };
}
