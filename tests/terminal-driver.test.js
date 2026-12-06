import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { createTerminalDriver } from '../host/terminal-driver.js';

async function fixture(t) {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'dsh-terminal-test-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  return { root, workdir: root, command: 'echo fixture', timeoutMs: 5000 };
}

function fakeRuntime() {
  const calls = [];
  const done = Promise.withResolvers();
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const write = [];
  const child = {
    stdin, stdout, stderr, output: stdout, done: done.promise,
    async write(data) { write.push(data); },
    async terminate() {
      calls.push(['terminate']);
      finish({ exitCode: null, signal: 'SIGTERM' });
    },
    async waitForExit() { calls.push(['waitForExit']); return true; },
  };
  stdin.on('data', data => write.push(data.toString()));
  function finish(result) {
    stdin.end();
    stdout.end();
    stderr.end();
    done.resolve(result);
  }
  const subprocess = {
    async resolveExecutable(name) {
      calls.push(['resolve', name]);
      return 'desktop-shell';
    },
    spawn(spec) { calls.push(['spawn', spec]); return child; },
    async spawnTerminal(spec) { calls.push(['spawnTerminal', spec]); return child; },
  };
  const sandbox = {
    async confine(argv, policy) {
      calls.push(['confine', argv, policy]);
      return { argv: ['sandbox-wrapper', '--', ...argv], denialSignatures: ['denied'], runnerFailureRules: [] };
    },
  };
  return { calls, child, subprocess, sandbox, write, finish };
}

test('uses the sandbox wrapper for streaming pipe input and output', async t => {
  const options = await fixture(t);
  const fake = fakeRuntime();
  const events = [];
  const driver = createTerminalDriver(fake);
  const handle = await driver.start({
    ...options, pipeStdin: true, onChunk: (stream, text) => events.push([stream, text]),
  });
  const [, argv, policy] = fake.calls[1];
  const [, spec] = fake.calls[2];
  assert.deepEqual(policy, { mode: 'workspace-write', workspaceRoot: options.root });
  assert.deepEqual(spec.argv, ['sandbox-wrapper', '--', ...argv]);
  assert.deepEqual(spec.stdio, { stdin: 'pipe', stdout: 'pipe', stderr: 'pipe' });
  assert.equal(spec.cwd, options.workdir);
  await handle.write('answer\n');
  const split = Buffer.from('ready 🧪\n');
  fake.child.stdout.write(split.subarray(0, 8));
  fake.child.stdout.write(split.subarray(8));
  fake.child.stderr.write('warning\n');
  fake.finish({ exitCode: 9, signal: null });
  const result = await handle.result();
  assert.deepEqual(fake.write, ['answer\n']);
  assert.equal(result.stdout, 'ready 🧪\n');
  assert.equal(result.stderr, 'warning\n');
  assert.equal(result.exitCode, 9);
  assert.equal(result.aborted, false);
  assert.equal(events.filter(([channel]) => channel === 'stdout').map(([, text]) => text).join(''), result.stdout);
  await assert.rejects(handle.write('too late'), { code: 'terminal_input_closed' });
});

test('keeps PTY input and the foreground interrupt in the approved terminal', async t => {
  const options = await fixture(t);
  const fake = fakeRuntime();
  const events = [];
  const handle = await createTerminalDriver(fake).start({ ...options, tty: true, onChunk: (...event) => events.push(event) });
  const [type, spec] = fake.calls[2];
  assert.equal(type, 'spawnTerminal');
  assert.equal(spec.argv[0], 'sandbox-wrapper');
  assert.equal(spec.terminalType, 'xterm');
  await handle.write('answer\r');
  await handle.interrupt();
  fake.child.output.write('prompt>');
  await handle.stop();
  assert.deepEqual(fake.write, ['answer\r', '\x03']);
  assert.deepEqual(events, [['pty', 'prompt>']]);
  assert.equal((await handle.result()).aborted, true);
  assert.equal((await handle.result()).timedOut, false);
});

test('fails closed for a missing or pass-through sandbox provider', async t => {
  const options = await fixture(t);
  const fake = fakeRuntime();
  const unsupported = createTerminalDriver({ subprocess: fake.subprocess });
  assert.equal(unsupported.supports({ tty: true }), false);
  await assert.rejects(unsupported.start(options), { code: 'sandbox_unavailable' });
  fake.sandbox.confine = async argv => ({ argv });
  await assert.rejects(createTerminalDriver(fake).start(options), { code: 'sandbox_unavailable' });
  assert.equal(fake.calls.some(([type]) => type.startsWith('spawn')), false);
});

test('reports a deadline separately from a user stop and confirms child cleanup', async t => {
  const options = await fixture(t);
  const fake = fakeRuntime();
  const keepAlive = setInterval(() => {}, 100);
  t.after(() => clearInterval(keepAlive));
  const handle = await createTerminalDriver(fake).start({ ...options, timeoutMs: 100 });
  const result = await handle.result();
  assert.equal(result.timedOut, true);
  assert.equal(result.aborted, false);
  assert.deepEqual(fake.calls.slice(-2), [['terminate'], ['waitForExit']]);
});
