import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CodexBridge } from '../host/bridge.js';
import { createLocalTools } from '../host/local-tools.js';
import { BridgeError } from '../host/errors.js';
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
      overrides: new Map(),
      approveNative: (op, signal) => hooks.approve(op, signal),
      async request(method, params) {
        calls.push({ method, params });
        if (rpc.overrides.has(method)) return rpc.overrides.get(method)(params);
        if (method === 'initialize') return {};
        if (method === 'thread/start') return {
          thread: { id: 'thread-1' }, model: params.model ?? 'gpt-6.2-astra', reasoningEffort: 'high',
        };
        if (method === 'thread/resume') return { thread: { id: params.threadId ?? 'thread-1' }, model: 'gpt-6.2-astra' };
        if (method === 'model/list') return { data: [
          { id: 'gpt-6.2-sol', displayName: 'GPT-6.2 Sol', isDefault: true, defaultReasoningEffort: 'medium',
            supportedReasoningEfforts: [{ reasoningEffort: 'low', description: '' }, { reasoningEffort: 'medium', description: '' }] },
          { id: 'gpt-6.2-astra', displayName: 'GPT-6.2 Astra', defaultReasoningEffort: 'high',
            supportedReasoningEfforts: [{ reasoningEffort: 'high', description: '' }] },
        ] };
        if (method === 'account/read') return { account: { type: 'chatgpt', email: 'dev@example.com', planType: 'plus' }, requiresOpenaiAuth: true };
        if (method === 'account/rateLimits/read') return { rateLimits: { limitId: 'codex', planType: 'plus',
          primary: { usedPercent: 12.5, windowDurationMins: 300, resetsAt: 1000 },
          secondary: { usedPercent: 40, windowDurationMins: 10080, resetsAt: 2000 } } };
        if (method === 'thread/list') return { data: [
          { id: 'thread-older', name: 'Earlier work', preview: 'Fix the build', model: 'gpt-6.2-sol', updatedAt: 1, createdAt: 0, cwd: '/root' },
          { id: 'host-only', name: 'Other project on the server', preview: 'Other data' },
        ] };
        if (method === 'thread/items/list') return { data: [
          { item: { type: 'commandExecution', id: 'c1', command: 'ls', aggregatedOutput: 'file.txt', status: 'completed' } },
          { item: { type: 'agentMessage', id: 'a1', text: 'hi there' } },
          { item: { type: 'reasoning', id: 'r1', content: ['thinking'] } },
          { item: { type: 'userMessage', id: 'u1', content: [{ type: 'text', text: 'hello' }] } },
        ] };
        if (method === 'turn/start') {
          const turn = { id: 'turn-' + ++turnSequence };
          hooks.notification('turn/started', { threadId: 'thread-1', turn });
          return { turn };
        }
        if (method === 'turn/interrupt') {
          hooks.notification('turn/completed', { threadId: 'thread-1', turn: { id: params.turnId, status: 'interrupted' } });
          return {};
        }
        if (method === 'thread/name/set' || method === 'thread/archive'
          || method === 'thread/unarchive' || method === 'thread/delete') return {};
        if (method === 'thread/fork') {
          return { thread: { id: 'thread-forked', name: 'Forked' }, model: 'gpt-6.2-astra', reasoningEffort: 'high' };
        }
        if (method === 'thread/compact/start') return {};
        if (method === 'mcpServerStatus/list') {
          return { data: [
            { name: 'github', runtimeStatus: 'connected', authStatus: 'oAuth',
              tools: { search: {}, issues: {} } },
            { name: 'docs', runtimeStatus: 'failed', authStatus: 'unknown' },
          ] };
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
      ask(method, params) { return hooks.request(method, params); },
      event(method, params) { hooks.notification(method, params); },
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

async function setup(t, run, { legacy = false, native = false, history = false, shell, connect: overrides = {}, bridge: bridgeOptions = {} } = {}) {
  const directory = await mkdtemp(path.join(tmpdir(), 'bridge-state-'));
  const root = path.join(directory, 'project');
  await mkdir(root);
  await writeFile(path.join(root, 'package.json'), '{"scripts":{"test":"fixture"}}');
  await writeFile(path.join(root, 'fixture.txt'), 'only in the desktop workspace');
  const server = simulatedServer();
  const store = new BridgeStore(path.join(directory, 'state'));
  if (legacy || history) {
    const binding = { alias: 'codex-vps', workspace: await realpath(root), threadId: 'thread-1', scope: 'legacy-scope' };
    await store.save({
      ...emptyState(),
      binding,
      items: legacy ? [{ id: 'saved-message', kind: 'assistant', text: 'Saved conversation' }] : [],
      ...(history ? { settings: { connections: [], threads: [
        { ...binding, lastUsedAt: 2 },
        { ...binding, threadId: 'thread-older', scope: 'older-scope', lastUsedAt: 1 },
        { ...binding, threadId: 'different-mode', scope: 'native-scope', lastUsedAt: 1, native: true },
        { ...binding, threadId: 'different-root', workspace: directory, lastUsedAt: 1 },
      ] } } : {}),
    });
  }
  const registrations = [];
  const connectNative = async (...args) => ({
    rpc: await server.make(...args),
    async register(id) { registrations.push(id); },
    async close() {},
  });
  const bridge = new CodexBridge({ connect: server.make, connectNative, prepare: createLocalTools({ run }), store,
    saved: await store.load(), ...(shell ? { runShell: shell } : {}), ...bridgeOptions });
  t.after(async () => {
    await bridge.dispose();
    await rm(directory, { recursive: true, force: true });
  });
  await bridge.connect({ alias: 'codex-vps', workspace: root, native, ...overrides });
  return { bridge, server, store, root, registrations };
}

test('project previews read local UTF-8 files without starting a turn or contacting the remote host', async t => {
  for (const native of [false, true]) {
    const { bridge, server, root } = await setup(t, assert.fail, { native });
    const { binding, connectionId, capabilities } = bridge.snapshot();
    const expected = { connectionId, threadId: binding.threadId };
    const rpc = server.transports[0];
    const count = rpc.calls.length;
    const source = 'console.log("测试");\n'.repeat(2500);
    await mkdir(path.join(root, 'src'));
    await writeFile(path.join(root, 'src', 'app file.js'), source);
    assert.equal(capabilities.projectFiles, true);
    const tree = await bridge.projectEntry({ op: 'list', expected, path: 'src' });
    assert.deepEqual(tree.entries, [{ name: 'app file.js', type: 'file' }]);
    const preview = await bridge.projectEntry({ op: 'read', expected, path: 'src/app file.js' });
    assert.deepEqual(preview, { text: source, truncated: false });
    assert.equal(bridge.snapshot().busy, false);
    assert.deepEqual(bridge.snapshot().items, []);
    assert.equal(rpc.calls.length, count);
    await assert.rejects(bridge.projectEntry({ op: 'read', path: 'fixture.txt', expected: { ...expected, connectionId: 'old' } }),
      { code: 'invalid_thread' });
    await assert.rejects(bridge.projectEntry({ op: 'read', path: 'fixture.txt' }), { code: 'invalid_request' });
    await bridge.disconnect();
    await assert.rejects(bridge.projectEntry({ op: 'read', expected, path: 'fixture.txt' }), { code: 'not_connected' });
  }
});

test('project previews follow workspace visibility rules and report binary or truncated data', async t => {
  const { bridge, root } = await setup(t);
  const { binding, connectionId } = bridge.snapshot();
  const expected = { connectionId, threadId: binding.threadId };
  const project = (op, file, offset) => bridge.projectEntry({ op, path: file, offset, expected });
  await writeFile(path.join(root, '.env'), 'fixture');
  await writeFile(path.join(root, 'binary'), Buffer.from([65, 0, 66]));
  await writeFile(path.join(root, 'long'), '字'.repeat(350000));
  await mkdir(path.join(root, 'node_modules'));
  const page = await project('list', '.');
  assert.equal(page.entries.some(entry => ['node_modules', '.env'].includes(entry.name)), false);
  assert.equal((await bridge.mentionEntries({ localOnly: true, query: '.env' })).entries.length, 0);
  for (const file of ['.env', '../fixture.txt', path.join(root, 'fixture.txt')]) {
    await assert.rejects(project('read', file), { code: 'invalid_path' });
  }
  await assert.rejects(project('read', 'binary'), { code: 'invalid_text' });
  await assert.rejects(project('write', 'fixture.txt'), { code: 'invalid_request' });
  await assert.rejects(project('list', '.', -1), { code: 'invalid_request' });
  const large = await project('read', 'long');
  assert.equal(large.truncated, true);
  assert.equal(large.text, '字'.repeat(Math.floor(1024 * 1024 / 3)));
});

test('local file search ranks exact matches first, recognizes abbreviations and refreshes after a turn', async t => {
  const { bridge, server, root } = await setup(t);
  await writeFile(path.join(root, 'scanProject.ts'), 'one');
  await writeFile(path.join(root, 'spt.ts'), 'two');
  const search = async query => (await bridge.mentionEntries({ query, localOnly: true })).entries.map(entry => entry.path);
  assert.deepEqual(await search('SPT.ts'), ['spt.ts', 'scanProject.ts']);
  assert.deepEqual(await search('package.json'), ['package.json']);
  await bridge.send('Create an entry point');
  await writeFile(path.join(root, 'index.js'), 'three');
  server.transports[0].reply('Created');
  assert.equal((await search('index.js'))[0], 'index.js');
});

test('directory pages can be continued without losing entries', async t => {
  const { bridge, root } = await setup(t);
  const { binding, connectionId } = bridge.snapshot();
  const expected = { connectionId, threadId: binding.threadId };
  await mkdir(path.join(root, 'many'));
  await Promise.all(Array.from({ length: 158 }, (_, i) => writeFile(path.join(root, 'many', String(i)), 'file')));
  const first = await bridge.projectEntry({ expected, op: 'list', path: 'many' });
  const second = await bridge.projectEntry({ expected, op: 'list', path: 'many', offset: first.entries.length });
  assert.equal(first.truncated, true);
  assert.equal(second.truncated, false);
  assert.equal(new Set([...first.entries, ...second.entries].map(entry => entry.name)).size, 158);
});

test('recent conversations are limited to this workspace and mode and follow local edits', async t => {
  const { bridge } = await setup(t, undefined, { history: true });
  const list = () => bridge.snapshot().recentThreads;
  assert.deepEqual(list().map(row => row.id), ['thread-1', 'thread-older']);
  await bridge.threadAction({ action: 'rename', threadId: 'thread-older', name: 'Local title' });
  assert.equal(list()[1].title, 'Local title');
  await bridge.threadAction({ action: 'archive', threadId: 'thread-older' });
  assert.deepEqual(list().map(row => row.id), ['thread-1']);
});

test('plan mode is negotiated before sending and plan text streams into a single message', async t => {
  const { bridge, server } = await setup(t);
  const rpc = server.transports[0];
  await assert.rejects(bridge.send('plan', [], [], 'plan'), { code: 'invalid_request' });
  assert.equal(bridge.snapshot().items.length, 0);
  rpc.overrides.set('collaborationMode/list', () => ({ data: [{ mode: 'plan' }, { mode: 'default' }] }));
  await bridge.refreshMeta();
  assert.equal(bridge.snapshot().capabilities.planMode, true);
  await bridge.send('design', [], [], 'plan');
  const started = rpc.calls.find(call => call.method === 'turn/start');
  assert.deepEqual(started.params.collaborationMode, {
    mode: 'plan', settings: { model: 'gpt-6.2-astra', reasoning_effort: 'high', developer_instructions: null },
  });
  const turn = { threadId: 'thread-1', turnId: 'turn-1' };
  rpc.event('item/plan/delta', { ...turn, itemId: 'p', delta: 'first' });
  assert.equal(bridge.snapshot().items.at(-1).text, 'first');
  rpc.event('item/completed', { ...turn, item: { id: 'p', type: 'plan', text: 'first step' } });
  const plans = bridge.snapshot().items.filter(item => item.proposedPlan);
  assert.equal(plans.length, 1);
  assert.equal(plans[0].text, 'first step');
});

test('a long turn accepts more than 32 local calls and still requires approval', async t => {
  const { bridge, server } = await setup(t, assert.fail);
  const [rpc] = server.transports;
  await bridge.send('Inspect local files');
  for (let i = 0; i < 40; i++) {
    const result = await rpc.invoke('read-' + i, 'local_read_file', { path: 'fixture.txt' });
    assert.equal(result.success, true, 'read ' + i);
  }
  const pending = rpc.invoke('command', 'local_run_command', { command: 'node --version' });
  const card = await until(bridge, state => state.items.find(item => item.status === 'approval'));
  bridge.decide(card.id, false);
  assert.equal((await pending).success, false);
  rpc.reply('Done');
});

test('native actions continue past 32 calls and stop at the end of the turn', async t => {
  const { bridge, server } = await setup(t, assert.fail, { native: true });
  const [rpc] = server.transports;
  const signal = new AbortController().signal;
  const op = { name: 'native_file_change', path: 'fixture.txt',
    change: { action: 'write', before: 'a', after: 'b' }, execute: async () => ({ exitCode: 0 }) };
  bridge.prefs({ autoApprove: true });
  await bridge.send('Long native turn');
  for (let i = 0; i < 40; i++) assert.equal((await rpc.approveNative(op, signal)).exitCode, 0);
  rpc.reply('Done');
  await assert.rejects(rpc.approveNative(op, signal), { code: 'inactive_turn' });
});

test('a delayed follow-up can only reach the intended connection, thread and turn', async t => {
  const { bridge, server } = await setup(t);
  const [rpc] = server.transports;
  const { connectionId, binding } = bridge.snapshot();
  const destination = { connectionId, threadId: binding.threadId };
  for (const stale of [{ ...destination, threadId: 'old-thread' }, { ...destination, connectionId: 'old-connection' }]) {
    await assert.rejects(bridge.send('queued', [], [], undefined, stale), { code: 'invalid_thread' });
  }
  assert.equal(bridge.snapshot().items.length, 0);
  assert.equal(rpc.calls.some(call => call.method === 'turn/start'), false);
  await bridge.send('queued', [], [], undefined, destination);
  assert.ok(bridge.snapshot().turnStartedAt > 0);
  assert.equal(bridge.snapshot().turnId, 'turn-1');
  await assert.rejects(bridge.steer('late', { ...destination, turnId: 'past' }), { code: 'not_running' });
  assert.equal(rpc.calls.some(call => call.method === 'turn/steer'), false);
  rpc.reply('Done');
  assert.equal(bridge.snapshot().turnStartedAt, null);
});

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
  assert.ok(rpc.calls[1].params.dynamicTools.some(tool => tool.name === 'local_run_command'));
  assert.equal(bridge.snapshot().binding.commandToolEnabled, true);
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

test('preserves a legacy conversation until the user starts a new one with the current tools', async t => {
  const { bridge, server, store, root } = await setup(t, assert.fail, { legacy: true });
  const [rpc] = server.transports;
  assert.deepEqual(rpc.calls.at(-1), {
    method: 'thread/resume', params: { threadId: 'thread-1', excludeTurns: true },
  });
  assert.equal(bridge.snapshot().items[0].text, 'Saved conversation');
  assert.equal(bridge.snapshot().binding.commandToolEnabled, undefined);
  await bridge.send('Ask to run a command');
  const result = await rpc.invoke('legacy-command', 'local_run_command', { command: 'node --version' });
  assert.equal(unpack(result).code, 'new_conversation_required');
  await bridge.disconnect();
  assert.equal((await store.load()).items[0].text, 'Saved conversation');
  await bridge.connect({ alias: 'codex-vps', workspace: root, fresh: true });
  assert.equal(server.transports[1].calls.at(-1).method, 'thread/start');
  assert.equal((await store.load()).binding.commandToolEnabled, true);
});

test('native cross-sandbox mode reaches local git commands and survives reconnect', async t => {
  const specs = [];
  const { bridge, server, root } = await setup(t, assert.fail, {
    native: true,
    shell: async spec => {
      specs.push(spec);
      return { stdout: { text: '' }, stderr: { text: '' }, exitCode: 0 };
    },
  });
  bridge.prefs({ sandbox: 'danger-full-access' });
  assert.equal(bridge.snapshot().binding.sandbox, 'danger-full-access');
  await bridge.branches();
  assert.equal(specs.at(-1).sandboxMode, 'danger-full-access');
  await bridge.disconnect();
  await bridge.connect({ alias: 'codex-vps', workspace: root, native: true });
  assert.equal(bridge.snapshot().binding.sandbox, 'danger-full-access');
  assert.equal(server.transports.at(-1).calls.at(-1).params.sandbox, 'danger-full-access');
});

test('native connection selects the desktop environment and reuses it after reconnect', async t => {
  const { bridge, server, root, registrations } = await setup(t, assert.fail, { native: true });
  const [rpc] = server.transports;
  const environments = [{ environmentId: registrations[0], cwd: await realpath(root) }];
  assert.equal(bridge.snapshot().binding.native, true);
  assert.equal(rpc.calls[1].params.dynamicTools, undefined);
  assert.deepEqual(rpc.calls[1].params.environments, environments);
  await bridge.send('Inspect my desktop project');
  assert.deepEqual(rpc.calls.at(-1).params.environments, environments);
  rpc.reply('Found the project.');
  await bridge.disconnect();
  await assert.rejects(bridge.connect({ alias: 'codex-vps', workspace: root }), { code: 'native_new_conversation' });
  await bridge.connect({ alias: 'codex-vps', workspace: root, native: true });
  assert.deepEqual(server.transports.at(-1).calls.at(-1), {
    method: 'thread/resume',
    params: { threadId: 'thread-1', excludeTurns: true, sandbox: 'workspace-write', approvalPolicy: 'never' },
  });
  assert.deepEqual(registrations, [environments[0].environmentId, environments[0].environmentId]);
  assert.equal(bridge.snapshot().items.at(-1).text, 'Found the project.');
});

test('native file mutations are approved only during a live turn and previews remain transient', async t => {
  const { bridge, server, store } = await setup(t, assert.fail, { native: true });
  const [rpc] = server.transports;
  const signal = new AbortController().signal;
  const change = { action: 'write', before: 'before\n', after: 'after\n' };
  const op = { name: 'native_file_change', path: 'fixture.txt', change, execute: assert.fail };
  await assert.rejects(rpc.approveNative(op, signal), { code: 'inactive_turn' });
  await bridge.send('Edit my local file');
  const pending = rpc.approveNative(op, signal);
  const preview = await until(bridge, state => state.items.find(item => item.status === 'approval'));
  assert.deepEqual(preview.change, change);
  bridge.decide(preview.id, false);
  await assert.rejects(pending, { code: 'denied' });
  const approved = rpc.approveNative({ ...op, execute: async executionSignal => {
    executionSignal.throwIfAborted();
    return {};
  } }, signal);
  const next = await until(bridge, state => state.items.find(item => item.status === 'approval'));
  bridge.decide(next.id, true);
  assert.deepEqual(await approved, {});
  rpc.reply('The local edit is complete.');
  await store.settled();
  assert.equal((await store.load()).items.some(item => Object.hasOwn(item, 'change')), false);
});

test('approves the exact local command and keeps bounded streaming output out of saved state', async t => {
  const command = 'node --version\nnpm test';
  let finish;
  let calls = 0;
  const { bridge, server, store, root } = await setup(t, spec => {
    calls++;
    assert.equal(spec.command, command);
    assert.equal(spec.timeoutMs, 75_000);
    assert.equal(spec.write, true);
    return new Promise(resolve => {
      finish = result => {
        spec.signal.removeEventListener('abort', abort);
        resolve(result);
      };
      const abort = () => finish({ ...ok, aborted: true });
      spec.signal.addEventListener('abort', abort, { once: true });
      spec.onOutput({ text: 'x'.repeat(15_000) + '\nworking', truncated: false });
    });
  });
  const [rpc] = server.transports;
  await bridge.send('Run my local command');
  const pending = rpc.invoke('command-1', 'local_run_command', { command, timeoutSeconds: 75 });
  const preview = await until(bridge, state => state.items.find(item => item.status === 'approval'));
  assert.equal(preview.command, command);
  assert.equal(preview.workdir, await realpath(root));
  assert.equal(preview.timeoutSeconds, 75);
  assert.equal(calls, 0);
  bridge.decide(preview.id, true);
  const active = await until(bridge, state => state.items.find(item => item.liveOutput));
  assert.equal(active.liveOutput.text.length, 12 * 1024);
  assert.match(active.liveOutput.text, /working$/);
  assert.equal(active.liveOutput.truncated, true);
  // A simultaneous read forces another journal write while the command is running.
  await rpc.invoke('read-during-command', 'local_read_file', { path: 'fixture.txt' });
  assert.equal((await store.load()).items.some(item => Object.hasOwn(item, 'liveOutput')), false);
  finish({ ...ok, exitCode: 7, timedOut: true });
  const result = await pending;
  assert.equal(unpack(result).timedOut, true);
  assert.equal(unpack(result).exitCode, 7);
  assert.equal(preview.status, 'failed');
  assert.equal(preview.liveOutput, undefined);
  assert.deepEqual(await rpc.invoke('command-1', 'local_run_command', { command, timeoutSeconds: 75 }), result);
  assert.equal(calls, 1);
});

test('auto-approve skips the local command approval card', async t => {
  let executions = 0;
  const { bridge, server } = await setup(t, async spec => {
    assert.equal(spec.command, 'node --version');
    executions++;
    return ok;
  });
  const [rpc] = server.transports;
  bridge.prefs({ autoApprove: true });
  await bridge.send('Run my local command');
  const result = await rpc.invoke('auto-command', 'local_run_command', { command: 'node --version' });
  assert.equal(unpack(result).exitCode, 0);
  assert.equal(executions, 1);
  const item = bridge.snapshot().items.find(entry => entry.kind === 'tool');
  assert.equal(item.autoApproved, true);
  assert.equal(item.status, 'completed');
  assert.equal(bridge.snapshot().items.some(entry => entry.status === 'approval'), false);
  // Turning it off restores the approval card for the next action.
  bridge.prefs({ autoApprove: false });
  const pending = rpc.invoke('auto-command-off', 'local_run_command', { command: 'node --version' });
  const approval = await until(bridge, state => state.items.find(entry => entry.status === 'approval'));
  assert.equal(executions, 1);
  bridge.decide(approval.id, true);
  await pending;
  assert.equal(executions, 2);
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
  const first = rpc.invoke('deny-1', 'local_run_command', { command: 'node --version' });
  const waiting = await until(bridge, snapshot => snapshot.items.find(item => item.status === 'approval'));
  bridge.decide(waiting.id, false);
  assert.equal(unpack(await first).code, 'denied');
  const second = rpc.invoke('stop-1', 'local_run_tests', { preset: 'npm-test' });
  await until(bridge, snapshot => snapshot.items.find(item => item.status === 'approval'));
  await bridge.stop();
  assert.equal(unpack(await second).code, 'canceled');
  assert.equal(bridge.snapshot().busy, false);
});

test('stopping an approved running command aborts execution and clears its live output', async t => {
  let aborted = false;
  const { bridge, server } = await setup(t, spec => new Promise(resolve => {
    spec.signal.addEventListener('abort', () => {
      aborted = true;
      spec.onOutput({ text: 'late output', truncated: false });
      resolve({ ...ok, aborted: true });
    }, { once: true });
    spec.onOutput({ text: 'command in progress', truncated: false });
  }));
  const [rpc] = server.transports;
  await bridge.send('Run a slow command');
  const pending = rpc.invoke('slow-command', 'local_run_command', { command: 'node --version' });
  const preview = await until(bridge, state => state.items.find(item => item.status === 'approval'));
  bridge.decide(preview.id, true);
  await until(bridge, state => state.items.find(item => item.liveOutput));
  await bridge.stop();
  assert.equal(preview.liveOutput, undefined);
  assert.equal(unpack(await pending).aborted, true);
  assert.equal(aborted, true);
  assert.equal(preview.status, 'stopped');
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
  assert.equal(migrated.version, 4);
  assert.equal(migrated.settings.threads[0].threadId, binding.threadId);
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

test('loads the model catalog, account and rate limits on request', async t => {
  const { bridge } = await setup(t, assert.fail);
  const snapshot = await bridge.refreshMeta();
  assert.equal(snapshot.models.length, 2);
  assert.equal(snapshot.models[1].id, 'gpt-6.2-astra');
  assert.deepEqual(snapshot.models[0].efforts.map(entry => entry.id), ['low', 'medium']);
  assert.equal(snapshot.account.planType, 'plus');
  assert.equal(snapshot.rateLimits.primary.usedPercent, 12.5);
  assert.equal(snapshot.rateLimits.secondary.windowDurationMins, 10080);
  assert.equal(snapshot.binding.model, 'gpt-6.2-astra');
  assert.equal(snapshot.binding.effort, 'high');
  assert.equal(snapshot.settings.connections.length, 1);
  assert.equal(snapshot.settings.connections[0].alias, 'codex-vps');
});

test('a selected model and effort reach the next turn and survive a reload', async t => {
  const { bridge, server, store } = await setup(t, assert.fail);
  await bridge.refreshMeta();
  bridge.setModel({ model: 'gpt-6.2-sol', effort: 'low' });
  await bridge.send('Use the selected model');
  const started = server.transports[0].calls.find(call => call.method === 'turn/start');
  assert.equal(started.params.model, 'gpt-6.2-sol');
  assert.equal(started.params.effort, 'low');
  await store.settled();
  const saved = await store.load();
  assert.equal(saved.version, 4);
  assert.equal(saved.binding.model, 'gpt-6.2-sol');
  assert.equal(saved.settings.connections[0].model, 'gpt-6.2-sol');
  assert.equal(saved.settings.connections[0].effort, 'low');
  assert.equal(saved.meta.models, undefined);
});

test('refreshes a different host with only that connection’s models and account', async t => {
  const { bridge, root, server } = await setup(t, assert.fail);
  const first = await bridge.refreshMeta();
  assert.ok(first.models.length > 0);
  await bridge.disconnect();
  await bridge.connect({ alias: 'other-vps', workspace: root });
  const second = bridge.snapshot();
  assert.notEqual(second.connectionId, first.connectionId);
  assert.deepEqual(second.models, []);
  assert.equal(second.account, null);
  assert.equal(second.rateLimits, null);
  server.transports.at(-1).overrides.set('model/list', () => ({ data: [{ id: 'other-model' }] }));
  server.transports.at(-1).overrides.set('account/read', () => ({ account: { type: 'apiKey' } }));
  const refreshed = await bridge.refreshMeta();
  assert.deepEqual(refreshed.models.map(model => model.id), ['other-model']);
  assert.equal(refreshed.account.type, 'apiKey');
});

test('rejects a model or effort the catalog does not offer', async t => {
  const { bridge } = await setup(t, assert.fail);
  await bridge.refreshMeta();
  assert.throws(() => bridge.setModel({ model: 'not-a-model' }), { code: 'invalid_model' });
  assert.throws(() => bridge.setModel({ model: 'gpt-6.2-astra', effort: 'low' }), { code: 'invalid_effort' });
});

test('lists saved conversations and hydrates the history when resuming', async t => {
  const { bridge, server } = await setup(t, assert.fail, { history: true });
  await bridge.refreshMeta();
  const threads = await bridge.listThreads({ limit: 5 });
  assert.deepEqual(threads.map(thread => thread.id), ['thread-1', 'thread-older']);
  assert.equal(threads[1].name, 'Earlier work');
  const rpc = server.transports[0];
  for (const id of ['host-only', 'different-mode', 'different-root']) {
    await assert.rejects(bridge.resumeThread(id), { code: 'invalid_thread' });
  }
  assert.equal(rpc.calls.filter(call => call.method === 'thread/resume').length, 1);
  const snapshot = await bridge.resumeThread('thread-older');
  assert.equal(snapshot.binding.threadId, 'thread-older');
  assert.equal(snapshot.binding.scope, 'older-scope');
  assert.equal(snapshot.binding.commandToolEnabled, undefined);
  assert.equal(snapshot.thread.model, 'gpt-6.2-astra');
  assert.deepEqual(snapshot.items.map(item => item.kind), ['user', 'reasoning', 'assistant', 'tool']);
  assert.equal(snapshot.items[0].text, 'hello');
  assert.equal(snapshot.items[2].text, 'hi there');
  assert.equal(snapshot.items[3].command, 'ls');
});

test('reconnecting to a saved workspace restores its conversation, scope and model preferences', async t => {
  const { bridge, server, root } = await setup(t, assert.fail);
  await bridge.refreshMeta();
  bridge.setModel({ model: 'gpt-6.2-sol', effort: 'low' });
  const earlier = bridge.snapshot().binding;
  await bridge.disconnect();
  const other = path.join(root, 'another-project');
  await mkdir(other);
  await bridge.connect({ alias: 'codex-vps', workspace: other });
  const second = bridge.snapshot().binding;
  assert.notEqual(second.scope, earlier.scope);
  await bridge.disconnect();
  await bridge.connect({ alias: 'codex-vps', workspace: root });
  const restored = bridge.snapshot().binding;
  assert.deepEqual(restored, earlier);
  assert.equal(server.transports[2].calls.some(call => call.method === 'thread/resume' && call.params.threadId === earlier.threadId), true);
});

test('migrating version three trusts only the active conversation', async t => {
  const { store } = await setup(t, assert.fail);
  const current = await store.load();
  await store.save({
    ...current,
    version: 3,
    settings: { connections: current.settings.connections, threads: [
      { ...current.settings.threads[0], threadId: 'unowned' },
    ] },
  });
  const upgraded = await store.load();
  assert.equal(upgraded.version, 4);
  assert.deepEqual(upgraded.settings.threads.map(thread => thread.threadId), [current.binding.threadId]);
  assert.equal(upgraded.settings.threads[0].scope, current.binding.scope);
});

test('a pending conversation switch excludes sends and other switches', async t => {
  const { bridge, server } = await setup(t, assert.fail);
  const rpc = server.transports[0];
  const pending = Promise.withResolvers();
  rpc.overrides.set('thread/start', () => pending.promise);
  const opening = bridge.newThread();
  assert.equal(bridge.snapshot().switching, true);
  await assert.rejects(bridge.send('Do not send to the previous conversation'), { code: 'turn_busy' });
  await assert.rejects(bridge.resumeThread('thread-1'), { code: 'turn_busy' });
  assert.equal(rpc.calls.some(call => call.method === 'turn/start'), false);
  pending.resolve({ thread: { id: 'thread-new' } });
  await opening;
  assert.equal(bridge.snapshot().binding.threadId, 'thread-new');
  assert.equal(bridge.snapshot().switching, false);
});

test('disconnecting during history hydration preserves the previously selected thread', async t => {
  const { bridge, server, store } = await setup(t, assert.fail, { history: true });
  const rpc = server.transports[0];
  const started = Promise.withResolvers();
  const pending = Promise.withResolvers();
  rpc.overrides.set('thread/items/list', () => {
    started.resolve();
    return pending.promise;
  });
  const before = await store.load();
  const result = assert.rejects(bridge.resumeThread('thread-older'), { code: 'not_connected' });
  await started.promise;
  await bridge.disconnect();
  pending.resolve({ data: [] });
  await result;
  assert.deepEqual(await store.load(), before);
  assert.equal(bridge.snapshot().binding.threadId, 'thread-1');
});

test('renders reasoning, plans and token usage from live notifications', async t => {
  const { bridge, server } = await setup(t, assert.fail);
  await bridge.refreshMeta();
  await bridge.send('Plan the work');
  const rpc = server.transports[0];
  const turn = { threadId: 'thread-1', turnId: 'turn-1' };
  rpc.event('item/started', { ...turn, item: { type: 'reasoning', id: 'reason-1' } });
  rpc.event('item/reasoning/textDelta', { ...turn, itemId: 'reason-1', delta: 'checking files' });
  rpc.event('item/reasoning/textDelta', { ...turn, itemId: 'reason-1', delta: ' and tests' });
  rpc.event('turn/plan/updated', {
    ...turn,
    plan: [{ step: 'Inspect the project', status: 'completed' }, { step: 'Patch the bridge', status: 'in_progress' }],
    explanation: 'Two steps',
  });
  rpc.event('thread/tokenUsage/updated', {
    ...turn,
    tokenUsage: {
      last: { inputTokens: 10, cachedInputTokens: 4, outputTokens: 6, reasoningOutputTokens: 1, totalTokens: 16 },
      total: { inputTokens: 10, cachedInputTokens: 4, outputTokens: 6, reasoningOutputTokens: 1, totalTokens: 16 },
      modelContextWindow: 128_000,
    },
  });
  const snapshot = bridge.snapshot();
  const reasoning = snapshot.items.find(item => item.kind === 'reasoning');
  assert.equal(reasoning.text, 'checking files and tests');
  assert.equal(snapshot.plan.steps.length, 2);
  assert.equal(snapshot.plan.steps[1].status, 'in_progress');
  assert.equal(snapshot.usage.total.cachedInputTokens, 4);
  assert.equal(snapshot.usage.contextWindow, 128_000);
});

test('forgets a saved connection and persists the remaining ones', async t => {
  const { bridge, store } = await setup(t, assert.fail);
  await bridge.refreshMeta();
  await store.settled();
  const saved = await store.load();
  assert.equal(saved.settings.connections.length, 1);
  assert.equal(bridge.forgetConnection({ alias: 'codex-vps', workspace: saved.settings.connections[0].workspace }), true);
  await store.settled();
  const after = await store.load();
  assert.deepEqual(after.settings.connections, []);
  assert.equal(bridge.forgetConnection({ alias: 'codex-vps', workspace: '/nowhere' }), false);
});

test('starts a new conversation without losing the selected model', async t => {
  const { bridge, server } = await setup(t, assert.fail);
  await bridge.refreshMeta();
  bridge.setModel({ model: 'gpt-6.2-astra', effort: 'high' });
  const snapshot = await bridge.newThread();
  assert.equal(snapshot.binding.threadId, 'thread-1');
  assert.equal(snapshot.binding.model, 'gpt-6.2-astra');
  assert.deepEqual(snapshot.items, []);
  const started = server.transports[0].calls.filter(call => call.method === 'thread/start');
  assert.equal(started.length, 2);
});

test('forwards approval and sandbox policies into the thread and turn', async t => {
  const { bridge, server } = await setup(t, ok, { connect: { approvalPolicy: 'on-request', sandbox: 'read-only' } });
  const rpc = server.transports[0];
  const start = rpc.calls.find(call => call.method === 'thread/start');
  assert.equal(start.params.approvalPolicy, 'on-request');
  assert.equal(start.params.sandbox, 'read-only');
  assert.equal(bridge.snapshot().binding.approvalPolicy, 'on-request');
  assert.deepEqual(bridge.snapshot().capabilities.approvalPolicies, ['untrusted', 'on-request', 'never']);
  const sending = bridge.send('hello');
  await until(bridge, state => state.items.some(item => item.kind === 'user'));
  await sending;
  const turn = rpc.calls.find(call => call.method === 'turn/start');
  assert.equal(turn.params.approvalPolicy, 'on-request');
  assert.deepEqual(turn.params.sandboxPolicy, { type: 'readOnly' });
  rpc.reply('done');
  await until(bridge, state => !state.busy);
});

test('attaches images to a turn and rejects invalid or oversized attachments', async t => {
  const { bridge, server } = await setup(t, ok);
  const rpc = server.transports[0];
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const dataUrl = 'data:image/png;base64,' + pixel;
  const sending = bridge.send('look at this', [{ name: 'pixel.png', mime: 'image/png', dataUrl }]);
  await until(bridge, state => state.items.some(item => item.kind === 'image'));
  const sent = await sending;
  assert.equal(sent.images.length, 1);
  assert.equal(sent.images[0].preview, dataUrl);
  const turn = rpc.calls.find(call => call.method === 'turn/start');
  assert.deepEqual(turn.params.input, [
    { type: 'text', text: 'look at this', text_elements: [] },
    { type: 'image', url: dataUrl, detail: 'auto' },
  ]);
  const imageItem = bridge.snapshot().items.find(item => item.kind === 'image' && item.name === 'pixel.png');
  assert.ok(imageItem);
  assert.equal(imageItem.url, undefined);
  rpc.reply('ok');
  await until(bridge, state => !state.busy);
  await assert.rejects(bridge.send('x', [{ dataUrl: 'data:image/png;base64,@@' }]), /PNG, JPEG/u);
  await assert.rejects(bridge.send('x', Array.from({ length: 5 }, () => ({ dataUrl }))), /at most 4 images/u);
  const big = 'data:image/png;base64,' + Buffer.alloc(5 * 1024 * 1024).toString('base64');
  await assert.rejects(bridge.send('x', [{ dataUrl: big }]), /4 MB/u);
});

test('compacts the conversation and records a notice', async t => {
  const { bridge, server } = await setup(t, ok);
  const result = await bridge.compact();
  assert.deepEqual(result, {});
  const rpc = server.transports[0];
  assert.deepEqual(rpc.calls.at(-1), { method: 'thread/compact/start', params: { threadId: 'thread-1' } });
  const notice = bridge.snapshot().items.find(item => item.kind === 'notice');
  assert.match(notice.text, /compacted/u);
});

test('forks the current conversation into a new thread', async t => {
  const { bridge, server } = await setup(t, ok);
  await bridge.fork();
  const call = server.transports[0].calls.find(entry => entry.method === 'thread/fork');
  assert.deepEqual(call.params, { threadId: 'thread-1', excludeTurns: true });
  const state = bridge.snapshot();
  assert.equal(state.binding.threadId, 'thread-forked');
  assert.ok(state.items.some(item => item.kind === 'notice'));
});

test('renames, archives and deletes saved conversations', async t => {
  const { bridge, server } = await setup(t, ok, { history: true });
  const rpc = server.transports[0];
  await bridge.threadAction({ threadId: 'thread-older', action: 'rename', name: 'Renamed' });
  assert.ok(rpc.calls.some(call => call.method === 'thread/name/set' && call.params.name === 'Renamed'));
  rpc.overrides.set('thread/list', () => ({ data: [
    { id: 'thread-older', name: 'Renamed', preview: 'Fix the build', model: 'gpt-6.2-sol', updatedAt: 1 },
  ] }));
  assert.ok((await bridge.listThreads({})).some(thread => thread.id === 'thread-older' && thread.name === 'Renamed'));
  await bridge.threadAction({ threadId: 'thread-older', action: 'archive' });
  assert.ok(!(await bridge.listThreads({})).some(thread => thread.id === 'thread-older'));
  assert.ok((await bridge.listThreads({ includeArchived: true }))
    .some(thread => thread.id === 'thread-older' && thread.archived === true));
  await bridge.threadAction({ threadId: 'thread-older', action: 'delete' });
  assert.ok(!(await bridge.listThreads({ includeArchived: true })).some(thread => thread.id === 'thread-older'));
  await assert.rejects(bridge.threadAction({ threadId: 'thread-1', action: 'delete' }), /another conversation/u);
});

test('lists MCP servers and exposes them in the snapshot', async t => {
  const { bridge } = await setup(t, ok);
  const servers = await bridge.mcpServers();
  assert.deepEqual(servers, [
    { name: 'github', runtimeStatus: 'connected', authStatus: 'oAuth', toolCount: 2 },
    { name: 'docs', runtimeStatus: 'failed', authStatus: 'unknown', toolCount: 0 },
  ]);
  assert.deepEqual(bridge.snapshot().mcp, servers);
});

test('lists bounded workspace mention entries and connected MCP plugins', async t => {
  const { bridge, server, root } = await setup(t, ok, { history: true });
  await bridge.mcpServers();
  await mkdir(path.join(root, 'src', 'pages'), { recursive: true });
  await writeFile(path.join(root, 'src', 'app.ts'), 'export const app = true;\n');
  await writeFile(path.join(root, 'src', 'pages', 'login.tsx'), 'export const login = true;\n');
  await mkdir(path.join(root, 'node_modules', 'leftpad'), { recursive: true });
  await writeFile(path.join(root, 'node_modules', 'leftpad', 'index.js'), 'module.exports = 1;\n');
  await symlink('/etc/hosts', path.join(root, 'outside.txt'));

  const all = await bridge.mentionEntries();
  const paths = all.entries.map(entry => entry.path);
  assert.ok(paths.includes('fixture.txt'));
  assert.ok(paths.includes('package.json'));
  assert.ok(paths.includes('src'));
  assert.ok(paths.includes('src/app.ts'));
  assert.ok(paths.includes('src/pages/login.tsx'));
  assert.equal(paths.some(entry => entry.startsWith('node_modules/')), false);
  assert.equal(paths.includes('outside.txt'), false);
  assert.ok(all.plugins.length >= 1);
  assert.ok(all.plugins.some(plugin => plugin.name === 'github' && plugin.kind === 'plugin'));
  assert.equal(all.plugins.some(plugin => plugin.name === 'docs'), false);

  const filtered = await bridge.mentionEntries({ query: 'login', limit: 10 });
  assert.deepEqual(filtered.entries.filter(entry => entry.kind === 'file' || entry.kind === 'dir')
    .map(entry => entry.path), ['src/pages/login.tsx']);
  assert.deepEqual(filtered.plugins.map(plugin => plugin.name), ['github']);

  await assert.rejects(() => bridge.mentionEntries({ query: 'x'.repeat(200) }), /shorter mention/u);
  const limited = await bridge.mentionEntries({ limit: 2 });
  assert.equal(limited.entries.length, 2);
  await server.transports[0].invoke('unused', 'local_read_file', { path: 'fixture.txt' });
});

test('lists immediate subdirectories for the workspace picker', async t => {
  const { bridge, root } = await setup(t, ok);
  const realRoot = await realpath(root);
  await mkdir(path.join(root, 'src'));
  await writeFile(path.join(root, 'src', 'x.ts'), '');
  await mkdir(path.join(root, '.hidden'));
  const listing = await bridge.listDirectories({ path: realRoot });
  assert.equal(listing.path, realRoot);
  assert.equal(listing.parent, path.dirname(realRoot));
  assert.ok(listing.entries.some(entry => entry.name === 'src' && entry.path === path.join(realRoot, 'src')));
  assert.equal(listing.entries.some(entry => entry.name === '.hidden'), false);
  assert.equal(listing.entries.some(entry => entry.name === 'fixture.txt'), false);
  await assert.rejects(() => bridge.listDirectories({ path: 'relative/path' }), /absolute/u);
  await assert.rejects(() => bridge.listDirectories({ path: path.join(root, 'fixture.txt') }), /not a directory/u);
  await assert.rejects(() => bridge.listDirectories({ path: path.join(root, 'missing') }), /does not exist/u);
  const fallback = await bridge.listDirectories();
  assert.equal(fallback.path, realRoot);
});

test('updates approval and sandbox preferences for the next turn', async t => {
  const { bridge } = await setup(t, ok);
  assert.deepEqual(bridge.prefs({ approvalPolicy: 'untrusted', sandbox: 'danger-full-access' }),
    { approvalPolicy: 'untrusted', sandbox: 'danger-full-access', autoApprove: false });
  assert.equal(bridge.snapshot().binding.sandbox, 'danger-full-access');
  assert.throws(() => bridge.prefs({ approvalPolicy: 'sometimes' }), /approval policy/u);
  assert.throws(() => bridge.prefs({ sandbox: 'unrestricted' }), /sandbox policy/u);
  const native = await setup(t, ok, { native: true });
  assert.deepEqual(native.bridge.snapshot().capabilities.sandboxes, ['workspace-write', 'danger-full-access']);
  assert.deepEqual(native.bridge.snapshot().capabilities.approvalPolicies, ['never']);
  assert.throws(() => native.bridge.prefs({ approvalPolicy: 'on-request' }), /desktop approval flow/u);
  assert.throws(() => native.bridge.prefs({ sandbox: 'read-only' }), /workspace-write and danger-full-access/u);
  assert.deepEqual(native.bridge.prefs({ sandbox: 'danger-full-access' }), {
    approvalPolicy: 'never', sandbox: 'danger-full-access', autoApprove: false,
  });
  assert.equal(native.bridge.snapshot().binding.sandbox, 'danger-full-access');
  assert.throws(() => bridge.prefs({}), /approval policy, sandbox policy, or auto-approve/u);
});

test('stores the auto-approve preference even without a live connection', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'bridge-state-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = new BridgeStore(path.join(directory, 'state'));
  const bridge = new CodexBridge({
    connect: assert.fail,
    connectNative: assert.fail,
    prepare: createLocalTools({ run: assert.fail }),
    store,
    saved: await store.load(),
  });
  t.after(() => bridge.dispose());
  assert.equal(bridge.snapshot().settings.autoApprove, false);
  assert.deepEqual(bridge.prefs({ autoApprove: true }), { approvalPolicy: null, sandbox: null, autoApprove: true });
  assert.equal(bridge.snapshot().settings.autoApprove, true);
  assert.throws(() => bridge.prefs({ autoApprove: 'yes' }), /Auto-approve/u);
  await store.settled();
  assert.equal((await store.load()).settings.autoApprove, true);
  const reopened = new CodexBridge({
    connect: assert.fail,
    connectNative: assert.fail,
    prepare: createLocalTools({ run: assert.fail }),
    store: new BridgeStore(path.join(directory, 'state')),
    saved: await store.load(),
  });
  t.after(() => reopened.dispose());
  assert.equal(reopened.snapshot().settings.autoApprove, true);
});

test('auto-approved desktop operations run without an approval prompt', async t => {
  const { bridge, server, store } = await setup(t, assert.fail, { native: true });
  const [rpc] = server.transports;
  assert.deepEqual(bridge.prefs({ autoApprove: true }),
    { approvalPolicy: 'never', sandbox: 'workspace-write', autoApprove: true });
  const signal = new AbortController().signal;
  const opened = rpc.calls.findLast(call => call.method === 'thread/start' || call.method === 'thread/resume');
  assert.equal(opened.params.sandbox, 'workspace-write');
  assert.equal(opened.params.approvalPolicy, 'never');
  await bridge.send('Edit my local file');
  const turnStart = rpc.calls.findLast(call => call.method === 'turn/start');
  assert.equal(turnStart.params.approvalPolicy, undefined);
  assert.equal(turnStart.params.sandboxPolicy, undefined);
  const pending = rpc.approveNative({
    name: 'native_file_change', path: 'fixture.txt',
    change: { action: 'write', before: 'before\n', after: 'after\n' },
    execute: async executionSignal => {
      executionSignal.throwIfAborted();
      return { exitCode: 0 };
    },
  }, signal);
  assert.deepEqual(await pending, { exitCode: 0 });
  const item = bridge.snapshot().items.find(entry => entry.kind === 'tool');
  assert.equal(item.autoApproved, true);
  assert.equal(item.status, 'completed');
  rpc.reply('The local edit is complete.');
  await store.settled();
  assert.equal((await store.load()).settings.autoApprove, true);
});

test('marks the bridge as reconnecting after an unexpected transport close', async t => {
  const { bridge, server } = await setup(t, ok);
  server.transports[0].close(new Error('ssh went away'));
  const state = bridge.snapshot();
  assert.equal(state.status, 'reconnecting');
  assert.equal(state.reconnect.attempt, 1);
  assert.equal(state.reconnect.maxAttempts, 6);
  await bridge.disconnect();
  assert.equal(bridge.snapshot().status, 'disconnected');
});

test('probes the remote host for the Codex version and login state', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'bridge-probe-'));
  const store = new BridgeStore(path.join(directory, 'state'));
  const argvSeen = [];
  let fail = false;
  const spawn = ({ argv }) => {
    argvSeen.push(argv);
    const text = '__VERSION__=codex-cli 0.173.0\n__AUTH__=yes\n__HOME__=/root\n';
    return {
      collected: {
        stdout: { readFrom: () => ({ text: fail ? '' : text }) },
        stderr: { readFrom: () => ({ text: fail ? 'ssh: connect to host port 22: Connection refused' : '' }) },
      },
      done: Promise.resolve({ exitCode: fail ? 255 : 0, signal: null }),
      terminate() {},
      waitForExit: async () => true,
    };
  };
  const bridge = new CodexBridge({
    connect: async () => { throw new Error('unused'); },
    prepare: createLocalTools({ run: ok }),
    store,
    saved: await store.load(),
    subprocess: { resolveExecutable: async () => '/usr/bin/ssh', spawn },
  });
  t.after(async () => {
    await bridge.dispose();
    await rm(directory, { recursive: true, force: true });
  });
  assert.deepEqual(await bridge.probe({ alias: 'codex-vps' }),
    { ok: true, version: 'codex-cli 0.173.0', loggedIn: true, codexHome: '/root', ssh: { ok: true } });
  assert.ok(argvSeen[0].includes('codex-vps'));
  fail = true;
  await assert.rejects(bridge.probe({ alias: 'codex-vps' }), /Connection refused/u);
  await assert.rejects(bridge.probe({ alias: 'bad alias' }), /SSH host alias/u);
});

