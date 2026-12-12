import assert from 'node:assert/strict';
import test from 'node:test';
import { addedFileDiff, gitAction, gitBranches, gitDiff, gitStatus } from '../host/changes.js';
import { BridgeError } from '../host/errors.js';

const WORKSPACE = '/workspace/project';

function reply(stdout = '', stderr = '', exitCode = 0) {
  return { stdout, stderr, exitCode };
}

function scripted(...replies) {
  const calls = [];
  const exec = async request => {
    calls.push(request);
    if (calls.length > replies.length) {
      throw new Error('Unexpected git call: ' + JSON.stringify(request.command));
    }
    const next = replies[calls.length - 1];
    if (next instanceof Error) throw next;
    return next;
  };
  return { exec, calls };
}

const STATUS = [
  '## feature...origin/feature [ahead 2, behind 1]',
  'M  staged.txt',
  ' M unstaged.txt',
  'MM both.txt',
  'R  renamed.txt',
  'old-name.txt',
  '?? new.txt',
  'UU conflict.txt',
  'D  deleted-staged.txt',
  ' D deleted-worktree.txt',
  '!! ignored.txt',
  '',
].join('\0');

test('gitStatus parses branch, ahead/behind, staged, unstaged, untracked, rename, and conflict entries', async () => {
  const { exec, calls } = scripted(reply(STATUS));
  const status = await gitStatus(exec, { workspace: WORKSPACE });

  assert.deepEqual(calls[0].command, ['git', '-C', WORKSPACE, 'status', '--porcelain=v1', '-z', '-b', '--untracked-files=all']);
  assert.equal(status.branch, 'feature');
  assert.equal(status.ahead, 2);
  assert.equal(status.behind, 1);
  assert.equal(status.clean, false);
  assert.deepEqual(status.staged, [
    { path: 'staged.txt', status: 'M' },
    { path: 'both.txt', status: 'M' },
    { path: 'renamed.txt', status: 'R' },
    { path: 'conflict.txt', status: 'U' },
    { path: 'deleted-staged.txt', status: 'D' },
  ]);
  assert.deepEqual(status.unstaged, [
    { path: 'unstaged.txt', status: 'M' },
    { path: 'both.txt', status: 'M' },
    { path: 'conflict.txt', status: 'U' },
    { path: 'deleted-worktree.txt', status: 'D' },
  ]);
  assert.deepEqual(status.untracked, [{ path: 'new.txt' }]);
  // The original path of a rename is consumed, never reported as an entry.
  assert.ok(!status.staged.some(entry => entry.path === 'old-name.txt'));
});

test('gitStatus reports a clean tree, unborn branches, and detached HEAD', async () => {
  const clean = await gitStatus(scripted(reply('## main...origin/main\0')).exec, { workspace: WORKSPACE });
  assert.deepEqual(clean, {
    branch: 'main', ahead: 0, behind: 0, clean: true, staged: [], unstaged: [], untracked: [],
  });

  const unborn = await gitStatus(scripted(
    reply('## No commits yet on main\0A  first.txt\0'),
  ).exec, { workspace: WORKSPACE });
  assert.equal(unborn.branch, 'main');
  assert.equal(unborn.clean, false);
  assert.deepEqual(unborn.staged, [{ path: 'first.txt', status: 'A' }]);

  const detached = await gitStatus(scripted(
    reply('## HEAD (no branch)\0?? loose.txt\0'),
  ).exec, { workspace: WORKSPACE });
  assert.equal(detached.branch, null);
  assert.deepEqual(detached.untracked, [{ path: 'loose.txt' }]);
});

test('an untracked diff preserves blank lines and newline markers within the normal UTF-8 limit', () => {
  assert.deepEqual(addedFileDiff('new doc', { text: 'one\r\n\r\nthree' }), {
    patch: '--- /dev/null\n+++ b/new doc\n@@ -0,0 +1,3 @@\n+one\n+\n+three\n\\ No newline at end of file\n',
    truncated: false,
  });
  assert.equal(addedFileDiff('empty', { text: '' }).patch, '--- /dev/null\n+++ b/empty\n');
  assert.match(addedFileDiff('one', { text: '\n' }).patch, /@@ -0,0 \+1,1 @@\n\+\n$/);
  const long = addedFileDiff('unicode', { text: '汉字'.repeat(50000) });
  assert.equal(long.truncated, true);
  assert.ok(Buffer.byteLength(long.patch) <= 200000);
  assert.equal(long.patch.includes('\ufffd'), false);
  assert.throws(() => addedFileDiff('../outside', { text: '' }), { code: 'invalid_path' });
});

