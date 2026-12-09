import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import test from 'node:test';
import { runLocalShell } from '../host/index.js';

test('uses the requested DSH sandbox and publishes bounded output before exit', async () => {
  const controller = new AbortController();
  const options = {
    command: 'echo first\necho second', workdir: '/workspace/project', root: '/workspace',
    write: true, signal: controller.signal, timeoutMs: 30_000, trustWorkspaceGit: true,
  };
  const chunks = ['first\n', 'v'.repeat(15_000) + '\nfrom stderr'];
  const updates = [];
  let finish;
  let resolved;
  const complete = new Promise(resolve => { finish = resolve; });
  const shell = {
    sandboxMode: 'workspace-write',
    resolve(spec) { resolved = spec; return spec; },
    async execute(spec) {
      assert.equal(spec, resolved);
      return { readOutput: () => ({ delta: chunks.shift() ?? '', lossy: false }), result: () => complete };
    },
  };
  const waiting = runLocalShell(shell, { ...options, onOutput: value => updates.push(value) });
  try {
    await setTimeout(300);
    assert.deepEqual(resolved.sandboxPolicy, { mode: 'workspace-write', workspaceRoot: '/workspace' });
    assert.equal(resolved.command, options.command);
    assert.equal(resolved.workdir, options.workdir);
    assert.equal(resolved.timeoutMs, 30_000);
    assert.equal(resolved.env.GIT_CONFIG_COUNT, '1');
    assert.equal(resolved.env.GIT_CONFIG_KEY_0, 'safe.directory');
    assert.equal(resolved.env.GIT_CONFIG_VALUE_0, '/workspace');
    assert.equal(resolved.signal, controller.signal);
    assert.deepEqual(updates[0], { text: 'first\n', truncated: false });
    assert.equal(updates[1].text.length, 12 * 1024);
    assert.match(updates[1].text, /from stderr$/);
    assert.equal(updates[1].truncated, true);
  } finally {
    finish({ exitCode: 7 });
  }
  assert.deepEqual(await waiting, { exitCode: 7 });
});

test('cross-sandbox mode widens the DSH sandbox to danger-full-access', async () => {
  let resolved;
  const shell = {
    sandboxMode: 'workspace-write',
    resolve(spec) { resolved = spec; return spec; },
    async execute() { return { result: () => ({ exitCode: 0 }) }; },
  };
  await runLocalShell(shell, {
    command: 'echo hi', root: '/workspace', workdir: '/workspace', write: true,
    signal: new AbortController().signal, sandboxMode: 'danger-full-access',
  });
  assert.deepEqual(resolved.sandboxPolicy, { mode: 'danger-full-access', workspaceRoot: '/workspace' });
});

test('fails closed if the DSH shell has no sandbox or approval was canceled before launch', async () => {
  const controller = new AbortController();
  const options = { command: 'echo hello', root: '/workspace', workdir: '/workspace', write: true, signal: controller.signal };
  await assert.rejects(runLocalShell({ resolve: assert.fail, execute: assert.fail }, options), { code: 'sandbox_unavailable' });
  controller.abort();
  await assert.rejects(runLocalShell({ sandboxMode: 'workspace-write', resolve: assert.fail, execute: assert.fail }, options), { name: 'AbortError' });
});