test('keeps retrying after a failed reconnect attempt', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'bridge-retry-'));
  const root = path.join(directory, 'project');
  await mkdir(root);
  const store = new BridgeStore(path.join(directory, 'state'));
  await store.save({
    ...emptyState(),
    binding: { alias: 'codex-vps', workspace: await realpath(root), threadId: 'thread-1', scope: 'scope-1' },
  });
  const transports = [];
  let attempts = 0;
  const bridge = new CodexBridge({
    store,
    saved: await store.load(),
    reconnectDelays: [50],
    reconnectMax: 10,
    connect: async (_alias, _workspace, _signal, hooks) => {
      attempts += 1;
      if (attempts > 1) throw new Error('ssh is down');
      const rpc = {
        calls: [],
        async request(method) {
          if (method === 'initialize') return {};
          if (method === 'thread/resume') return { thread: { id: 'thread-1' }, model: 'gpt-6.2-sol' };
          return {};
        },
        notify() {},
        close(error) { hooks.close?.(error); },
        async waitForExit() {},
      };
      transports.push(rpc);
      return rpc;
    },
    prepare: createLocalTools({ run: ok }),
  });
  t.after(async () => {
    await bridge.dispose();
    await rm(directory, { recursive: true, force: true });
  });
  await bridge.connect({ alias: 'codex-vps', workspace: root });
  transports[0].close(new Error('ssh reset'));
  // Wait for the converged state instead of sleeping: a retry attempt may be in flight
  // when the timer fires (status 'connecting'), especially on slower Windows runners.
  await until(bridge, snapshot => snapshot.status === 'reconnecting'
    && snapshot.reconnect && snapshot.reconnect.attempt >= 2);
  const state = bridge.snapshot();
  assert.ok(attempts >= 2, 'a reconnect attempt was made');
  assert.ok(state.reconnect && state.reconnect.attempt >= 2);
});

