import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CodexBridge } from '../host/bridge.js';
import { createLocalTools } from '../host/local-tools.js';
import { BridgeStore, emptyState } from '../host/store.js';

const unpack = result => JSON.parse(result.contentItems[0].text);
const ok = {
  exitCode: 0, stdout: { text: 'test completed', truncated: false }, stderr: { text: '', truncated: false },
};

function simulatedServer() {
  const transports = [];
  const make = async (_alias, _root, _signal, hooks) => {
    const calls = [];
    let turnSequence = 0;
    const rpc = {
      calls,
      async request(method, params) {
        calls.push({ method, params });
        if (method === 'initialize') return {};
        if (method === 'thread/start' || method === 'thread/resume') return { thread: { id: 'thread-1' } };
        if (method === 'turn/start') {
          const turn = { id: 'turn-' + ++turnSequence };
          hooks.notification('turn/started', { threadId: 'thread-1', turn });
          return { turn };
        }
        if (method === 'turn/interrupt') {
          hooks.notification('turn/completed', { threadId: 'thread-1', turn: { id: params.turnId, status: 'interrupted' } });
          return {};
        }
        assert.fail('Unexpected RPC method ' + method);
      },
      notify() {},
      close(error) { hooks.close(error); },
      async waitForExit() {},
      invoke(callId, tool, args = {}) {
        return hooks.request('item/tool/call', {
          threadId: 'thread-1', turnId: 'turn-' + turnSequence, callId, tool, arguments: args,
        });
      },
      reply(text) {
        const threadId = 'thread-1';
        const turnId = 'turn-' + turnSequence;
        const itemId = 'assistant-' + turnId;
        hooks.notification('item/agentMessage/delta', { threadId, turnId, itemId, delta: text.slice(0, 3) });
        hooks.notification('item/completed', { threadId, turnId, item: { type: 'agentMessage', id: itemId, text } });
        hooks.notification('turn/completed', { threadId, turn: { id: turnId, status: 'completed' } });
      },
    };
    transports.push(rpc);
    return rpc;
  };
  return { transports, make };
}

async function setup(t, run) {
  const directory = await mkdtemp(path.join(tmpdir(), 'bridge-state-'));
  const root = path.join(directory, 'project');
  await mkdir(root);
  await writeFile(path.join(root, 'package.json'), '{"scripts":{"test":"fixture"}}');
  await writeFile(path.join(root, 'fixture.txt'), 'only in the desktop workspace');
  const server = simulatedServer();
  const store = new BridgeStore(path.join(directory, 'state'));
  const bridge = new CodexBridge({ connect: server.make, prepare: createLocalTools({ run }), store, saved: await store.load() });
  t.after(async () => {
    await bridge.dispose();
    await rm(directory, { recursive: true, force: true });
  });
  await bridge.connect({ alias: 'codex-vps', workspace: root });
  return { bridge, server, store, root };
}

async function until(bridge, predicate) {
  const prior = predicate(bridge.snapshot());
  if (prior) return prior;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      dispose();
      reject(new Error('State did not arrive.'));
    }, 2000);
    const dispose = bridge.subscribe(() => {
      const value = predicate(bridge.snapshot());
      if (value) {
        clearTimeout(timer);
        dispose();
        resolve(value);
      }
    });
  });
}

test('resumes the same thread and preserves the streamed assistant message', async t => {
  const { bridge, server, store, root } = await setup(t, assert.fail);
  const [rpc] = server.transports;
  assert.equal(rpc.calls[0].params.capabilities.experimentalApi, true);
  assert.equal(rpc.calls[1].params.dynamicTools.length, 4);
  await bridge.send('Read my fixture');
  const result = await rpc.invoke('read-1', 'local_read_file', { path: 'fixture.txt' });
  assert.equal(unpack(result).text, 'only in the desktop workspace');
  rpc.reply('The fixture was read.');
  assert.equal(bridge.snapshot().busy, false);
  assert.equal(bridge.snapshot().items.at(-1).text, 'The fixture was read.');
  await bridge.disconnect();
  await bridge.connect({ alias: 'codex-vps', workspace: root });
  assert.deepEqual(server.transports[1].calls.at(-1), {
    method: 'thread/resume', params: { threadId: 'thread-1', excludeTurns: true },
  });
  assert.equal((await store.load()).items.at(-1).text, 'The fixture was read.');
});

test('approvals precede execution and a repeated call returns the recorded result', async t => {
  let executions = 0;
  const { bridge, server, store } = await setup(t, async spec => {
    assert.equal(spec.write, true);
    executions++;
    return ok;
  });
  const [rpc] = server.transports;
  await bridge.send('Run the npm tests');
  const first = rpc.invoke('test-1', 'local_run_tests', { preset: 'npm-test' });
  const duplicate = rpc.invoke('test-1', 'local_run_tests', { preset: 'npm-test' });
  const approval = await until(bridge, snapshot => snapshot.items.find(item => item.status === 'approval'));
  assert.equal(executions, 0);
  bridge.decide(approval.id, true);
  const result = await first;
  assert.deepEqual(result, await duplicate);
  assert.deepEqual(result, await rpc.invoke('test-1', 'local_run_tests', { preset: 'npm-test' }));
  assert.equal(unpack(result).exitCode, 0);
  assert.equal(executions, 1);
  assert.equal((await store.load()).calls.length, 1);
});

