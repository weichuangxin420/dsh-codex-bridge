import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';
import test from 'node:test';
import { BridgeError } from '../host/errors.js';
import { worktreeCreate, worktreeList, worktreeRemove } from '../host/worktrees.js';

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

const LIST = [
  'worktree /workspace/project',
  'HEAD 1111111111111111111111111111111111111111',
  'branch refs/heads/main',
  '',
  'worktree /workspace/project/.codex/worktrees/fix-login',
  'HEAD 2222222222222222222222222222222222222222',
  'branch refs/heads/codex/fix-login',
  '',
  'worktree /workspace/project/.codex/worktrees/detached',
  'HEAD 3333333333333333333333333333333333333333',
  'detached',
  '',
  'worktree /workspace/project/.codex/worktrees/bare',
  'bare',
  '',
].join('\n');

test('worktreeList parses porcelain records and marks the current worktree', async () => {
  const { exec, calls } = scripted(reply(LIST));
  const result = await worktreeList(exec, { workspace: WORKSPACE });

  assert.deepEqual(calls[0].command, ['git', '-C', WORKSPACE, 'worktree', 'list', '--porcelain']);
  assert.deepEqual(result, { worktrees: [
    {
      path: '/workspace/project',
      branch: 'main',
      head: '1111111111111111111111111111111111111111',
      current: true,
      bare: false,
    },
    {
      path: '/workspace/project/.codex/worktrees/fix-login',
      branch: 'codex/fix-login',
      head: '2222222222222222222222222222222222222222',
      current: false,
      bare: false,
    },
    {
      path: '/workspace/project/.codex/worktrees/detached',
      branch: null,
      head: '3333333333333333333333333333333333333333',
      current: false,
      bare: false,
    },
    {
      path: '/workspace/project/.codex/worktrees/bare',
      branch: null,
      head: null,
      current: false,
      bare: true,
    },
  ] });
});

test('worktreeList treats a workspace inside a worktree as current and rejects a relative workspace', async () => {
  const { exec } = scripted(reply([
    'worktree /workspace/project',
    'HEAD aaa',
    'branch refs/heads/main',
    '',
  ].join('\n')));
  const result = await worktreeList(exec, { workspace: '/workspace/project/packages/app' });
  assert.equal(result.worktrees[0].current, true);

  await assert.rejects(worktreeList(scripted().exec, { workspace: 'relative' }), { code: 'invalid_workspace' });
});

test('worktreeCreate derives the path and branch and runs git worktree add', async () => {
  const { exec, calls } = scripted(reply());
  const result = await worktreeCreate(exec, { workspace: WORKSPACE, name: 'fix-login' });

  assert.deepEqual(result, {
    path: '/workspace/project/.codex/worktrees/fix-login',
    branch: 'codex/fix-login',
  });
  assert.deepEqual(calls[0].command, [
    'git', '-C', WORKSPACE, 'worktree', 'add', '-b', 'codex/fix-login', '--',
    '/workspace/project/.codex/worktrees/fix-login',
  ]);
});

test('worktreeCreate rejects invalid names without running git', async () => {
  for (const name of ['Fix', '.hidden', '-dash', 'a b', 'a/b', '', 'a'.repeat(42), null, 7]) {
    const { exec, calls } = scripted();
    await assert.rejects(worktreeCreate(exec, { workspace: WORKSPACE, name }), { code: 'invalid_name' });
    assert.equal(calls.length, 0);
  }
  const longest = 'a'.repeat(41);
  const { exec, calls } = scripted(reply());
  await worktreeCreate(exec, { workspace: WORKSPACE, name: longest });
  assert.equal(calls.length, 1);
});