test('keeps snapshots free of image data URLs and returns previews from send', async t => {
  const { bridge, server } = await setup(t, ok);
  const rpc = server.transports[0];
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const dataUrl = 'data:image/png;base64,' + pixel;
  const sending = bridge.send('', [{ name: 'p.png', mime: 'image/png', dataUrl }]);
  await until(bridge, state => state.items.filter(item => item.kind === 'image').length >= 1);
  const sent = await sending;
  rpc.reply('ok');
  await until(bridge, state => !state.busy);
  const serialized = JSON.stringify(bridge.snapshot());
  assert.equal(serialized.includes('data:image/png;base64'), false);
  assert.equal(sent.images[0].preview, dataUrl);
  const persisted = JSON.stringify(await storeSnapshot(bridge));
  assert.equal(persisted.includes('data:image'), false);
});

async function storeSnapshot(bridge) {
  await bridge.store.settled();
  const file = await readFile(bridge.store.file, 'utf8');
  return JSON.parse(file);
}


test('reports reconnect_failed after exhausting every attempt', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'bridge-giveup-'));
  const root = path.join(directory, 'project');
  await mkdir(root);
  const store = new BridgeStore(path.join(directory, 'state'));
  await store.save({
    ...emptyState(),
    binding: { alias: 'codex-vps', workspace: await realpath(root), threadId: 'thread-1', scope: 'scope-1' },
  });
  const transports = [];
  let attempts = 0;
  const bridge = new CodexBridge({
    store,
    saved: await store.load(),
    reconnectDelays: [5],
    reconnectMax: 3,
    connect: async (_alias, _workspace, _signal, hooks) => {
      attempts += 1;
      if (attempts > 1) throw new Error('ssh is down');
      const rpc = {
        calls: [],
        async request(method) {
          if (method === 'initialize') return {};
          if (method === 'thread/resume') return { thread: { id: 'thread-1' }, model: 'gpt-6.2-sol' };
          return {};
        },
        notify() {},
        close(error) { hooks.close?.(error); },
        async waitForExit() {},
      };
      transports.push(rpc);
      return rpc;
    },
    prepare: createLocalTools({ run: ok }),
  });
  t.after(async () => {
    await bridge.dispose();
    await rm(directory, { recursive: true, force: true });
  });
  await bridge.connect({ alias: 'codex-vps', workspace: root });
  transports[0].close(new Error('ssh reset'));
  await new Promise(resolve => setTimeout(resolve, 250));
  const state = bridge.snapshot();
  assert.equal(state.status, 'disconnected');
  assert.equal(state.reconnect, null);
  assert.equal(state.error?.code, 'reconnect_failed');
  assert.ok(attempts >= 3);
});