test('gitDiff builds safe argv, supports staged and path-less diffs, and truncates by bytes', async () => {
  const patch = 'diff --git a/a.txt b/a.txt\n--- a/a.txt\n+++ b/a.txt\n@@ -1 +1 @@\n-old\n+new\n';
  const { exec, calls } = scripted(reply(patch), reply(patch), reply(patch));

  const worktree = await gitDiff(exec, { workspace: WORKSPACE, path: 'src/a.js' });
  assert.deepEqual(calls[0].command, [
    'git', '-C', WORKSPACE, 'diff', '--no-color', '-U3', '--', 'src/a.js',
  ]);
  assert.equal(worktree.patch, patch);
  assert.equal(worktree.truncated, false);

  const staged = await gitDiff(exec, { workspace: WORKSPACE, path: 'src/a.js', staged: true });
  assert.deepEqual(calls[1].command, [
    'git', '-C', WORKSPACE, 'diff', '--no-color', '-U3', '--cached', '--', 'src/a.js',
  ]);
  assert.equal(staged.patch, patch);

  await gitDiff(exec, { workspace: WORKSPACE });
  assert.deepEqual(calls[2].command, ['git', '-C', WORKSPACE, 'diff', '--no-color', '-U3', '--']);
});

test('gitDiff truncates at maxBytes without splitting a multi-byte character', async () => {
  const text = 'abc' + 'é'.repeat(10);
  const { exec } = scripted(reply(text));
  const exact = await gitDiff(exec, { workspace: WORKSPACE, maxBytes: 5 });
  assert.equal(exact.patch, 'abcé');
  assert.equal(Buffer.byteLength(exact.patch), 5);
  assert.equal(exact.truncated, true);

  const cut = await gitDiff(scripted(reply(text)).exec, { workspace: WORKSPACE, maxBytes: 4 });
  assert.equal(cut.patch, 'abc');
  assert.ok(cut.patch.isWellFormed());
  assert.equal(cut.truncated, true);

  const whole = await gitDiff(scripted(reply('short')).exec, { workspace: WORKSPACE, maxBytes: 99 });
  assert.deepEqual(whole, { patch: 'short', truncated: false });
});

test('gitDiff rejects unsafe paths and invalid options', async () => {
  for (const path of ['/etc/passwd', '../secret', 'a/../../b.txt', 'C:\\Windows\\win.ini']) {
    await assert.rejects(gitDiff(scripted().exec, { workspace: WORKSPACE, path }), { code: 'invalid_path' });
  }
  await assert.rejects(gitDiff(scripted().exec, { workspace: WORKSPACE, staged: 'yes' }), { code: 'invalid_request' });
  await assert.rejects(gitDiff(scripted().exec, { workspace: WORKSPACE, maxBytes: 0 }), { code: 'invalid_request' });
  await assert.rejects(gitDiff(scripted().exec, { workspace: 'relative/dir' }), { code: 'invalid_workspace' });
});

test('gitAction runs stage, unstage, stageAll, and unstageAll with argv arrays', async () => {
  const stage = scripted(reply());
  assert.deepEqual(await gitAction(stage.exec, { workspace: WORKSPACE, action: 'stage', paths: ['a.txt', 'dir/b.txt'] }), { ok: true });
  assert.deepEqual(stage.calls[0].command, ['git', '-C', WORKSPACE, 'add', '--', 'a.txt', 'dir/b.txt']);

  const unstage = scripted(reply());
  assert.deepEqual(await gitAction(unstage.exec, { workspace: WORKSPACE, action: 'unstage', paths: ['a.txt'] }), { ok: true });
  assert.deepEqual(unstage.calls[0].command, ['git', '-C', WORKSPACE, 'reset', '--', 'a.txt']);

  const stageAll = scripted(reply());
  assert.deepEqual(await gitAction(stageAll.exec, { workspace: WORKSPACE, action: 'stageAll' }), { ok: true });
  assert.deepEqual(stageAll.calls[0].command, ['git', '-C', WORKSPACE, 'add', '-A']);

  const unstageAll = scripted(reply());
  assert.deepEqual(await gitAction(unstageAll.exec, { workspace: WORKSPACE, action: 'unstageAll' }), { ok: true });
  assert.deepEqual(unstageAll.calls[0].command, ['git', '-C', WORKSPACE, 'reset']);
});

