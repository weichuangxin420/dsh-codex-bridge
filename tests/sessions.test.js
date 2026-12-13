import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CodexBridge } from '../host/bridge.js';
import { BridgeError } from '../host/errors.js';
import { createSessionService } from '../host/sessions.js';

// Exercise the shipped bridge, RPC events, tool approval and disk store without SSH.
async function fixture(t) {
  const workspace = await realpath(await mkdtemp(path.join(tmpdir(), 'orac-')));
  const panel = {
    connectionId: 'active-panel',
    binding: { alias: 'dev', workspace, model: 'model-a', effort: 'high', threadId: 'panel', sandbox: 'danger-full-access' },
    settings: { autoApprove: true, connections: [] },
  };
  const calls = [];
  const opened = [];
  const ready = Promise.withResolvers();
  const server = { removed: false, executions: 0 };
  let threads = 0;
  let turns = 0;
  const connect = async (alias, root, signal, hooks) => {
    opened.push({ alias, root, signal });
    return {
      notify() {}, close() {}, async waitForExit() {},
      async request(method, params) {
        calls.push({ method, params });
        if (method === 'thread/start') return { thread: { id: 'thread-' + ++threads } };
        if (method === 'thread/resume') {
          if (server.removed) throw new BridgeError('codex_error', 'no rollout found for thread id ' + params.threadId);
          return { thread: { id: params.threadId } };
        }
        if (method === 'turn/interrupt') {
          hooks.notification('turn/completed', { threadId: params.threadId, turn: { id: params.turnId, status: 'interrupted' } });
        }
        if (method !== 'turn/start') return {};
        const { threadId, input } = params;
        const turn = { id: 'turn-' + ++turns };
        const base = { threadId, turnId: turn.id };
        const text = input[0].text;
        hooks.notification('turn/started', { threadId, turn });
        if (text === 'wait') {
          ready.resolve();
          return { turn };
        }
        if (text === 'command') {
          const result = await hooks.request('item/tool/call', {
            ...base, callId: turn.id, tool: 'local_run_command', arguments: { command: 'echo hello' },
          });
          server.result = JSON.parse(result.contentItems[0].text);
        }
        if (text === 'desktop') {
          await hooks.approve({
            name: 'native_file_change', path: 'notes.txt', change: { action: 'write', after: 'fixture' },
            execute: async () => { server.executions++; return {}; },
          }, signal);
        }
        if (text === 'ask') {
          server.answer = await hooks.request('item/tool/requestUserInput', {
            ...base, itemId: turn.id, questions: [{ id: 'q', question: 'Which folder?' }],
          });
        }
        if (text === 'reason') {
          const rid = 'r-' + turn.id;
          hooks.notification('item/reasoning/summaryTextDelta', { ...base, itemId: rid, summaryIndex: 0, delta: 'Step 1. ' });
          hooks.notification('item/reasoning/summaryTextDelta', { ...base, itemId: rid, summaryIndex: 0, delta: 'Step 2.' });
        }
        const itemId = 'a-' + turn.id;
        hooks.notification('item/agentMessage/delta', { ...base, itemId, delta: text });
        hooks.notification('item/completed', { ...base, item: { type: 'agentMessage', id: itemId, text } });
        hooks.notification('turn/completed', { threadId, turn: { ...turn, status: 'completed' } });
        return { turn };
      },
    };
  };

  const services = [];
  const create = () => {
    const service = createSessionService({
      directory: path.join(workspace, 'state'), snapshot: () => panel,
      createBridge: options => new CodexBridge({
        ...options, connect,
        connectNative: async (...args) => ({
          rpc: await connect(...args),
          register: async id => { server.environment = id; },
          close: async () => {},
        }),
        prepare: async () => ({
          approval: true, command: 'echo hello', workdir: workspace,
          execute: async () => { server.executions++; return { exitCode: 0 }; },
        }),
      }),
    });
    services.push(service);
    return service;
  };
  const service = create();
  t.after(async () => {
    await Promise.all(services.map(instance => instance.dispose()));
    await rm(workspace, { recursive: true, force: true });
  });
  const profileId = service.profiles()[0].id;
  const bind = sessionId => service.bind({ sessionId, workspace, profileId });
  const run = (sessionId, text, hooks = {}, signal = new AbortController().signal, source = service) =>
    source.run({ sessionId, workspace, text, signal }, { emit() {}, ...hooks });
  return { workspace, panel, server, calls, opened, ready, create, service, bind, run };
}