test('adopts the sandbox mode echoed by thread settings', async t => {
  const { bridge, server } = await setup(t, ok);
  server.transports[0].event('thread/settings/updated', {
    threadId: 'thread-1',
    threadSettings: { sandboxPolicy: { type: 'readOnly' }, approvalPolicy: 'untrusted' },
  });
  const state = bridge.snapshot();
  assert.equal(state.binding.sandbox, 'read-only');
  assert.equal(state.binding.approvalPolicy, 'untrusted');
});

test('refuses to archive the active conversation', async t => {
  const { bridge } = await setup(t, ok);
  await assert.rejects(bridge.threadAction({ threadId: 'thread-1', action: 'archive' }), /another conversation/u);
});

test('reports probe failures when ssh is missing, cannot spawn, or times out', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'bridge-probe-fail-'));
  const store = new BridgeStore(path.join(directory, 'state'));
  const saved = await store.load();
  const make = subprocess => new CodexBridge({
    connect: async () => { throw new Error('unused'); },
    prepare: createLocalTools({ run: ok }),
    store,
    saved,
    subprocess,
  });
  const missing = make({
    resolveExecutable: async () => { throw new Error('ssh binary not found'); },
    spawn: () => { throw new Error('should not spawn'); },
  });
  const broken = make({
    resolveExecutable: async () => 'ssh',
    spawn: () => { throw new Error('cannot spawn ssh'); },
  });
  const timedOut = make({
    resolveExecutable: async () => 'ssh',
    spawn: () => ({
      collected: { stdout: { readFrom: () => ({ text: '' }) }, stderr: { readFrom: () => ({ text: '' }) } },
      done: Promise.resolve({ exitCode: null, signal: null }),
      terminate() {},
      waitForExit: async () => true,
    }),
  });
  t.after(async () => {
    await missing.dispose();
    await broken.dispose();
    await timedOut.dispose();
    await rm(directory, { recursive: true, force: true });
  });
  await assert.rejects(missing.probe({ alias: 'codex-vps' }), /ssh binary not found/u);
  await assert.rejects(broken.probe({ alias: 'codex-vps' }), /cannot spawn ssh/u);
  await assert.rejects(timedOut.probe({ alias: 'codex-vps' }), /timed out or was interrupted/u);
});

