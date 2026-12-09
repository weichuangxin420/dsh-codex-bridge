import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { createLocalTools, resolveWorkspace } from '../host/local-tools.js';

const exec = promisify(execFile);
const signal = () => new AbortController().signal;

async function workspace(t) {
  const home = await mkdtemp(path.join(tmpdir(), 'bridge-tools-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const root = path.join(home, 'project with spaces');
  await mkdir(root);
  return { home, root: await resolveWorkspace(root) };
}

test('lists a bounded local directory and reads Unicode text', async t => {
  const { root } = await workspace(t);
  await mkdir(path.join(root, 'src'));
  await writeFile(path.join(root, 'src', '笔记.txt'), '窗口 🦆');
  await writeFile(path.join(root, '.env.local'), 'secret');
  const prepare = createLocalTools({ run: assert.fail });
  const list = await prepare('local_list_files', {}, root);
  assert.deepEqual((await list.execute(signal())).entries, [{ name: 'src', type: 'directory' }]);
  const read = await prepare('local_read_file', { path: 'src/笔记.txt' }, root);
  assert.deepEqual(await read.execute(signal()), { path: 'src/笔记.txt', text: '窗口 🦆', truncated: false });
});

test('forwards a cross-sandbox mode to the shell runner', async t => {
  const { root } = await workspace(t);
  let seen;
  const prepare = createLocalTools({ run: async spec => {
    seen = spec;
    return { stdout: { text: '' }, stderr: { text: '' }, exitCode: 0 };
  } });
  const tool = await prepare('local_git_status', {}, root, { sandboxMode: 'danger-full-access' });
  await tool.execute(signal());
  assert.equal(seen.sandboxMode, 'danger-full-access');
});

test('rejects traversal, drive paths, UNC paths, credential paths and unknown fields', async t => {
  const { root } = await workspace(t);
  const prepare = createLocalTools({ run: assert.fail });
  for (const file of ['../file', '..\\file', '/tmp/file', 'C:\\Windows\\file', 'C:alternate', '\\\\server\\share', '.git/config', '.env.production']) {
    await assert.rejects(prepare('local_read_file', { path: file }, root), { code: 'invalid_path' });
  }
  await assert.rejects(prepare('local_git_status', { command: 'custom' }, root), { code: 'invalid_arguments' });
  await assert.rejects(prepare('shell', { argv: [] }, root), { code: 'unknown_tool' });
});

test('rejects targets outside the workspace through links', async t => {
  const { home, root } = await workspace(t);
  const external = path.join(home, 'outside');
  await mkdir(external);
  await writeFile(path.join(external, 'outside.txt'), 'outside');
  await symlink(external, path.join(root, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
  const prepare = createLocalTools({ run: assert.fail });
  await assert.rejects(prepare('local_read_file', { path: 'linked/outside.txt' }, root), { code: 'invalid_path' });
  await assert.rejects(prepare('local_list_files', { path: 'linked' }, root), { code: 'invalid_path' });
});

test('checks prepared paths again before reading, listing, or running tests', async t => {
  const { home, root } = await workspace(t);
  const project = path.join(root, 'project');
  await mkdir(project);
  await writeFile(path.join(project, 'package.json'), '{}');
  const prepare = createLocalTools({ run: assert.fail });
  const operations = [
    await prepare('local_read_file', { path: 'project/package.json' }, root),
    await prepare('local_list_files', { path: 'project' }, root),
    await prepare('local_run_tests', { path: 'project', preset: 'npm-test' }, root),
  ];
  const moved = path.join(home, 'moved');
  await rename(project, moved);
  await symlink(moved, project, process.platform === 'win32' ? 'junction' : 'dir');
  for (const operation of operations) {
    await assert.rejects(operation.execute(signal()), { code: 'invalid_path' });
  }
});

test('rejects binary input and truncates large UTF-8 text', async t => {
  const { root } = await workspace(t);
  await writeFile(path.join(root, 'binary'), Buffer.from([1, 0, 2]));
  await writeFile(path.join(root, 'big.txt'), '🧪abc'.repeat(9_000));
  const prepare = createLocalTools({ run: assert.fail });
  const bin = await prepare('local_read_file', { path: 'binary' }, root);
  await assert.rejects(bin.execute(signal()), { code: 'invalid_text' });
  const read = await prepare('local_read_file', { path: 'big.txt' }, root);
  assert.equal((await read.execute(signal())).truncated, true);
});

test('runs the fixed Git program against a real local checkout', async t => {
  const { root } = await workspace(t);
  await exec('git', ['init', '-q', root]);
  await writeFile(path.join(root, 'fixture.txt'), 'local fixture');
  const prepare = createLocalTools({ run: async spec => {
    assert.equal(spec.write, false);
    assert.equal(spec.workdir, root);
    const { stdout, stderr } = await exec('git', spec.command.split(' ').slice(1), { cwd: spec.workdir, signal: spec.signal });
    return { exitCode: 0, stdout: { text: stdout }, stderr: { text: stderr } };
  } });
  const op = await prepare('local_git_status', {}, root);
  assert.match((await op.execute(signal())).stdout, /\?\? fixture\.txt/);
});

test('selects fixed Windows and macOS test commands with a directory and approval', async t => {
  const { root } = await workspace(t);
  await writeFile(path.join(root, 'package.json'), '{}');
  await writeFile(path.join(root, 'pom.xml'), '<project/>');
  for (const [platform, npm, maven] of [
    ['win32', 'npm.cmd test', 'mvn.cmd test'],
    ['darwin', 'npm test', 'mvn test'],
  ]) {
    const prepare = createLocalTools({ platform, run: assert.fail });
    for (const [preset, command] of [['npm-test', npm], ['maven-test', maven]]) {
      const op = await prepare('local_run_tests', { preset }, root);
      assert.equal(op.command, command);
      assert.equal(op.approval, true);
      assert.equal(op.workdir, root);
    }
    await assert.rejects(prepare('local_run_tests', { preset: 'npm-test && ls' }, root), { code: 'unknown_test_preset' });
  }
});

test('prepares the exact multiline command, timeout and directory for approval', async t => {
  const { root } = await workspace(t);
  const project = path.join(root, 'local project');
  await mkdir(project);
  const command = '  echo first\r\n\techo second';
  const abort = signal();
  const progress = () => {};
  const runs = [];
  const prepare = createLocalTools({ run: async task => {
    runs.push(task);
    return { exitCode: 7, timedOut: true, timeoutMs: 30_000, stdout: { text: 'local output' }, stderr: { text: 'local error' } };
  } });
  const operation = await prepare('local_run_command', { command, path: 'local project', timeoutSeconds: 45 }, root);
  assert.equal(operation.command, command);
  assert.equal(operation.workdir, project);
  assert.equal(operation.timeoutSeconds, 45);
  assert.equal(operation.approval, true);
  assert.deepEqual(runs, []);
  const result = await operation.execute(abort, progress);
  assert.deepEqual(runs, [{
    command, workdir: project, root, signal: abort, write: true, timeoutMs: 45_000, trustWorkspaceGit: true, onOutput: progress,
  }]);
  assert.equal(result.exitCode, 7);
  assert.equal(result.stdout, 'local output');
  assert.equal(result.stderr, 'local error');
  assert.equal(result.timedOut, true);
  assert.equal(result.timeoutMs, 30_000);
});

test('rejects hidden command controls, unbounded timeouts and directories outside the workspace', async t => {
  const { root } = await workspace(t);
  await writeFile(path.join(root, 'file.txt'), 'not a directory');
  const prepare = createLocalTools({ run: assert.fail });
  for (const command of ['', '   ', '\u001becho hello', 'echo a\recho b', 'echo \u202ehello', '🧪'.repeat(2500)]) {
    await assert.rejects(prepare('local_run_command', { command }, root), { code: 'invalid_command' });
  }
  for (const timeoutSeconds of [0, 601, 1.5, '60']) {
    await assert.rejects(prepare('local_run_command', { command: 'echo hello', timeoutSeconds }, root), { code: 'invalid_command_timeout' });
  }
  await assert.rejects(prepare('local_run_command', { command: 'echo hello', path: '..' }, root), { code: 'invalid_path' });
  await assert.rejects(prepare('local_run_command', { command: 'echo hello', path: 'file.txt' }, root), { code: 'invalid_command_directory' });
  const operation = await prepare('local_run_command', { command: 'echo hello' }, root);
  assert.equal(operation.timeoutSeconds, 180);
  assert.equal(operation.workdir, root);
});

test('does not execute an approved command in a directory replaced at the same path', async t => {
  const { root } = await workspace(t);
  const project = path.join(root, 'src');
  await mkdir(project);
  const prepare = createLocalTools({ run: assert.fail });
  const operation = await prepare('local_run_command', { command: 'echo hello', path: 'src' }, root);
  await rename(project, path.join(root, 'before'));
  await mkdir(project);
  await assert.rejects(operation.execute(signal()), { code: 'invalid_command_directory' });
});