test('ORAC binds a known connection locally and isolates the working directory, model and threads', async t => {
  const f = await fixture(t);
  const { service, workspace, bind, run } = f;
  f.panel.connectionId = null;
  assert.deepEqual(service.profiles(), []);
  f.panel.connectionId = 'active-panel';
  await assert.rejects(service.bind({ sessionId: 'x', profileId: 'other', workspace }), { code: 'profile_missing' });
  await assert.rejects(run('unknown', 'hi'), { code: 'session_unbound' });
  await Promise.all([bind('one'), bind('two')]);
  await assert.rejects(bind('one'), { code: 'session_bound' });
  await assert.rejects(service.run({
    sessionId: 'one', workspace: path.dirname(workspace), text: 'hi', signal: t.signal,
  }, {}), { code: 'workspace_changed' });
  assert.equal(f.opened.length, 0);
  f.panel.binding = { alias: 'different', workspace };
  const events = [];
  await run('one', 'first', { emit: e => events.push(e) });
  await run('two', 'other');
  await run('one', 'again');
  assert.deepEqual(events.map(e => [e.text, e.complete]), [['first', false], ['first', true]]);
  assert.equal(f.opened.length, 2);
  assert.ok(f.opened.every(entry => entry.alias === 'dev' && entry.root === workspace));
  const starts = f.calls.filter(c => c.method === 'turn/start').map(c => c.params);
  assert.deepEqual(starts.map(s => s.threadId), ['thread-1', 'thread-2', 'thread-1']);
  assert.ok(starts.every(s => s.model === 'model-a' && s.effort === 'high' && s.sandboxPolicy.type === 'readOnly'));
});

test('a cold session resumes its exact thread and a deleted remote thread cannot silently reset it', async t => {
  const f = await fixture(t);
  await f.bind('persist');
  await f.run('persist', 'first');
  await f.service.dispose();
  const next = f.create();
  await f.run('persist', 'second', {}, t.signal, next);
  assert.equal(f.calls.find(c => c.method === 'thread/resume').params.threadId, 'thread-1');
  await next.dispose();
  f.server.removed = true;
  await assert.rejects(f.run('persist', 'third', {}, t.signal, f.create()), /no rollout/);
  assert.equal(f.calls.filter(c => c.method === 'thread/start').length, 1);
  assert.equal(f.calls.filter(c => c.method === 'turn/start').length, 2);
});

test('only an explicit one-time grant can run a command even when the panel auto-approves', async t => {
  const f = await fixture(t);
  await f.bind('s');
  const requests = [];
  await f.run('s', 'command', {
    approve: item => { requests.push(item.command); return false; },
  });
  assert.equal(f.server.result.code, 'denied');
  await f.run('s', 'command', { approve: () => { throw Error('lost answerer'); } });
  assert.equal(f.server.executions, 0);
  await f.run('s', 'command', {
    approve: item => { requests.push(item.command); return true; },
  });
  assert.deepEqual(requests, ['echo hello', 'echo hello']);
  assert.equal(f.server.executions, 1);
  await f.run('s', 'ask', { ask: () => ({ q: ['lib'] }) });
  assert.deepEqual(f.server.answer, { answers: { q: { answers: ['lib'] } } });
});

test('a stopped turn interrupts once, rejects overlap and leaves other sessions alone', async t => {
  const f = await fixture(t);
  await f.bind('active');
  await f.bind('other');
  const controller = new AbortController();
  const task = f.run('active', 'wait', {}, controller.signal);
  await f.ready.promise;
  await assert.rejects(f.run('active', 'duplicate'), { code: 'turn_busy' });
  await f.run('other', 'hi');
  controller.abort();
  await assert.rejects(task, { name: 'AbortError' });
  const interrupts = f.calls.filter(c => c.method === 'turn/interrupt');
  assert.equal(interrupts.length, 1);
  assert.equal(interrupts[0].params.threadId, 'thread-1');
  assert.ok(f.opened[0].signal.aborted);
  assert.equal(f.opened[1].signal.aborted, false);
});

test('native execution registers the selected workspace and requests approval for a file change', async t => {
  const f = await fixture(t);
  f.panel.binding.native = true;
  const [profile] = f.service.profiles();
  await f.service.bind({ sessionId: 'native', profileId: profile.id, workspace: f.workspace });
  const decisions = [];
  await f.run('native', 'desktop', {
    approve(item) {
      decisions.push([item.name, item.path, item.change.after]);
      return true;
    },
  });
  const start = f.calls.find(c => c.method === 'thread/start').params;
  assert.equal(start.sandbox, 'workspace-write');
  assert.ok(f.server.environment);
  assert.deepEqual(start.environments, [{ environmentId: f.server.environment, cwd: f.workspace }]);
  assert.deepEqual(decisions, [['native_file_change', 'notes.txt', 'fixture']]);
  assert.equal(f.server.executions, 1);
});