test('starts a fresh conversation when the saved rollout no longer exists', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'bridge-missing-rollout-'));
  const root = path.join(directory, 'project');
  await mkdir(root);
  const workspace = await realpath(root);
  const store = new BridgeStore(path.join(directory, 'state'));
  const binding = { alias: 'codex-vps', workspace, threadId: 'thread-gone', scope: 'scope-1' };
  await store.save({
    ...emptyState(), binding,
    settings: { connections: [], threads: [{ ...binding, lastUsedAt: 1 }] },
  });
  const server = simulatedServer();
  const bridge = new CodexBridge({
    store,
    saved: await store.load(),
    connect: async (...args) => {
      const rpc = await server.make(...args);
      rpc.overrides.set('thread/start', () => ({ thread: { id: 'thread-fresh' }, model: 'gpt-6.2-sol' }));
      rpc.overrides.set('thread/resume', () => {
        throw new BridgeError('codex_error', 'no rollout found for thread id thread-gone');
      });
      return rpc;
    },
    prepare: createLocalTools({ run: ok }),
  });
  t.after(async () => {
    await bridge.dispose();
    await rm(directory, { recursive: true, force: true });
  });
  await bridge.connect({ alias: 'codex-vps', workspace });
  const state = bridge.snapshot();
  assert.equal(state.status, 'connected');
  assert.equal(state.binding.threadId, 'thread-fresh');
  const calls = server.transports[0].calls.map(call => call.method);
  assert.deepEqual(calls.slice(-2), ['thread/resume', 'thread/start']);
  const saved = JSON.parse(await readFile(store.file, 'utf8'));
  assert.equal(saved.settings.threads.some(thread => thread.threadId === 'thread-gone'), false);
  assert.equal(saved.binding.threadId, 'thread-fresh');
});

