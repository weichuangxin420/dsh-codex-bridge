import nodePath from 'node:path';
import { BridgeError } from './errors.js';

const DEFAULT_DIFF_BYTES = 200_000;
const WORKSPACE_MAX = 2048;
const PATH_MAX = 1024;
const WORKSPACE_CONTROLS = /[\x00-\x1f]/;
const PATH_CONTROLS = /[\x00-\x1f:]/;
const ACTIONS = new Set(['stage', 'unstage', 'stageAll', 'unstageAll', 'revert']);
const PATH_ACTIONS = new Set(['stage', 'unstage', 'revert']);
// Unmerged status pairs from git-status(1). Both sides are shown as conflicts.
const CONFLICTS = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU']);
const NO_HEAD = /HEAD|ambiguous argument|unknown revision|failed to resolve/i;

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

function relativePathOf(value) {
  if (typeof value !== 'string' || !value || value.length > PATH_MAX || PATH_CONTROLS.test(value)
    || nodePath.posix.isAbsolute(value) || nodePath.win32.isAbsolute(value)) {
    throw new BridgeError('invalid_path', 'Use a relative path inside the workspace.');
  }
  if (value.split(/[\\/]/).some(part => part === '..')) {
    throw new BridgeError('invalid_path', 'The path is outside the workspace.');
  }
  return value;
}

function pathsOf(paths, { required }) {
  if (paths === undefined || paths === null) paths = [];
  if (!Array.isArray(paths)) throw new BridgeError('invalid_path', 'Paths must be an array.');
  const list = paths.map(relativePathOf);
  if (required && list.length === 0) {
    throw new BridgeError('invalid_path', 'Choose at least one workspace path.');
  }
  return list;
}

function failure(args, stderr, exitCode) {
  const detail = (stderr ?? '').trim().slice(0, 800) || 'exit code ' + exitCode;
  return new BridgeError('git_failed', 'git ' + args[0] + ' failed: ' + detail);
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

function parseBranchHeader(info) {
  if (info === 'HEAD (no branch)') return { branch: null, ahead: 0, behind: 0 };
  if (info.startsWith('No commits yet on ')) {
    return { branch: info.slice('No commits yet on '.length).trim() || null, ahead: 0, behind: 0 };
  }
  if (info.startsWith('Initial commit on ')) {
    return { branch: info.slice('Initial commit on '.length).trim() || null, ahead: 0, behind: 0 };
  }
  let rest = info;
  let ahead = 0;
  let behind = 0;
  const bracket = rest.lastIndexOf(' [');
  if (bracket !== -1 && rest.endsWith(']')) {
    const flags = rest.slice(bracket + 2, -1);
    rest = rest.slice(0, bracket);
    for (const flag of flags.split(',')) {
      const trimmed = flag.trim();
      const aheadMatch = /^ahead (\d+)$/.exec(trimmed);
      const behindMatch = /^behind (\d+)$/.exec(trimmed);
      if (aheadMatch) ahead = Number(aheadMatch[1]);
      if (behindMatch) behind = Number(behindMatch[1]);
    }
  }
  const dots = rest.indexOf('...');
  const branch = (dots === -1 ? rest : rest.slice(0, dots)).trim();
  return { branch: branch || null, ahead, behind };
}

function parseStatus(stdout) {
  const chunks = stdout.split('\0');
  let branch = null;
  let ahead = 0;
  let behind = 0;
  const staged = [];
  const unstaged = [];
  const untracked = [];
  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index];
    if (!chunk) continue;
    if (chunk.startsWith('## ')) {
      ({ branch, ahead, behind } = parseBranchHeader(chunk.slice(3).trim()));
      continue;
    }
    if (chunk.length < 4) continue;
    const x = chunk[0];
    const y = chunk[1];
    const file = chunk.slice(3);
    if (!file) continue;
    if (x === '?' && y === '?') {
      untracked.push({ path: file });
      continue;
    }
    if (x === '!' && y === '!') continue;
    if (x === 'R' || x === 'C' || y === 'R' || y === 'C') index += 1; // Skip the original path.
    if (CONFLICTS.has(x + y)) {
      staged.push({ path: file, status: 'U' });
      unstaged.push({ path: file, status: 'U' });
      continue;
    }
    if (x !== ' ' && x !== '?') staged.push({ path: file, status: x });
    if (y !== ' ' && y !== '?') unstaged.push({ path: file, status: y });
  }
  return {
    branch, ahead, behind,
    clean: staged.length === 0 && unstaged.length === 0 && untracked.length === 0,
    staged, unstaged, untracked,
  };
}

/** Read the porcelain status of the workspace. */
export async function gitStatus(exec, { workspace } = {}) {
  const root = workspaceOf(workspace);
  const { stdout } = await git(exec, root, ['status', '--porcelain=v1', '-z', '-b', '--untracked-files=all']);
  return parseStatus(stdout);
}