test('sessions service exposes bound session info, discovered model catalog, mid-session overrides and reasoning deltas', async t => {
  const f = await fixture(t);
  f.panel.models = [{ id: 'gpt-5.4', displayName: 'GPT-5.4', defaultEffort: 'high', efforts: [{ id: 'low', label: 'Low' }, { id: 'high', label: 'High' }] }];
  await f.bind('meta');
  const cold = await f.service.info('meta');
  assert.equal(cold.alias, 'dev');
  assert.equal(cold.connected, false);
  assert.equal(await f.service.info('missing'), null);
  assert.deepEqual(f.service.models().map(m => m.id), ['gpt-5.4']);

  const events = [];
  await f.service.run(
    { sessionId: 'meta', workspace: f.workspace, text: 'reason', model: 'gpt-5.4', effort: 'low', signal: t.signal },
    { emit: e => events.push(e) },
  );
  const reasoning = events.filter(e => e.type === 'reasoning').map(e => e.text).join('');
  assert.equal(reasoning, 'Step 1. Step 2.');
  const start = f.calls.find(c => c.method === 'turn/start').params;
  assert.equal(start.model, 'gpt-5.4');
  assert.equal(start.effort, 'low');
});

test('sessions service persists Codex models per host alias, hydrates cold on restart, and fires onCatalogChange', async t => {
  const f = await fixture(t);
  let notifyPanel = null;
  const serviceA = createSessionService({
    directory: path.join(f.workspace, 'catalog-state'),
    snapshot: () => f.panel,
    subscribe: fn => { notifyPanel = fn; return () => { notifyPanel = null; }; },
    createBridge: options => new CodexBridge({ ...options }),
  });
  let changes = 0;
  const off = serviceA.onCatalogChange(() => { changes += 1; });

  // Panel connects to host 'dev' and learns its model catalog.
  f.panel.models = [
    { id: 'gpt-5.4', displayName: 'GPT-5.4', defaultEffort: 'high', efforts: [{ id: 'low', label: 'Low' }, { id: 'high', label: 'High' }] },
    { id: 'hidden-internal', displayName: 'Hidden', hidden: true },
  ];
  notifyPanel();
  assert.equal(changes, 1);
  assert.deepEqual(serviceA.models('dev').map(m => m.id), ['gpt-5.4']);
  assert.deepEqual(serviceA.models('other-host').map(m => m.id), []);

  // Wait for atomic models.json write, then dispose & create cold restart instance.
  await new Promise(resolve => setTimeout(resolve, 40));
  off();
  await serviceA.dispose();

  // Cold restart with empty in-memory panel models still sees persisted 'dev' models!
  const emptyPanel = { ...f.panel, models: [] };
  const serviceB = createSessionService({
    directory: path.join(f.workspace, 'catalog-state'),
    snapshot: () => emptyPanel,
    createBridge: options => new CodexBridge({ ...options }),
  });
  t.after(() => serviceB.dispose());
  assert.deepEqual(serviceB.models().map(m => m.id), ['gpt-5.4']);
  assert.deepEqual(serviceB.models('dev').map(m => m.id), ['gpt-5.4']);
  assert.deepEqual(serviceB.models('other-host').map(m => m.id), []);

  const [profile] = serviceB.profiles();
  await serviceB.bind({ sessionId: 'cold-codex', workspace: f.workspace, profileId: profile.id });
  const coldInfo = await serviceB.info('cold-codex');
  assert.deepEqual(coldInfo.availableModels, ['gpt-5.4']);
});

test('sessions service persists Codex rate limits per host alias, exposes them in info(), and fires onMetaChange', async t => {
  const f = await fixture(t);
  let notifyPanel = null;
  const serviceA = createSessionService({
    directory: path.join(f.workspace, 'quota-state'),
    snapshot: () => f.panel,
    subscribe: fn => { notifyPanel = fn; return () => { notifyPanel = null; }; },
    createBridge: options => new CodexBridge({ ...options }),
  });
  const metaEvents = [];
  const off = serviceA.onMetaChange(detail => metaEvents.push(detail));

  f.panel.rateLimits = {
    limitId: 'codex',
    planType: 'pro',
    primary: { usedPercent: 18, windowDurationMins: 300, resetsAt: 1797150000 },
    secondary: { usedPercent: 36, windowDurationMins: 10080, resetsAt: 1797600000 },
    credits: null,
  };
  notifyPanel();
  assert.equal(metaEvents.length, 1);
  assert.equal(metaEvents[0].alias, 'dev');

  await new Promise(resolve => setTimeout(resolve, 40));
  off();
  await serviceA.dispose();

  const emptyPanel = { ...f.panel, rateLimits: null };
  const serviceB = createSessionService({
    directory: path.join(f.workspace, 'quota-state'),
    snapshot: () => emptyPanel,
    createBridge: options => new CodexBridge({ ...options }),
  });
  t.after(() => serviceB.dispose());

  const [profile] = serviceB.profiles();
  await serviceB.bind({ sessionId: 'quota-sess', workspace: f.workspace, profileId: profile.id });
  const coldInfo = await serviceB.info('quota-sess');
  assert.equal(coldInfo.rateLimits.primary.usedPercent, 18);
  assert.equal(coldInfo.rateLimits.secondary.resetsAt, 1797600000);
});