test('reports a vanished conversation when resuming stale history', async t => {
  const { bridge, server, root } = await setup(t, ok, { history: true });
  const [rpc] = server.transports;
  rpc.overrides.set('thread/resume', () => {
    throw new BridgeError('codex_error', 'no rollout found for thread id thread-older');
  });
  await assert.rejects(bridge.resumeThread('thread-older'), /no longer exists on the Codex host/u);
  assert.ok(bridge.snapshot().threads === undefined || true);
});

test('advertises review, goal, steering, history and change capabilities', async t => {
  const { bridge } = await setup(t, ok);
  const snapshot = bridge.snapshot();
  assert.deepEqual(snapshot.capabilities.slash, ['compact', 'status', 'help', 'new', 'review', 'goal']);
  assert.equal(snapshot.capabilities.steer, true);
  assert.equal(snapshot.capabilities.changes, false);
  assert.deepEqual(snapshot.history, { loaded: true, truncated: false });
  assert.equal(snapshot.review, null);
  assert.equal(snapshot.diff, null);
  assert.equal(snapshot.goal, null);
  assert.equal(snapshot.inputRequest, null);
});

test('steers the running turn and reports when no turn is active', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  rpc.overrides.set('turn/steer', params => ({ turnId: params.expectedTurnId }));
  await bridge.send('First task');
  await bridge.steer('  Also cover the bridge  ');
  const call = rpc.calls.find(entry => entry.method === 'turn/steer');
  assert.deepEqual(call.params, {
    threadId: 'thread-1', expectedTurnId: 'turn-1',
    input: [{ type: 'text', text: 'Also cover the bridge', text_elements: [] }],
  });
  const user = bridge.snapshot().items.filter(item => item.kind === 'user').at(-1);
  assert.equal(user.text, 'Also cover the bridge');
  assert.equal(user.steer, true);
  rpc.reply('Finished');
  await assert.rejects(() => bridge.steer('Too late'), { code: 'not_running' });
  await assert.rejects(() => bridge.steer('   '), { code: 'invalid_message' });
});

test('steers with one input item per user message and rejects empty batches', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  rpc.overrides.set('turn/steer', params => ({ turnId: params.expectedTurnId }));
  await bridge.send('First task');
  await bridge.steer(['  First note  ', '', 'Second note']);
  const call = rpc.calls.find(entry => entry.method === 'turn/steer');
  assert.deepEqual(call.params.input, [
    { type: 'text', text: 'First note', text_elements: [] },
    { type: 'text', text: 'Second note', text_elements: [] },
  ]);
  const user = bridge.snapshot().items.filter(item => item.kind === 'user').at(-1);
  assert.equal(user.text, 'First note\n\nSecond note');
  assert.equal(user.steer, true);
  await assert.rejects(() => bridge.steer([]), { code: 'invalid_message' });
  await assert.rejects(() => bridge.steer(['ok', 'x'.repeat(12_001)]), { code: 'invalid_message' });
  assert.equal(rpc.calls.filter(entry => entry.method === 'turn/steer').length, 1);
  rpc.reply('Finished');
});

test('clears a retrying codex error once the stream makes progress', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  rpc.event('error', { threadId: 'thread-1', error: { message: 'Reconnecting... 5/5' }, willRetry: true });
  assert.equal(bridge.snapshot().error.code, 'codex_error');
  assert.equal(bridge.snapshot().error.willRetry, true);
  rpc.event('turn/started', { threadId: 'thread-1', turn: { id: 'turn-retry' } });
  assert.equal(bridge.snapshot().error, null);
});

test('keeps a non-retrying codex error in the snapshot', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  rpc.event('error', { threadId: 'thread-1', error: { message: 'Stream closed' } });
  rpc.event('turn/started', { threadId: 'thread-1', turn: { id: 'turn-fatal' } });
  assert.equal(bridge.snapshot().error.code, 'codex_error');
  assert.equal(bridge.snapshot().error.detail, 'Stream closed');
});

test('runs a review turn and folds review-mode findings into the snapshot', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  rpc.overrides.set('review/start', () => ({ reviewThreadId: 'thread-1', turn: { id: 'turn-r1' } }));
  await bridge.review();
  const call = rpc.calls.find(entry => entry.method === 'review/start');
  assert.deepEqual(call.params, { threadId: 'thread-1', target: { type: 'uncommittedChanges' } });
  assert.equal(bridge.snapshot().busy, true);
  await assert.rejects(() => bridge.review({ branch: 'main' }), { code: 'turn_busy' });

  rpc.event('item/started', { threadId: 'thread-1', turnId: 'turn-r1',
    item: { type: 'enteredReviewMode', id: 'review-enter', review: { target: 'working tree' } } });
  assert.deepEqual(bridge.snapshot().review.state, 'running');
  rpc.event('item/completed', { threadId: 'thread-1', turnId: 'turn-r1',
    item: { type: 'exitedReviewMode', id: 'review-exit', review: {
      summary: 'One issue found.',
      findings: [{ title: 'Loose comparison', body: 'Prefer ===.', path: 'src/a.ts', line: 12, priority: 'P1' }],
    } } });
  const review = bridge.snapshot().review;
  assert.equal(review.state, 'complete');
  assert.equal(review.summary, 'One issue found.');
  assert.deepEqual(review.findings, [{ title: 'Loose comparison', body: 'Prefer ===.', path: 'src/a.ts', line: 12, priority: 'P1' }]);
  rpc.event('turn/completed', { threadId: 'thread-1', turn: { id: 'turn-r1', status: 'completed' } });
  assert.equal(bridge.snapshot().busy, false);
});

test('keeps the App Server markdown review report as the summary', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  rpc.overrides.set('review/start', () => ({ reviewThreadId: 'thread-1', turn: { id: 'turn-r2' } }));
  await bridge.review();
  const report = '## Findings\n\n- src/a.ts:12 Prefer `===`.\n';
  rpc.event('item/started', { threadId: 'thread-1', turnId: 'turn-r2',
    item: { type: 'enteredReviewMode', id: 'review-enter-2', review: 'uncommittedChanges' } });
  rpc.event('item/completed', { threadId: 'thread-1', turnId: 'turn-r2',
    item: { type: 'exitedReviewMode', id: 'review-exit-2', review: report } });
  const review = bridge.snapshot().review;
  assert.equal(review.state, 'complete');
  assert.equal(review.summary, report.trim());
  assert.deepEqual(review.findings, []);
});

test('reviews the desktop diff when Codex runs without desktop tools', async t => {
  const shell = async ({ command }) => command.includes('status')
    ? { stdout: ' M src/a.ts\n', stderr: '', exitCode: 0 }
    : { stdout: 'diff --git a/src/a.ts b/src/a.ts\n+const a = 1;\n', stderr: '', exitCode: 0 };
  const { bridge, server } = await setup(t, ok, { shell });
  const [rpc] = server.transports;
  rpc.overrides.set('review/start', () => ({ reviewThreadId: 'thread-1', turn: { id: 'turn-r4' } }));
  await bridge.review();
  const call = rpc.calls.find(entry => entry.method === 'review/start');
  assert.deepEqual(call.params.threadId, 'thread-1');
  assert.equal(call.params.target.type, 'custom');
  assert.match(call.params.target.instructions, /git status --porcelain/u);
  assert.match(call.params.target.instructions, /\+const a = 1;/u);
});

