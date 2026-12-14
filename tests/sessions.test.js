import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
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
  const server = { removed: false, executions: 0, bridges: [] };
  let threads = 0;
  let turns = 0;
  const connect = async (alias, root, signal, hooks) => {
    opened.push({ alias, root, signal });
    return {
      notify() {}, close() {}, async waitForExit() {},
      async request(method, params) {
        calls.push({ method, params });
        if (method === 'account/rateLimits/read' && server.readLimits) return server.readLimits();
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
        if (server.usage) hooks.notification('thread/tokenUsage/updated', { ...base, tokenUsage: server.usage });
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
        if (text === 'patch') {
          hooks.notification('turn/diff/updated', { ...base, diff: '--- a/f\n+++ b/f\n@@ -1 +1 @@\n-a\n+b' });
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
  const create = (overrides = {}) => {
    const service = createSessionService({
      directory: path.join(workspace, 'state'), snapshot: () => panel,
      subscribe(fn) { server.panelChange = fn; return () => {}; },
      createBridge: options => {
        const bridge = new CodexBridge({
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
        });
        server.bridges.push(bridge);
        return bridge;
      },
      ...overrides,
    });
    services.push(service);
    return service;
  };
  const service = create();
  t.after(async () => {
    // Drain all pending catalog writes before removing the shared workspace.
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

test('ORAC forwards large text attachments as separate turn inputs, including file-only turns', async t => {
  const f = await fixture(t);
  assert.equal(f.service.supportsFiles, true);
  await f.bind('files');
  const files = [{ name: 'report.md', text: 'x'.repeat(16_000) }];
  for (const text of ['review', '']) {
    await f.service.run({ sessionId: 'files', workspace: f.workspace, text, files, signal: t.signal }, { emit() {} });
    const input = f.calls.findLast(call => call.method === 'turn/start').params.input;
    assert.equal(input.length, text ? 2 : 1);
    if (text) assert.equal(input[0].text, text);
    assert.ok(input.at(-1).text.includes(files[0].name));
    assert.ok(input.at(-1).text.includes(files[0].text));
  }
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

test('ORAC can steer a running turn with one input item per message and read its live state', async t => {
  const f = await fixture(t);
  assert.equal(f.service.apiVersion, 2);
  assert.equal(f.service.state('steerable'), null);
  await f.bind('steerable');
  const controller = new AbortController();
  const task = f.run('steerable', 'wait', {}, controller.signal);
  await f.ready.promise;
  // wait until the bridge has received the turn id from turn/start
  for (let attempt = 0; ; attempt += 1) {
    try {
      await f.service.steer('steerable', ['  First note  ', 'Second note']);
      break;
    } catch (error) {
      if (error.code !== 'not_running' || attempt > 200) throw error;
      await new Promise(resolve => setTimeout(resolve, 5));
    }
  }
  const steer = f.calls.findLast(call => call.method === 'turn/steer');
  assert.equal(steer.params.threadId, 'thread-1');
  assert.equal(steer.params.expectedTurnId, 'turn-1');
  assert.deepEqual(steer.params.input.map(item => item.text), ['First note', 'Second note']);
  assert.ok(steer.params.input.every(item => item.type === 'text' && item.text_elements.length === 0));
  const liveState = f.service.state('steerable');
  assert.equal(liveState.running, true);
  assert.equal(liveState.threadId, 'thread-1');
  assert.equal(liveState.model, 'model-a');
  assert.equal(liveState.effort, 'high');
  assert.match(liveState.connectionId, /^[0-9a-f-]{36}$/u);
  await assert.rejects(f.service.steer('steerable', ['   ']), { code: 'invalid_message' });
  await assert.rejects(f.service.steer('missing', ['hi']), { code: 'not_running' });
  await assert.rejects(f.service.steer('', ['hi']), { code: 'session_unbound' });
  controller.abort();
  await assert.rejects(task, { name: 'AbortError' });
  await assert.rejects(f.service.steer('steerable', ['late']), { code: 'not_running' });
  assert.equal(f.service.state('steerable'), null);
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

  const now = Math.floor(Date.now() / 1000);
  f.panel.rateLimits = {
    limitId: 'codex',
    planType: 'pro',
    primary: { usedPercent: 18, windowDurationMins: 300, resetsAt: now + 3600 },
    secondary: { usedPercent: 36, windowDurationMins: 10080, resetsAt: now + 86400 },
    credits: null,
  };
  notifyPanel();
  assert.equal(metaEvents.length, 1);
  assert.equal(metaEvents[0].alias, 'dev');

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
  assert.equal(coldInfo.rateLimits.secondary.resetsAt, now + 86400);
});

const limits = usedPercent => ({ limitId: 'codex', primary: { usedPercent, windowDurationMins: 300 } });

test('context usage follows the last request in one session across idle disconnect and resume', async t => {
  const f = await fixture(t);
  await f.bind('first');
  await f.bind('second');
  const events = [];
  f.service.onMetaChange(event => { if (event.contextOnly) events.push(event.sessionId); });
  const context = async (id, source = f.service) => (await source.info(id, { skipModels: true })).contextUsage;
  assert.equal(await context('first'), null);
  f.server.usage = { last: { totalTokens: 46_080 }, total: { totalTokens: 590_000 }, modelContextWindow: 128_000 };
  await f.run('first', 'hello');
  const expected = { usedTokens: 46_080, contextWindow: 128_000 };
  assert.deepEqual(await context('first'), expected);
  assert.equal(await context('second'), null);
  await f.run('first', 'unchanged');
  assert.deepEqual(events, ['first']);
  f.server.usage = { last: { totalTokens: 40 }, modelContextWindow: 0 };
  await f.run('second', 'missing window');
  assert.equal(await context('second'), null);
  await f.service.dispose();
  const reopened = f.create();
  assert.deepEqual(await context('first', reopened), expected);
  f.server.usage = undefined;
  await f.run('first', 'resume', {}, t.signal, reopened);
  assert.deepEqual(await context('first', reopened), expected);
  f.server.usage = { last: { totalTokens: 512 }, modelContextWindow: 128_000 };
  await f.run('first', 'after compaction', {}, t.signal, reopened);
  assert.equal((await context('first', reopened)).usedTokens, 512);
  f.server.usage = { total: { totalTokens: 1_000_000 }, modelContextWindow: 128_000 };
  await f.run('first', 'no current usage', {}, t.signal, reopened);
  assert.equal(await context('first', reopened), null);
});

test('same-host sessions share the latest read despite panel events and late RPC responses', async t => {
  const f = await fixture(t);
  const used = async id => (await f.service.info(id)).rateLimits?.primary?.usedPercent;
  f.panel.rateLimits = limits(15);
  f.panel.rateLimitsReadAt = Date.now() - 100;
  f.server.panelChange();
  await f.bind('one');
  await f.bind('two');
  await f.bind('idle');
  f.server.readLimits = () => ({ rateLimits: limits(35) });
  await f.run('one', 'first');
  const pending = Promise.withResolvers();
  f.server.readLimits = () => pending.promise;
  const stale = f.server.bridges[0].refreshRateLimits();
  const events = [];
  f.service.onMetaChange(detail => events.push(detail));
  f.server.readLimits = () => ({ rateLimits: limits(62) });
  await f.run('two', 'second');
  pending.resolve({ rateLimits: limits(41) });
  await stale;
  f.server.panelChange();
  await f.run('one', 'ordinary tool update');
  assert.deepEqual(events.filter(event => event.alias), [{ alias: 'dev' }]);
  assert.ok(events.some(event => event.sessionId === 'two'));
  assert.equal((await f.service.info('two')).connectionStatus, 'connected');
  for (const id of ['one', 'two', 'idle']) assert.equal(await used(id), 62);
  await f.service.dispose();
  const cold = f.create();
  assert.equal((await cold.info('idle')).rateLimits.primary.usedPercent, 62);
});

test('quota reads prefer the codex bucket, never show other buckets, and respect newer clears', async t => {
  const f = await fixture(t);
  await f.bind('quota');
  await f.run('quota', 'hello');
  const bridge = f.server.bridges[0];
  const other = { ...limits(98), limitId: 'other' };
  const read = async response => {
    f.server.readLimits = () => response;
    await bridge.refreshRateLimits();
    return (await f.service.info('quota')).rateLimits;
  };
  assert.equal((await read({ rateLimits: other, rateLimitsByLimitId: { other, codex: limits(20) } })).primary.usedPercent, 20);
  assert.equal(await read({ rateLimitsByLimitId: { other } }), undefined);
  assert.equal((await read({ rateLimits: { primary: { usedPercent: 0 } } })).primary.usedPercent, 0);
  assert.equal(await read({ rateLimits: other }), undefined);
  const unknown = limits(null);
  unknown.primary.resetsAt = Math.floor(Date.now() / 1000) + 900;
  assert.equal(await read({ rateLimits: unknown }), undefined);
  const pending = Promise.withResolvers();
  f.server.readLimits = () => pending.promise;
  const older = bridge.refreshRateLimits();
  await read({ rateLimits: limits(75) });
  pending.resolve({ rateLimits: limits(12) });
  await older;
  assert.equal(bridge.snapshot().rateLimits.primary.usedPercent, 75);
});

test('expiry removes just the elapsed window, refreshes once on an existing connection and stops offline', async t => {
  const f = await fixture(t);
  const now = Math.floor(Date.now() / 1000);
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: now * 1000 });
  let refreshes = 0;
  f.panel.rateLimits = {
    primary: { usedPercent: 100, resetsAt: now + 1 },
    secondary: { usedPercent: 42, resetsAt: now + 3 },
  };
  const service = f.create({
    directory: path.join(f.workspace, 'reset'),
    refreshPanelLimits: async () => { refreshes++; throw new Error('offline'); },
    createBridge: () => assert.fail('passive refresh must not connect'),
  });
  await service.bind({ sessionId: 'q', workspace: f.workspace, profileId: service.profiles()[0].id });
  t.mock.timers.tick(1000);
  const partial = (await service.info('q')).rateLimits;
  assert.equal(partial.primary, null);
  assert.equal(partial.secondary.usedPercent, 42);
  assert.equal(refreshes, 1);
  f.panel.connectionId = null;
  t.mock.timers.tick(2000);
  assert.equal((await service.info('q')).rateLimits, undefined);
  assert.equal(refreshes, 1);
});

test('manual quota refresh is scoped to a bound host and opens no offline connections', async t => {
  const f = await fixture(t);
  await f.bind('quota-manual');
  f.panel.connectionId = null;
  assert.equal(await f.service.refreshQuota('quota-manual'), false);
  assert.equal(f.opened.length, 0);
  await assert.rejects(f.service.refreshQuota('other'));
  const events = [];
  await f.run('quota-manual', 'patch', { emit: e => events.push(e) });
  assert.equal(events.filter(e => e.type === 'turn-diff').length, 1);
  f.server.readLimits = () => ({ rateLimits: limits(21) });
  assert.equal(await f.service.refreshQuota('quota-manual'), true);
  const info = await f.service.info('quota-manual');
  assert.equal(info.rateLimits.primary.usedPercent, 21);
  assert.ok(info.rateLimitsReadAt > 0);
  assert.equal(f.service.diagnostics().online, 1);
  f.panel.connectionId = 'active-panel';
  assert.equal(f.service.profiles()[0].rateLimits.primary.usedPercent, 21);
  assert.equal(f.opened.length, 1);
});

test('ORAC sessions forward liveOutput updates, keep state.json free of duplicate items, and prune orphans', async t => {
  const f = await fixture(t);
  await f.bind('keep-me');
  await f.bind('drop-me');
  // Create a custom service whose command streams liveOutput before finishing.
  const events = [];
  const stateDir = path.join(f.workspace, 'orac-prune-state');
  const service = f.create({
    directory: stateDir,
    createBridge: options => new CodexBridge({
      ...options,
      connect: async (_alias, _root, _signal, hooks) => ({
        notify() {}, close() {}, async waitForExit() {},
        async request(method, params) {
          if (method === 'thread/start') return { thread: { id: 'thread-live' } };
          if (method !== 'turn/start') return {};
          const turn = { id: 'turn-live' };
          const base = { threadId: params.threadId, turnId: turn.id };
          hooks.notification('turn/started', { threadId: params.threadId, turn });
          await hooks.request('item/tool/call', {
            ...base, callId: 'c1', tool: 'local_run_command', arguments: { command: 'npm test' },
          });
          hooks.notification('item/completed', { ...base, item: { type: 'agentMessage', id: 'a1', text: 'done' } });
          hooks.notification('turn/completed', { threadId: params.threadId, turn: { ...turn, status: 'completed' } });
          return { turn };
        },
      }),
      prepare: async () => ({
        approval: true, command: 'npm test', workdir: f.workspace,
        execute: async (_signal, onOutput) => {
          onOutput?.({ text: 'chunk-1\n', truncated: false });
          onOutput?.({ text: 'chunk-1\nchunk-2\n', truncated: false });
          return { exitCode: 0, stdout: 'chunk-1\nchunk-2\n', stderr: '' };
        },
      }),
    }),
  });
  const [profile] = service.profiles();
  await service.bind({ sessionId: 'live-sess', workspace: f.workspace, profileId: profile.id });
  await service.bind({ sessionId: 'orphan-sess', workspace: f.workspace, profileId: profile.id });
  await service.run(
    { sessionId: 'live-sess', workspace: f.workspace, text: 'run', signal: t.signal },
    { emit: e => events.push(e), approve: () => true },
  );
  const liveChunks = events.filter(e => e.type === 'tool' && e.statusChanged === false && e.output);
  assert.ok(liveChunks.some(e => e.output.includes('chunk-1')));
  assert.ok(liveChunks.some(e => e.output.includes('chunk-2')));

  // Verify persisted state.json has no duplicate items array bloat.
  const entries = (await readdir(stateDir, { withFileTypes: true })).filter(d => d.isDirectory());
  assert.equal(entries.length, 2);
  for (const dir of entries) {
    const saved = JSON.parse(await readFile(path.join(stateDir, dir.name, 'state.json'), 'utf8'));
    assert.deepEqual(saved.items, []);
  }

  // Prune removes the orphaned session folder while keeping live-sess and models.json.
  const removed = await service.prune(['live-sess']);
  assert.equal(removed, 1);
  const remaining = (await readdir(stateDir, { withFileTypes: true })).filter(d => d.isDirectory());
  assert.equal(remaining.length, 1);
});