function truncateBytes(text, maxBytes) {
  const bytes = Buffer.from(text, 'utf8');
  if (bytes.length <= maxBytes) return { patch: text, truncated: false };
  let end = maxBytes;
  if ((bytes[end] & 0xc0) === 0x80) {
    // Do not split a multi-byte UTF-8 sequence at the byte limit.
    while (end > 0 && (bytes[end] & 0xc0) === 0x80) end -= 1;
  }
  return { patch: bytes.subarray(0, end).toString('utf8'), truncated: true };
}

// Git's ordinary worktree diff omits untracked files. Render a local preview
// against an empty file without writing anything to the index.
export function addedFileDiff(path, { text, truncated }) {
  const file = relativePathOf(path);
  const complete = !truncated && text.length <= DEFAULT_DIFF_BYTES;
  const content = text.slice(0, DEFAULT_DIFF_BYTES).replace(/\r\n/g, '\n');
  const body = content.replace(/\n$/, '');
  const count = content ? 1 + (body.match(/\n/g)?.length ?? 0) : 0;
  let patch = '--- /dev/null\n+++ b/' + file + '\n';
  if (count) {
    patch += '@@ -0,0 +1,' + count + ' @@\n+' + body.replace(/\n/g, '\n+') + '\n';
    if (complete && !content.endsWith('\n')) patch += '\\ No newline at end of file\n';
  }
  const result = truncateBytes(patch, DEFAULT_DIFF_BYTES);
  return { patch: result.patch, truncated: result.truncated || !complete };
}

/** Read a unified diff, truncated to at most maxBytes of UTF-8 output. */
export async function gitDiff(exec, { workspace, path, staged = false, maxBytes = DEFAULT_DIFF_BYTES } = {}) {
  const root = workspaceOf(workspace);
  if (typeof staged !== 'boolean') throw new BridgeError('invalid_request', 'staged must be a boolean.');
  if (!Number.isInteger(maxBytes) || maxBytes < 1) {
    throw new BridgeError('invalid_request', 'maxBytes must be a positive integer.');
  }
  const file = typeof path === 'string' && path !== '' ? relativePathOf(path) : null;
  const { stdout } = await git(exec, root, [
    'diff', '--no-color', '-U3', ...(staged ? ['--cached'] : []), '--', ...(file ? [file] : []),
  ]);
  return truncateBytes(stdout, maxBytes);
}

async function unstage(exec, root, paths) {
  const args = ['reset', ...(paths.length ? ['--', ...paths] : [])];
  const result = await git(exec, root, args, { allowFailure: true });
  if (result.exitCode === 0) return;
  if (NO_HEAD.test(result.stderr)) {
    throw new BridgeError('no_head', 'This repository has no commits yet; unstaging is unavailable until the first commit.');
  }
  throw failure(args, result.stderr, result.exitCode);
}

/** Stage, unstage, or revert workspace paths. */
export async function gitAction(exec, { workspace, action, paths = [] } = {}) {
  const root = workspaceOf(workspace);
  if (typeof action !== 'string' || !ACTIONS.has(action)) {
    throw new BridgeError('invalid_action', 'Choose stage, unstage, stageAll, unstageAll, or revert.');
  }
  const list = pathsOf(paths, { required: PATH_ACTIONS.has(action) });
  switch (action) {
    case 'stage':
      await git(exec, root, ['add', '--', ...list]);
      break;
    case 'unstage':
      await unstage(exec, root, list);
      break;
    case 'stageAll':
      await git(exec, root, ['add', '-A']);
      break;
    case 'unstageAll':
      await unstage(exec, root, []);
      break;
    case 'revert': {
      for (const file of list) {
        const tracked = await git(exec, root, ['ls-files', '--error-unmatch', '--', file], { allowFailure: true });
        if (tracked.exitCode !== 0) {
          if (/not a git repository/i.test(tracked.stderr)) {
            throw failure(['ls-files'], tracked.stderr, tracked.exitCode);
          }
          throw new BridgeError('not_tracked', 'Only tracked files can be reverted.');
        }
      }
      // `restore --staged --worktree` reverts both sides, so staged changes are not a no-op.
      const restored = await git(exec, root, ['restore', '--source=HEAD', '--staged', '--worktree', '--', ...list],
        { allowFailure: true });
      if (restored.exitCode !== 0) {
        if (NO_HEAD.test(restored.stderr)) {
          throw new BridgeError('no_head', 'This repository has no commits yet; reverting is unavailable until the first commit.');
        }
        throw failure(['restore'], restored.stderr, restored.exitCode);
      }
      break;
    }
    default:
      throw new BridgeError('invalid_action', 'Choose stage, unstage, stageAll, unstageAll, or revert.');
  }
  return { ok: true };
}

/** List local branches and mark the checked-out one. */
export async function gitBranches(exec, { workspace } = {}) {
  const root = workspaceOf(workspace);
  const { stdout } = await git(exec, root, ['branch', '--format=%(refname:short)']);
  const names = [...new Set(stdout.split('\n').map(line => line.trim()).filter(Boolean))];
  const head = await git(exec, root, ['rev-parse', '--abbrev-ref', 'HEAD'], { allowFailure: true });
  const current = head.exitCode === 0 ? head.stdout.trim() || null : null;
  return { branches: names.map(name => ({ name, current: name === current })) };
}