test('worktreeCreate appends .codex/ to .git/info/exclude idempotently', async () => {
  const workspace = await mkdtemp(nodePath.join(tmpdir(), 'dshcb-worktrees-'));
  try {
    await mkdir(nodePath.join(workspace, '.git', 'info'), { recursive: true });
    const exclude = nodePath.join(workspace, '.git', 'info', 'exclude');
    await writeFile(exclude, 'node_modules');

    const { exec, calls } = scripted(reply(), reply());
    const created = await worktreeCreate(exec, { workspace, name: 'first' });
    assert.deepEqual(calls[0].command, [
      'git', '-C', workspace, 'worktree', 'add', '-b', 'codex/first', '--', created.path,
    ]);
    assert.equal(await readFile(exclude, 'utf8'), 'node_modules\n.codex/\n');

    await worktreeCreate(exec, { workspace, name: 'second' });
    const text = await readFile(exclude, 'utf8');
    assert.equal(text, 'node_modules\n.codex/\n');
    assert.equal(text.split('\n').filter(line => line === '.codex/').length, 1);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test('worktreeCreate leaves an existing .codex/ exclude entry untouched', async () => {
  const workspace = await mkdtemp(nodePath.join(tmpdir(), 'dshcb-worktrees-'));
  try {
    await mkdir(nodePath.join(workspace, '.git', 'info'), { recursive: true });
    const exclude = nodePath.join(workspace, '.git', 'info', 'exclude');
    const original = 'node_modules\n.codex/\n';
    await writeFile(exclude, original);

    await worktreeCreate(scripted(reply()).exec, { workspace, name: 'again' });
    assert.equal(await readFile(exclude, 'utf8'), original);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test('worktreeCreate ignores an exclude file it cannot address', async () => {
  const workspace = await mkdtemp(nodePath.join(tmpdir(), 'dshcb-worktrees-'));
  try {
    // A linked worktree has a .git file (or none at all); the update must be best-effort.
    await writeFile(nodePath.join(workspace, '.git'), 'gitdir: /elsewhere\n');
    const result = await worktreeCreate(scripted(reply()).exec, { workspace, name: 'linked' });
    assert.equal(result.branch, 'codex/linked');
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test('worktreeCreate surfaces git failures without touching the exclude file', async () => {
  const workspace = await mkdtemp(nodePath.join(tmpdir(), 'dshcb-worktrees-'));
  try {
    await mkdir(nodePath.join(workspace, '.git', 'info'), { recursive: true });
    const { exec } = scripted(reply('', "fatal: a branch named 'codex/taken' already exists", 128));
    await assert.rejects(
      worktreeCreate(exec, { workspace, name: 'taken' }),
      error => error.code === 'git_failed' && /already exists/.test(error.message),
    );
    await assert.rejects(readFile(nodePath.join(workspace, '.git', 'info', 'exclude'), 'utf8'), { code: 'ENOENT' });
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test('worktreeRemove removes only worktrees reported by git', async () => {
  const { exec, calls } = scripted(reply(LIST), reply());
  assert.deepEqual(
    await worktreeRemove(exec, { workspace: WORKSPACE, path: '/workspace/project/.codex/worktrees/fix-login' }),
    { ok: true },
  );
  assert.deepEqual(calls[0].command, ['git', '-C', WORKSPACE, 'worktree', 'list', '--porcelain']);
  assert.deepEqual(calls[1].command, [
    'git', '-C', WORKSPACE, 'worktree', 'remove', '--',
    '/workspace/project/.codex/worktrees/fix-login',
  ]);

  const forced = scripted(reply(LIST), reply());
  await worktreeRemove(forced.exec, {
    workspace: WORKSPACE,
    path: '/workspace/project/.codex/worktrees/fix-login/',
    force: true,
  });
  assert.deepEqual(forced.calls[1].command, [
    'git', '-C', WORKSPACE, 'worktree', 'remove', '--force', '--',
    '/workspace/project/.codex/worktrees/fix-login',
  ]);
});

test('worktreeRemove refuses the main workspace, unknown paths, and relative paths', async () => {
  await assert.rejects(
    worktreeRemove(scripted(reply(LIST)).exec, { workspace: WORKSPACE, path: '/workspace/project' }),
    { code: 'invalid_path' },
  );
  await assert.rejects(
    worktreeRemove(scripted(reply(LIST)).exec, { workspace: WORKSPACE, path: '/workspace/project/.codex/worktrees/other' }),
    { code: 'worktree_not_found' },
  );
  const relative = scripted();
  await assert.rejects(
    worktreeRemove(relative.exec, { workspace: WORKSPACE, path: '.codex/worktrees/fix-login' }),
    { code: 'invalid_path' },
  );
  assert.equal(relative.calls.length, 0);
  await assert.rejects(
    worktreeRemove(scripted().exec, { workspace: WORKSPACE, path: '/workspace/project/x', force: 'yes' }),
    { code: 'invalid_request' },
  );
});

test('worktreeRemove surfaces git failures and injected errors', async () => {
  await assert.rejects(
    worktreeRemove(
      scripted(reply(LIST), reply('', 'fatal: working tree has modifications', 128)).exec,
      { workspace: WORKSPACE, path: '/workspace/project/.codex/worktrees/fix-login' },
    ),
    error => error.code === 'git_failed' && /working tree has modifications/.test(error.message),
  );
  await assert.rejects(
    worktreeRemove(
      scripted(new BridgeError('canceled', 'The command was not approved.')).exec,
      { workspace: WORKSPACE, path: '/workspace/project/.codex/worktrees/fix-login' },
    ),
    { code: 'canceled' },
  );
});