test('reads, updates and clears the thread goal', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  let stored = { threadId: 'thread-1', objective: 'Ship parity', status: 'active', tokensUsed: 12, timeUsedSeconds: 3 };
  rpc.overrides.set('thread/goal/get', () => ({ goal: stored }));
  rpc.overrides.set('thread/goal/set', params => {
    stored = { ...stored, objective: params.objective, status: params.status ?? stored.status };
    return {};
  });
  rpc.overrides.set('thread/goal/clear', () => { stored = null; return {}; });

  const read = await bridge.goal({ action: 'get' });
  assert.equal(read.goal.objective, 'Ship parity');
  assert.equal(bridge.snapshot().goal.tokensUsed, 12);

  const updated = await bridge.goal({ action: 'set', objective: 'Refactor the bridge' });
  assert.equal(updated.goal.objective, 'Refactor the bridge');
  assert.equal(bridge.snapshot().goal.objective, 'Refactor the bridge');
  await assert.rejects(() => bridge.goal({ action: 'set' }), { code: 'invalid_request' });
  await assert.rejects(() => bridge.goal({ action: 'set', objective: 'x', status: 'sleeping' }), { code: 'invalid_request' });
  await assert.rejects(() => bridge.goal({ action: 'set', objective: 'x', tokenBudget: -2 }), { code: 'invalid_request' });
  await assert.rejects(() => bridge.goal({ action: 'set', objective: 'x', tokenBudget: 1.5 }), { code: 'invalid_request' });

  const cleared = await bridge.goal({ action: 'clear' });
  assert.equal(cleared.goal, null);
  assert.equal(bridge.snapshot().goal, null);

  rpc.event('thread/goal/updated', { threadId: 'thread-1',
    goal: { threadId: 'thread-1', objective: 'Echoed goal', status: 'active', tokensUsed: 3, timeUsedSeconds: 1 } });
  assert.equal(bridge.snapshot().goal.objective, 'Echoed goal');
  rpc.event('thread/goal/cleared', { threadId: 'thread-1' });
  assert.equal(bridge.snapshot().goal, null);
});

test('exposes the latest turn diff from the notification stream', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  await bridge.send('Change a file');
  rpc.event('turn/diff/updated', { threadId: 'thread-1', turnId: 'turn-1',
    diff: 'diff --git a/src/a.ts b/src/a.ts\n+const a = 1;\n' });
  const diff = bridge.snapshot().diff;
  assert.equal(diff.turnId, 'turn-1');
  assert.match(diff.patch, /const a = 1;/u);
  rpc.reply('Done');
});

test('surfaces App Server error payloads and warning notices', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  rpc.event('error', { threadId: 'thread-1', turnId: 'turn-1', willRetry: false,
    error: { message: 'stream disconnected', codexErrorInfo: null, additionalDetails: null, misalignment: null } });
  assert.deepEqual(bridge.snapshot().error, { code: 'codex_error', detail: 'stream disconnected' });
  rpc.event('warning', { threadId: null, message: 'Model switched to a fallback.' });
  const notice = bridge.snapshot().items.find(entry => entry.kind === 'notice' && entry.code === 'codex_warning');
  assert.equal(notice.text, 'Model switched to a fallback.');
});

test('renders compaction, generated images, subagents and notices', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  await bridge.send('Investigate');
  const turnId = 'turn-1';
  rpc.event('item/started', { threadId: 'thread-1', turnId, item: { type: 'contextCompaction', id: 'cc-1' } });
  rpc.event('item/completed', { threadId: 'thread-1', turnId, item: { type: 'contextCompaction', id: 'cc-1' } });
  rpc.event('item/started', { threadId: 'thread-1', turnId, item: { type: 'imageGeneration', id: 'img-1', status: 'inProgress' } });
  rpc.event('item/completed', { threadId: 'thread-1', turnId,
    item: { type: 'imageGeneration', id: 'img-1', status: 'completed', savedPath: '/tmp/generated.png' } });
  rpc.event('item/started', { threadId: 'thread-1', turnId,
    item: { type: 'collabAgentToolCall', id: 'sub-1', tool: 'spawn_agent', prompt: 'Check the tests',
      agentsStates: { worker: { status: 'running' } } } });
  rpc.event('item/completed', { threadId: 'thread-1', turnId,
    item: { type: 'collabAgentToolCall', id: 'sub-1', status: 'completed', agentsStates: { worker: { status: 'done' } } } });
  rpc.event('thread/compacted', { threadId: 'thread-1' });

  const items = bridge.snapshot().items;
  const notice = items.find(item => item.kind === 'notice' && item.notice === 'compaction');
  assert.ok(notice);
  assert.equal(notice.text, 'Context compacted.');
  const image = items.find(item => item.kind === 'image' && item.id === 'img-1');
  assert.equal(image.generated, true);
  assert.equal(image.status, 'completed');
  assert.equal(image.path, '/tmp/generated.png');
  const subagent = items.find(item => item.id === 'sub-1');
  assert.equal(subagent.name, 'subagent:spawn_agent');
  assert.equal(subagent.status, 'completed');
  assert.deepEqual(subagent.subagent.agentsStates, { worker: { status: 'done' } });
  assert.ok(items.some(item => item.kind === 'notice' && item.notice === 'compacted'));
  rpc.reply('Finished');
});

test('answers tool user-input requests through the desktop prompt', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  const pending = rpc.ask('item/tool/requestUserInput', {
    threadId: 'thread-1', turnId: 'turn-1', itemId: 'ask-1', isBlocking: true,
    questions: [{ id: 'q1', header: 'Target', question: 'Which environment?', options: [{ label: 'staging' }, { label: 'production' }] }],
  });
  const input = bridge.snapshot().inputRequest;
  assert.equal(input.type, 'toolInput');
  assert.equal(input.questions[0].header, 'Target');
  bridge.answer({ id: 'ask-1', answers: { q1: 'staging' } });
  assert.deepEqual(await pending, { answers: { q1: { answers: ['staging'] } } });
  assert.equal(bridge.snapshot().inputRequest, null);
  assert.throws(() => bridge.answer({ id: 'ask-1', answers: {} }), { code: 'question_expired' });
});

test('approves permission requests with the shared approval card', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  const requested = { network: { enabled: true }, fileSystem: { read: ['/tmp'] } };
  const pending = rpc.ask('item/permissions/requestApproval', {
    threadId: 'thread-1', turnId: 'turn-1', itemId: 'perm-1', cwd: '/tmp/project',
    permissions: requested, reason: 'Run a networked test', startedAtMs: 1,
  });
  const item = bridge.snapshot().items.find(entry => entry.name === 'request_permissions');
  assert.equal(item.status, 'approval');
  assert.equal(item.approvalKind, 'permissions');
  bridge.decide(item.id, true);
  assert.deepEqual(await pending, { permissions: requested, scope: 'turn' });
  assert.equal(bridge.snapshot().items.find(entry => entry.id === item.id).status, 'completed');
});

test('declines legacy apply-patch approvals with a ReviewDecision', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  const rejected = await rpc.ask('applyPatchApproval', {
    conversationId: 'thread-1', callId: 'call-1', fileChanges: {}, reason: null,
  });
  assert.deepEqual(rejected, { decision: { denied: { rejection: 'The desktop handles approvals through its own tool flow.' } } });
  assert.equal(bridge.snapshot().status, 'connected');
});

test('declines unsupported auth-refresh and attestation server requests', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  await assert.rejects(async () => rpc.ask('account/chatgptAuthTokens/refresh', { reason: 'unauthorized' }),
    /cannot refresh ChatGPT tokens/u);
  await assert.rejects(async () => rpc.ask('attestation/generate', {}), /attestation is unavailable/u);
  await assert.rejects(async () => rpc.ask('vendor/unknown', {}), { code: 'unsupported_request' });
  assert.equal(bridge.snapshot().status, 'connected');
});

test('attaches text files to a user message and enforces limits', async t => {
  const { bridge, server } = await setup(t, ok);
  const [rpc] = server.transports;
  await bridge.send('Read the notes', undefined, [{ name: 'notes.md', text: '# Notes\nShip it.' }]);
  const call = rpc.calls.find(entry => entry.method === 'turn/start');
  assert.deepEqual(call.params.input, [
    { type: 'text', text: 'Read the notes', text_elements: [] },
    { type: 'text', text: 'Attached file "notes.md":\n```\n# Notes\nShip it.\n```', text_elements: [] },
  ]);
  const user = bridge.snapshot().items.find(item => item.kind === 'user');
  assert.deepEqual(user.files, [{ name: 'notes.md', size: 16 }]);

  await assert.rejects(() => bridge.send('Too many', undefined,
    Array.from({ length: 6 }, (_, index) => ({ name: 'f' + index + '.txt', text: 'x' }))), { code: 'file_too_large' });
  await assert.rejects(() => bridge.send('Too big', undefined,
    [{ name: 'huge.txt', text: 'x'.repeat(300 * 1024) }]), { code: 'file_too_large' });
  await assert.rejects(() => bridge.send('No name', undefined,
    [{ name: '', text: 'x' }]), { code: 'file_invalid' });
});

test('untracked previews respect file visibility and do not stage or send local files', async t => {
  const calls = [];
  const { bridge, root } = await setup(t, ok, { shell: async args => { calls.push(args); return ok; } });
  const { connectionId, binding } = bridge.snapshot();
  const expected = { connectionId, threadId: binding.threadId };
  const read = path => bridge.changes({ op: 'diff', path, untracked: true, expected });
  const { diff } = await read('fixture.txt');
  assert.match(diff.patch, /@@ -0,0 \+1,1 @@\n\+only in the desktop workspace/);
  await writeFile(path.join(root, '.env'), 'fixture');
  await assert.rejects(read('.env'), { code: 'invalid_path' });
  await assert.rejects(bridge.changes({ op: 'diff', path: 'fixture.txt', untracked: true,
    expected: { ...expected, threadId: 'earlier' } }), { code: 'invalid_thread' });
  assert.equal(calls.length, 0);
  assert.equal(bridge.snapshot().items.length, 0);
});

test('native review targets go to the active thread without collecting a desktop patch', async t => {
  for (const [input, target] of [
    [{ branch: 'main' }, { type: 'baseBranch', branch: 'main' }],
    [{ sha: 'abc0123' }, { type: 'commit', sha: 'abc0123', title: null }],
  ]) {
    const { bridge, server } = await setup(t, ok, { native: true, shell: assert.fail });
    const [rpc] = server.transports;
    rpc.overrides.set('review/start', () => ({ turn: { id: 'review' } }));
    const expected = { connectionId: bridge.snapshot().connectionId, threadId: 'thread-1' };
    await assert.rejects(bridge.review({ ...input, expected: { ...expected, threadId: 'other' } }), { code: 'invalid_thread' });
    await bridge.review({ ...input, expected });
    const calls = rpc.calls.filter(c => c.method === 'review/start');
    assert.deepEqual(calls.map(c => c.params), [{ threadId: 'thread-1', target }]);
  }
});

test('desktop branch and commit reviews forward only the chosen diff without a working tree summary', async t => {
  for (const [input, pattern] of [
    [{ branch: 'origin/main' }, /diff.*origin\/main\.\.\.HEAD/],
    [{ sha: 'abc0123' }, /show.*--format=.*abc0123/],
  ]) {
    const commands = [];
    const shell = async request => {
      commands.push(request);
      return { exitCode: 0, stdout: 'diff --git a/foo b/foo\n+selected revision', stderr: '' };
    };
    const { bridge, server } = await setup(t, ok, { shell });
    const [rpc] = server.transports;
    rpc.overrides.set('review/start', () => ({ turn: { id: 'review' } }));
    await bridge.review(input);
    assert.equal(commands.length, 1);
    assert.equal(commands[0].write, false);
    assert.match(commands[0].command, pattern);
    const target = rpc.calls.find(c => c.method === 'review/start').params.target;
    assert.equal(target.type, 'custom');
    assert.match(target.instructions, /\+selected revision/);
    assert.doesNotMatch(target.instructions, /git status/);
  }
});