test('gitAction revert verifies tracking before restoring files', async () => {
  const { exec, calls } = scripted(reply('a.txt\n', '', 0), reply());
  assert.deepEqual(await gitAction(exec, { workspace: WORKSPACE, action: 'revert', paths: ['a.txt'] }), { ok: true });
  assert.deepEqual(calls[0].command, ['git', '-C', WORKSPACE, 'ls-files', '--error-unmatch', '--', 'a.txt']);
  assert.deepEqual(calls[1].command, ['git', '-C', WORKSPACE, 'restore', '--source=HEAD', '--staged', '--worktree', '--', 'a.txt']);

  const missing = scripted(reply('', 'error: pathspec \'nope.txt\' did not match any file(s) known to git', 1));
  await assert.rejects(
    gitAction(missing.exec, { workspace: WORKSPACE, action: 'revert', paths: ['nope.txt'] }),
    { code: 'not_tracked' },
  );
  assert.equal(missing.calls.length, 1, 'checkout must not run for an untracked path');

  const broken = scripted(reply('', 'fatal: not a git repository (or any of the parent directories): .git', 128));
  await assert.rejects(
    gitAction(broken.exec, { workspace: WORKSPACE, action: 'revert', paths: ['a.txt'] }),
    { code: 'git_failed' },
  );
});

test('gitAction rejects invalid actions, empty path lists, and unsafe paths', async () => {
  await assert.rejects(gitAction(scripted().exec, { workspace: WORKSPACE, action: 'push' }), { code: 'invalid_action' });
  await assert.rejects(gitAction(scripted().exec, { workspace: WORKSPACE, action: 'stage' }), { code: 'invalid_path' });
  await assert.rejects(gitAction(scripted().exec, { workspace: WORKSPACE, action: 'stage', paths: [] }), { code: 'invalid_path' });
  await assert.rejects(
    gitAction(scripted().exec, { workspace: WORKSPACE, action: 'stage', paths: ['/abs.txt'] }),
    { code: 'invalid_path' },
  );
  await assert.rejects(
    gitAction(scripted().exec, { workspace: WORKSPACE, action: 'stage', paths: ['a/../b.txt'] }),
    { code: 'invalid_path' },
  );
  await assert.rejects(
    gitAction(scripted().exec, { workspace: WORKSPACE, action: 'stage', paths: 'a.txt' }),
    { code: 'invalid_path' },
  );
});

test('gitAction surfaces git failures and translates unstage without HEAD', async () => {
  const failed = scripted(reply('', 'fatal: pathspec did not match', 128));
  await assert.rejects(
    gitAction(failed.exec, { workspace: WORKSPACE, action: 'stage', paths: ['a.txt'] }),
    error => error.code === 'git_failed' && /fatal: pathspec did not match/.test(error.message),
  );

  const unborn = scripted(reply('', "fatal: Failed to resolve 'HEAD' as a valid ref.", 128));
  await assert.rejects(
    gitAction(unborn.exec, { workspace: WORKSPACE, action: 'unstageAll' }),
    { code: 'no_head' },
  );
});

test('gitAction propagates an injected approval error unchanged', async () => {
  const { exec } = scripted(new BridgeError('canceled', 'The command was not approved.'));
  await assert.rejects(
    gitAction(exec, { workspace: WORKSPACE, action: 'stageAll' }),
    { code: 'canceled' },
  );
});

test('gitBranches marks the checked-out branch and tolerates a detached or unborn HEAD', async () => {
  const normal = scripted(reply('main\nfeature\n\n'), reply('feature\n'));
  assert.deepEqual(await gitBranches(normal.exec, { workspace: WORKSPACE }), {
    branches: [{ name: 'main', current: false }, { name: 'feature', current: true }],
  });
  assert.deepEqual(normal.calls[0].command, ['git', '-C', WORKSPACE, 'branch', '--format=%(refname:short)']);
  assert.deepEqual(normal.calls[1].command, ['git', '-C', WORKSPACE, 'rev-parse', '--abbrev-ref', 'HEAD']);

  const detached = await gitBranches(scripted(reply('main\n'), reply('HEAD\n')).exec, { workspace: WORKSPACE });
  assert.deepEqual(detached, { branches: [{ name: 'main', current: false }] });

  const unborn = await gitBranches(
    scripted(reply(''), reply('HEAD\n', "fatal: ambiguous argument 'HEAD'", 128)).exec,
    { workspace: WORKSPACE },
  );
  assert.deepEqual(unborn, { branches: [] });

  await assert.rejects(
    gitBranches(scripted(reply('', 'fatal: not a git repository', 128)).exec, { workspace: WORKSPACE }),
    { code: 'git_failed' },
  );
});