test('denial and stop settle pending work without running the command', async t => {
  const { bridge, server } = await setup(t, assert.fail);
  const [rpc] = server.transports;
  await bridge.send('Please run a test');
  const first = rpc.invoke('deny-1', 'local_run_tests', { preset: 'npm-test' });
  const waiting = await until(bridge, snapshot => snapshot.items.find(item => item.status === 'approval'));
  bridge.decide(waiting.id, false);
  assert.equal(unpack(await first).code, 'denied');
  const second = rpc.invoke('stop-1', 'local_run_tests', { preset: 'npm-test' });
  await until(bridge, snapshot => snapshot.items.find(item => item.status === 'approval'));
  await bridge.stop();
  assert.equal(unpack(await second).code, 'canceled');
  assert.equal(bridge.snapshot().busy, false);
});

test('tool receipts are isolated by SSH alias and local workspace', async t => {
  const { bridge, server, root } = await setup(t, assert.fail);
  await bridge.send('Read the fixture');
  const before = await server.transports[0].invoke('read-1', 'local_read_file', { path: 'fixture.txt' });
  assert.equal(unpack(before).text, 'only in the desktop workspace');

  await bridge.disconnect();
  await writeFile(path.join(root, 'fixture.txt'), 'new connection');
  await bridge.connect({ alias: 'different-vps', workspace: root });
  await bridge.send('Read through the other host');
  const changedHost = await server.transports[1].invoke('read-1', 'local_read_file', { path: 'fixture.txt' });
  assert.equal(unpack(changedHost).text, 'new connection');

  await bridge.disconnect();
  const other = path.join(root, 'other');
  await mkdir(other);
  await writeFile(path.join(other, 'fixture.txt'), 'different workspace');
  await bridge.connect({ alias: 'different-vps', workspace: other });
  await bridge.send('Read through the other workspace');
  const changedWorkspace = await server.transports[2].invoke('read-1', 'local_read_file', { path: 'fixture.txt' });
  assert.equal(unpack(changedWorkspace).text, 'different workspace');

  await bridge.disconnect();
  await writeFile(path.join(other, 'fixture.txt'), 'fresh conversation');
  await bridge.connect({ alias: 'different-vps', workspace: other, fresh: true });
  await bridge.send('Read in the new conversation');
  const newThread = await server.transports[3].invoke('read-1', 'local_read_file', { path: 'fixture.txt' });
  assert.equal(unpack(newThread).text, 'fresh conversation');
});

test('legacy receipts retain the execution guard without replaying saved output', async t => {
  const { store } = await setup(t, assert.fail);
  const { binding, items } = await store.load();
  await store.save({ version: 1, binding, items, calls: [
    [JSON.stringify([binding.threadId, 'turn-1', 'old']), { status: 'done', result: { success: true } }],
    [JSON.stringify(['old-thread', 'turn-1', 'other']), { status: 'started' }],
  ] });
  const migrated = await store.load();
  assert.equal(migrated.version, 2);
  assert.deepEqual(migrated.calls, [[
    JSON.stringify([binding.alias, binding.workspace, migrated.binding.scope, binding.threadId, 'turn-1', 'old']),
    { status: 'started' },
  ]]);
});

test('an interrupted execution is announced as unknown and is not repeated', async t => {
  const server = simulatedServer();
  const store = { save: async () => {}, settled: async () => {} };
  const root = await mkdtemp(path.join(tmpdir(), 'bridge-unknown-'));
  const binding = { alias: 'codex-vps', workspace: await realpath(root), threadId: 'thread-1', scope: 'saved-scope' };
  const key = JSON.stringify([binding.alias, binding.workspace, binding.scope, binding.threadId, 'turn-1', 'already-started']);
  const bridge = new CodexBridge({
    connect: server.make, prepare: assert.fail, store,
    saved: { ...emptyState(), binding, calls: [[key, { status: 'started' }]] },
  });
  t.after(async () => {
    await bridge.dispose();
    await rm(root, { recursive: true, force: true });
  });
  await bridge.connect({ alias: 'codex-vps', workspace: root });
  await bridge.send('Check previous work');
  const reply = await server.transports[0].invoke('already-started', 'local_run_tests', { preset: 'npm-test' });
  assert.equal(unpack(reply).code, 'outcome_unknown');
});

test('a failed connection journal write preserves the previous binding and messages', async t => {
  const { bridge, server, store, root } = await setup(t, assert.fail);
  await bridge.send('Keep this conversation');
  server.transports[0].reply('Keep this response.');
  await bridge.disconnect();
  await store.settled();
  const before = await store.load();
  const save = store.save.bind(store);
  store.save = state => {
    if (state.binding?.alias === 'new-vps') return Promise.reject(new Error('fixture write failure'));
    return save(state);
  };

  await assert.rejects(bridge.connect({ alias: 'new-vps', workspace: root }), { code: 'connect_failed' });
  assert.deepEqual(bridge.snapshot().binding, before.binding);
  assert.deepEqual(bridge.snapshot().items, before.items);
  assert.deepEqual(await store.load(), before);
});