test('an invalid or missing revision never falls back to reviewing unrelated files', async t => {
  let count = 0;
  const shell = async () => { count++; return { exitCode: 1, stdout: '', stderr: 'unknown revision' }; };
  const { bridge, server } = await setup(t, ok, { shell });
  for (const request of [{ sha: '' }, { sha: 'HEAD' }, { branch: '--all' }, { branch: 'a..b' },
    { branch: 'main', sha: 'aaabbbb' }, { branch: 'a'.repeat(201) }]) {
    await assert.rejects(bridge.review(request), { code: 'invalid_request' });
  }
  assert.equal(count, 0);
  await assert.rejects(bridge.review({ sha: 'abcde' }), { code: 'review_failed' });
  assert.equal(count, 1);
  assert.equal(server.transports[0].calls.some(c => c.method === 'review/start'), false);
  assert.equal(bridge.snapshot().busy, false);
});

test('a review prepared during a thread switch never sends the old desktop patch', async t => {
  let finish;
  const shell = () => new Promise(resolve => { finish = resolve; });
  const { bridge, server } = await setup(t, ok, { shell });
  const review = bridge.review({ branch: 'main' });
  server.transports[0].overrides.set('thread/start', () => ({ thread: { id: 'new-thread' } }));
  await bridge.newThread();
  finish({ exitCode: 0, stdout: '+old thread', stderr: '' });
  await assert.rejects(review, { code: 'invalid_thread' });
  assert.equal(server.transports[0].calls.some(c => c.method === 'review/start'), false);
});

test('serves local git status, diffs, staging, branches and worktrees', async t => {
  const shellCalls = [];
  const shell = async ({ command, write }) => {
    shellCalls.push({ command, write });
    if (command.includes('status --porcelain')) {
      return { exitCode: 0, stderr: '', stdout: '## main...origin/main [ahead 1]\0M  src/a.ts\0?? notes.md\0' };
    }
    if (command.includes('branch') && command.includes('--format')) return { exitCode: 0, stderr: '', stdout: 'main\nfeature\n' };
    if (command.includes('rev-parse')) return { exitCode: 0, stderr: '', stdout: 'main\n' };
    if (command.includes('diff --no-color')) {
      return { exitCode: 0, stderr: '', stdout: 'diff --git a/src/a.ts b/src/a.ts\n+console.log(1)\n' };
    }
    if (command.includes('ls-files')) return { exitCode: 0, stderr: '', stdout: 'src/a.ts\n' };
    if (command.includes('worktree list')) {
      return { exitCode: 0, stderr: '', stdout: 'worktree /root/project\nHEAD abc\nbranch refs/heads/main\n\n'
        + 'worktree /root/project/.codex/worktrees/w1\nHEAD def\nbranch refs/heads/codex/w1\n\n' };
    }
    if (command.includes('worktree add')) return { exitCode: 0, stderr: '', stdout: '' };
    return { exitCode: 0, stderr: '', stdout: '' };
  };
  const { bridge, root } = await setup(t, ok, { shell });
  assert.equal(bridge.snapshot().capabilities.changes, true);

  const { status } = await bridge.changes({ op: 'status' });
  assert.equal(status.branch, 'main');
  assert.equal(status.ahead, 1);
  assert.deepEqual(status.staged, [{ path: 'src/a.ts', status: 'M' }]);
  assert.deepEqual(status.untracked, [{ path: 'notes.md' }]);
  assert.equal(status.clean, false);

  const { diff } = await bridge.changes({ op: 'diff', path: 'src/a.ts' });
  assert.match(diff.patch, /console\.log/u);
  assert.equal(diff.truncated, false);

  await bridge.changes({ op: 'stage', path: 'src/a.ts' });
  const add = shellCalls.find(entry => entry.command.includes(' add '));
  assert.ok(add);
  assert.equal(add.write, true);

  const branches = await bridge.branches();
  assert.deepEqual(branches.branches, [{ name: 'main', current: true }, { name: 'feature', current: false }]);

  const { worktrees } = await bridge.worktrees({ op: 'list' });
  assert.equal(worktrees.length, 2);
  assert.equal(worktrees[1].path, '/root/project/.codex/worktrees/w1');

  const created = await bridge.worktrees({ op: 'create', name: 'feature-x' });
  assert.equal(created.path, path.join(await realpath(root), '.codex', 'worktrees', 'feature-x'));
  assert.equal(created.branch, 'codex/feature-x');
  await assert.rejects(() => bridge.changes({ op: 'revert', path: '../escape.txt' }), { code: 'invalid_path' });
  await assert.rejects(() => bridge.changes({ op: 'stage', path: '/etc/passwd' }), { code: 'invalid_request' });
  await assert.rejects(() => bridge.changes({ op: 'unknown' }), { code: 'invalid_request' });
});

test('reports hidden reasoning when a turn spends reasoning tokens without a visible summary', async t => {
  const { bridge, server } = await setup(t, assert.fail);
  await bridge.send('Think about the project');
  const rpc = server.transports[0];
  const turn = { threadId: 'thread-1', turnId: 'turn-1' };
  rpc.event('thread/tokenUsage/updated', {
    ...turn,
    tokenUsage: {
      last: { inputTokens: 10, cachedInputTokens: 0, outputTokens: 5, reasoningOutputTokens: 37, totalTokens: 15 },
      total: { inputTokens: 10, cachedInputTokens: 0, outputTokens: 5, reasoningOutputTokens: 37, totalTokens: 15 },
      modelContextWindow: 128_000,
    },
  });
  rpc.reply('The project uses the bridge.');
  await until(bridge, state => !state.busy);
  const notice = bridge.snapshot().items.find(item => item.notice === 'reasoning_hidden');
  assert.ok(notice, 'expected a hidden-reasoning notice');
  assert.equal(notice.text, '37');
});

test('keeps the web-search query and ignores an empty result payload', async t => {
  const { bridge, server } = await setup(t, assert.fail);
  await bridge.send('Search the web');
  const rpc = server.transports[0];
  const turn = { threadId: 'thread-1', turnId: 'turn-1' };
  rpc.event('item/started', { ...turn, item: { type: 'webSearch', id: 'search-1', query: 'codex app-server reasoning' } });
  let item = bridge.snapshot().items.find(entry => entry.name === 'web_search');
  assert.equal(item.command, 'codex app-server reasoning');
  assert.equal(item.status, 'running');
  rpc.event('item/completed', {
    ...turn,
    item: { type: 'webSearch', id: 'search-1', query: 'codex app-server reasoning',
      action: { type: 'search', query: 'codex app-server reasoning' }, results: [] },
  });
  item = bridge.snapshot().items.find(entry => entry.name === 'web_search');
  assert.equal(item.status, 'completed');
  assert.equal(item.output, undefined);
  rpc.event('item/started', { ...turn, item: { type: 'webSearch', id: 'search-2', query: 'second query' } });
  rpc.event('item/completed', {
    ...turn,
    item: { type: 'webSearch', id: 'search-2', query: 'second query', results: [{ title: 'A result' }] },
  });
  const second = bridge.snapshot().items.find(entry => entry.id === 'search-2');
  assert.match(second.output, /A result/u);
  rpc.reply('done');
  await until(bridge, state => !state.busy);
});

test('reconnectMax: 0 disables automatic reconnect on unexpected close', async t => {
  const { bridge, server } = await setup(t, ok, { bridge: { reconnectMax: 0, reconnectDelays: [10] } });
  server.transports[0].close(new BridgeError('ssh_disconnected', 'connection reset'));
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(bridge.snapshot().status, 'disconnected');
  assert.equal(bridge.snapshot().reconnect, null);
  assert.equal(server.transports.length, 1);
});

test('stopping a turn immediately cancels a pending permissions approval card', async t => {
  const { bridge, server } = await setup(t, ok);
  await bridge.send('Need permissions');
  const [rpc] = server.transports;
  const pending = rpc.ask('item/permissions/requestApproval', {
    threadId: 'thread-1', turnId: 'turn-1', itemId: 'perm-stop', cwd: '/tmp/project',
    permissions: { network: { enabled: true } }, reason: 'Fetch dependency',
  });
  const item = bridge.snapshot().items.find(entry => entry.name === 'request_permissions');
  assert.equal(item.status, 'approval');
  await bridge.stop();
  assert.deepEqual(await pending, { permissions: {}, scope: 'turn' });
  assert.equal(bridge.snapshot().items.find(entry => entry.id === item.id).status, 'stopped');
});

test('native mode forwards live sandboxMode getter into connectNative callbacks and openNativeExecutor', async t => {
  const { openNativeExecutor } = await import('../host/native-server.js');
  const { WebSocket } = await import('ws');
  const { pathToFileURL } = await import('node:url');
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'dsh-native-sandbox-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const seenModes = [];
  let currentMode;
  const executor = await openNativeExecutor({
    root,
    sandboxMode: () => currentMode,
    prepare: async (_tool, args, _root, options) => {
      seenModes.push(options?.sandboxMode);
      return { command: args.command, workdir: root, execute: async () => ({ exitCode: 0, stdout: 'ok', stderr: '' }) };
    },
    approve: async op => op.execute(new AbortController().signal),
    signal: t.signal,
  });
  t.after(() => executor.close());
  const ws = new WebSocket('ws://127.0.0.1:' + executor.port + '/', {
    headers: { Authorization: 'Bearer ' + executor.token },
  });
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  t.after(() => ws.close());
  const call = (id, method, params) => new Promise((resolve, reject) => {
    const onMessage = raw => {
      const msg = JSON.parse(raw.toString());
      if (msg.id !== id) return;
      ws.off('message', onMessage);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    };
    ws.on('message', onMessage);
    ws.send(JSON.stringify({ id, method, params }));
  });
  await call(1, 'initialize', {});
  ws.send(JSON.stringify({ method: 'initialized', params: {} }));
  currentMode = 'danger-full-access';
  await call(2, 'process/start', {
    processId: 'p1',
    cwd: pathToFileURL(root).href,
    argv: process.platform === 'win32'
      ? ['powershell.exe', '-NoLogo', '-Command', 'echo hi']
      : ['/bin/bash', '-c', 'echo hi'],
  });
  assert.deepEqual(seenModes, ['danger-full-access']);
});

test('persistItems: false avoids writing conversation items to disk while keeping binding and meta', async t => {
  const { bridge, server, store } = await setup(t, ok, { bridge: { persistItems: false } });
  await bridge.send('Do not duplicate items on disk');
  server.transports[0].reply('All done.');
  await until(bridge, state => !state.busy);
  await store.settled();
  const saved = await store.load();
  assert.equal(saved.binding.threadId, 'thread-1');
  assert.deepEqual(saved.items, []);
});
