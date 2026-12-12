import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const connection = {
  status: 'connected', connectionId: 'connection-1', items: [],
  binding: { alias: 'codex-vps', workspace: '/project', threadId: 'thread-1' },
};
const success = { ok: true, async json() { return { ok: true }; } };

function jsonResponse(body, ok = true) {
  return { ok, async json() { return body; } };
}

function createPanel(reply = () => success, options = {}) {
  const hooks = [];
  const requests = [];
  const calls = [];
  const locales = {};
  const timers = new Map();
  const storage = new Map();
  const notifications = [];
  let timerId = 0;
  const documentListeners = new Map();
  const effectCleanups = [];
  const pluginCleanups = [];
  const streams = [];
  let streamFailures = options.streamFailures ?? 0;
  let cursor = 0;
  let effects = [];
  let panel;
  if (options.settings) storage.set('dshcb:settings:v1', JSON.stringify(options.settings));

  const React = {
    useMemo: callback => callback(),
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState(initial) {
      const index = cursor++;
      hooks[index] ??= { value: typeof initial === 'function' ? initial() : initial };
      const state = hooks[index];
      return [state.value, next => { state.value = typeof next === 'function' ? next(state.value) : next; }];
    },
    useRef: initial => hooks[cursor++] ??= { current: initial },
    useEffect(callback, dependencies) {
      const index = cursor++;
      const previous = hooks[index];
      if (!previous || dependencies.some((value, key) => !Object.is(value, previous[key]))) {
        hooks[index] = dependencies;
        effects.push({ index, callback });
      }
    },
    useLayoutEffect() {},
  };
  const documentObject = {
    hidden: options.hidden === true,
    addEventListener(type, callback) {
      if (!documentListeners.has(type)) documentListeners.set(type, new Set());
      documentListeners.get(type).add(callback);
    },
    removeEventListener(type, callback) {
      documentListeners.get(type)?.delete(callback);
    },
  };
  const context = {
    effect(callback) {
      const cleanup = callback();
      if (typeof cleanup === 'function') pluginCleanups.push(cleanup);
    },
    locale: {
      register(id, dictionary) { locales[id] = dictionary; },
      bind: id => key => (options.translations ? (locales[id]?.[options.locale ?? 'en']?.[key] ?? key) : key),
    },
    slots: {
      inject(_slot, callback) { callback(); },
      register(config, render) {
        if (config.name === 'main') panel = render();
      },
    },
  };
  class FakeFileReader {
    readAsDataURL(file) {
      this.result = 'data:' + (file.type || 'image/png') + ';base64,AAAA';
      this.onload?.();
    }
    readAsText(file) {
      this.result = typeof file.textContent === 'string' ? file.textContent : '';
      this.onload?.();
    }
  }
  let NotificationClass = null;
  if (options.notification) {
    NotificationClass = class {
      constructor(title, config) {
        notifications.push({ title, body: config?.body });
      }
    };
    NotificationClass.permission = options.notification.permission ?? 'granted';
    NotificationClass.requestPermission = async () => {
      const result = options.notification.requestResult ?? NotificationClass.permission;
      NotificationClass.permission = result;
      return result;
    };
  }
  runInNewContext(script, {
    window: { __ModuleLoader__: { load: module => module.factory(() => React).apply(context) } },
    EventSource: class FakeEventSource {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSED = 2;
      readyState = FakeEventSource.CONNECTING;
      constructor() {
        if (streamFailures > 0) {
          streamFailures--;
          throw new Error('EventSource unavailable');
        }
        streams.push(this);
      }
      open() { this.readyState = FakeEventSource.OPEN; this.onopen?.(); }
      fail(terminal = true) {
        this.readyState = terminal ? FakeEventSource.CLOSED : FakeEventSource.CONNECTING;
        this.onerror?.();
      }
      close() { this.readyState = FakeEventSource.CLOSED; }
    },
    document: documentObject,
    setTimeout(callback, delay) {
      timerId += 1;
      timers.set(timerId, { callback, delay });
      return timerId;
    },
    clearTimeout(id) { timers.delete(id); },
    localStorage: {
      getItem: key => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => { storage.set(key, String(value)); },
      removeItem: key => { storage.delete(key); },
    },
    FileReader: FakeFileReader,
    Notification: NotificationClass ?? undefined,
    fetch: async (route, options) => {
      const action = route.split('/').at(-1);
      const body = options?.body ? JSON.parse(options.body) : {};
      requests.push(action);
      calls.push({ action, body });
      return reply(action, body);
    },
  });
  const render = () => {
    cursor = 0;
    effects = [];
    const result = panel.type(panel.props);
    for (const entry of effects) {
      const cleanup = effectCleanups[entry.index];
      if (typeof cleanup === 'function') cleanup();
      const next = entry.callback();
      effectCleanups[entry.index] = typeof next === 'function' ? next : null;
    }
    return result;
  };
  render();
  const dispatchDocument = (type, event) => {
    for (const callback of [...(documentListeners.get(type) ?? [])]) callback(event);
  };
  return {
    requests, calls, locales, render, storage, notifications, streams,
    unmount() {
      for (const cleanup of effectCleanups) cleanup?.();
      effectCleanups.length = 0;
      hooks.length = 0;
    },
    mountChild(child) {
      this.unmount();
      panel = child;
      return render();
    },
    dispose() { for (const cleanup of pluginCleanups) cleanup(); },
    delays: () => [...timers.values()].map(timer => timer.delay),
    flushTimers: () => {
      const pending = [...timers.values()];
      timers.clear();
      pending.forEach(timer => timer.callback());
    },
    escape: () => dispatchDocument('keydown', { key: 'Escape', preventDefault() {} }),
    mouseDown: target => dispatchDocument('mousedown', { target }),
    update: state => streams.at(-1).onmessage({ data: JSON.stringify(state) }),
  };
}

function queueFollowUp(panel, text) {
  typeIntoComposer(panel.render(), text);
  submitMessage(panel.render());
}

test('an unmounted chat drains each follow-up once and targets its original conversation', async () => {
  const panel = createPanel();
  const running = { ...connection, busy: true, turnId: 'turn-1' };
  panel.update(running);
  queueFollowUp(panel, 'First');
  queueFollowUp(panel, 'Second');
  panel.unmount();
  panel.update(connection);
  panel.update(connection);
  await setImmediate();
  const sends = () => panel.calls.filter(call => call.action === 'send').map(call => call.body);
  const expected = { connectionId: connection.connectionId, threadId: connection.binding.threadId };
  assert.deepEqual(sends(), [{ text: 'First', expected }]);
  panel.update({ ...running, turnId: 'turn-2' });
  panel.update(connection);
  await setImmediate();
  panel.render();
  panel.update(connection);
  await settle(panel);
  assert.deepEqual(sends(), [{ text: 'First', expected }, { text: 'Second', expected }]);
  assert.equal(byClass(panel.render(), 'dshcb-queue'), undefined);
});

test('a paused follow-up can be edited and reprioritized without overwriting a draft', async () => {
  const panel = createPanel();
  panel.update({ ...connection, busy: true });
  queueFollowUp(panel, 'One');
  queueFollowUp(panel, 'Two');
  typeIntoComposer(panel.render(), 'Unsent draft');
  byText(panel.render(), 'pauseQueue').props.onClick();
  byAria(panel.render(), 'prioritize').props.onClick();
  byAria(panel.render(), 'editQueued').props.onClick();
  byAria(panel.render(), 'editQueued').props.onChange({ target: { value: 'Two edited' } });
  byAria(panel.render(), 'save').props.onClick();
  panel.update(connection);
  const view = await settle(panel);
  assert.equal(panel.requests.includes('send'), false);
  byText(view, 'resumeQueue').props.onClick();
  await settle(panel);
  assert.equal(panel.calls.find(call => call.action === 'send').body.text, 'Two edited');
  assert.equal(composerTextarea(panel.render()).props.value, 'Unsent draft');
  assert.ok(containsText(byClass(panel.render(), 'dshcb-queue'), 'One'));
});

test('stopping a turn pauses subsequent work until the user resumes the queue', async () => {
  const panel = createPanel();
  panel.update({ ...connection, busy: true });
  queueFollowUp(panel, 'Wait for confirmation');
  byAria(panel.render(), 'stop').props.onClick();
  panel.update(connection);
  const view = await settle(panel);
  assert.ok(panel.requests.includes('stop'));
  assert.equal(panel.requests.includes('send'), false);
  assert.ok(byText(view, 'resumeQueue'));
});

test('a queued text message can steer the active turn without being sent twice', async () => {
  const panel = createPanel();
  panel.update({ ...connection, busy: true, turnId: 'turn-1', capabilities: { steer: true } });
  queueFollowUp(panel, 'Focus on tests');
  byAria(panel.render(), 'steerNow').props.onClick();
  await settle(panel);
  panel.update(connection);
  await settle(panel);
  assert.deepEqual(panel.calls.filter(call => ['send', 'steer'].includes(call.action)), [{
    action: 'steer', body: { text: 'Focus on tests', expected: {
      connectionId: connection.connectionId, threadId: connection.binding.threadId, turnId: 'turn-1',
    } },
  }]);
});

test('a thread switch keeps pending follow-ups in the original conversation until explicitly resumed', async () => {
  const panel = createPanel();
  panel.update({ ...connection, busy: true });
  queueFollowUp(panel, 'Private to this thread');
  panel.update({ ...connection, binding: { ...connection.binding, threadId: 'thread-2' },
    recentThreads: [{ id: connection.binding.threadId, title: 'Original thread' }] });
  const view = await settle(panel);
  assert.equal(panel.requests.includes('send'), false);
  assert.equal(byClass(view, 'dshcb-queue'), undefined);
  assert.ok(containsText(byClass(view, 'dshcb-paused-count'), '1'));
  assert.equal(containsText(view, 'Private to this thread'), false);
  for (const other of [{ alias: 'other' }, { workspace: '/different' }, { native: true }]) {
    panel.update({ ...connection, binding: { ...connection.binding, ...other } });
    assert.equal(byClass(panel.render(), 'dshcb-queue'), undefined);
  }
  panel.unmount();
  panel.update(connection);
  const original = await settle(panel);
  assert.equal(panel.requests.includes('send'), false);
  assert.ok(containsText(byClass(original, 'dshcb-queue'), 'Private to this thread'));
  byText(original, 'resumeQueue').props.onClick();
  await settle(panel);
  assert.equal(panel.calls.find(call => call.action === 'send').body.expected.threadId, connection.binding.threadId);
});

test('a failed background turn notifies once without quoting the preceding response', () => {
  const panel = createPanel(undefined, { settings: { notifications: true }, notification: { permission: 'granted' } });
  panel.update({ ...connection, busy: true });
  queueFollowUp(panel, 'Wait for success');
  panel.unmount();
  const failed = { ...connection, error: { code: 'turn_failed' },
    items: [{ id: 'previous', kind: 'assistant', text: 'Earlier result' }, { id: 'u', kind: 'user', text: 'Next' }] };
  panel.update(failed);
  panel.update(failed);
  assert.deepEqual(panel.notifications, [{ title: 'notificationFailed', body: 'attentionBody' }]);
  assert.equal(panel.requests.includes('send'), false);
});

test('uncertain delivery pauses the queue without replaying the message on the next idle event', async () => {
  const panel = createPanel(action => {
    if (action === 'send') throw new Error('response lost');
    return success;
  });
  panel.update({ ...connection, busy: true });
  queueFollowUp(panel, 'Sent once');
  panel.update(connection);
  await settle(panel);
  panel.flushTimers();
  panel.update(connection);
  const view = await settle(panel);
  assert.equal(panel.requests.filter(action => action === 'send').length, 1);
  assert.ok(byText(view, 'resumeQueue'));
  assert.ok(containsText(byClass(view, 'dshcb-queue'), 'Sent once'));
});

test('background approvals, input requests and completion each notify once after navigation', () => {
  const panel = createPanel(undefined, { settings: { notifications: true }, notification: { permission: 'granted' } });
  const running = { ...connection, busy: true };
  panel.update(running);
  panel.render();
  panel.unmount();
  for (const state of [
    { ...running, items: [{ id: 'approve', kind: 'tool', status: 'approval', command: 'npm test' }] },
    { ...running, inputRequest: { id: 'question' } },
    { ...connection, items: [{ id: 'reply', kind: 'assistant', text: 'Done' }] },
  ]) {
    panel.update(state);
    panel.update(state);
  }
  assert.deepEqual(panel.notifications.map(n => n.title), ['waiting', 'inputRequestTitle', 'notificationTitle']);
  assert.equal(panel.notifications.at(-1).body, 'Done');
});

test('completed tools collapse together and leave the pending approval expanded', () => {
  const panel = createPanel();
  const tool = { kind: 'tool', name: 'native_command', status: 'completed', command: 'npm test' };
  panel.update({ ...connection, busy: true, items: [
    ...[1, 2, 3].map(i => ({ ...tool, id: 'action-' + i })),
    { ...tool, id: 'approve', status: 'approval' },
  ] });
  const view = panel.render();
  const group = byClass(view, 'dshcb-action-stack');
  assert.equal(findAll(group, node => node.props?.className === 'dshcb-feed-item').length, 3);
  const row = find(view, node => node.props?.item?.id === 'approve');
  assert.equal(byClass(row.type(row.props), 'dshcb-tool-details').props.open, true);
  assert.ok(byText(view, 'progressReview'));
});

test('the latest Codex patch shows per-file totals separately from working tree changes', () => {
  const panel = createPanel();
  const patch = 'diff --git a/a.js b/a.js\n--- a/a.js\n+++ b/a.js\n@@ -1 +1 @@\n-old\n+new\n'
    + 'diff --git a/b.js b/b.js\n--- /dev/null\n+++ b/b.js\n@@ -0,0 +1 @@\n+created\n';
  panel.update({ ...connection, items: [{ id: 'reply', kind: 'assistant', text: 'Done' }],
    diff: { turnId: 'turn-1', patch } });
  const card = () => byClass(panel.render(), 'dshcb-turn-patch');
  assert.ok(containsText(card(), '+2'));
  assert.ok(containsText(card(), '−1'));
  byClass(card(), 'dshcb-patch-row').props.onClick();
  assert.ok(containsText(card(), 'a.js'));
  find(card(), node => node.props?.title === 'b.js').props.onClick();
  assert.ok(containsText(card(), 'created'));
  assert.equal(containsText(card(), 'old'), false);
  assert.equal(panel.requests.includes('changes'), false);
});

test('shortcut search filters by key or action without executing a command', () => {
  const panel = createPanel();
  panel.update(connection);
  byAria(panel.render(), 'quickOpen').props.onClick();
  byText(panel.render(), 'keyboardShortcuts').props.onClick();
  const search = value => {
    const input = find(panel.render(), node => node.type === 'input' && node.props.placeholder === 'shortcutSearch');
    input.props.onChange({ target: { value } });
    input.props.onKeyDown({ key: 'Enter', preventDefault() {} });
    return byClass(panel.render(), 'dshcb-keys');
  };
  const shortcuts = search('ctrl+alt+a');
  assert.ok(containsText(shortcuts, 'progressReview'));
  assert.equal(containsText(shortcuts, 'pinToggle'), false);
  assert.ok(containsText(search('pinToggle'), 'Ctrl+Alt+P'));
  assert.equal(search('unmatched'), undefined);
  assert.equal(panel.requests.includes('approve'), false);
  assert.equal(panel.requests.includes('send'), false);
});

test('approval shortcuts only decide the explicitly focused request and ignore composition or repetition', () => {
  for (const key of ['Enter', 'Escape']) {
    const panel = createPanel();
    panel.update({ ...connection, busy: true, items: [
      { id: 'pending', kind: 'tool', status: 'approval', name: 'native_command', command: 'npm test' },
    ] });
    const view = panel.render();
    const row = find(view, node => node.props?.item?.id === 'pending');
    const group = byClass(row.type(row.props), 'dshcb-decision');
    const press = patch => group.props.onKeyDown({
      key, currentTarget: group, target: group, preventDefault() {}, stopPropagation() {}, ...patch,
    });
    press({ nativeEvent: { isComposing: true } });
    press({ repeat: true });
    press({ ctrlKey: true });
    press({ target: byClass(group, 'dshcb-reject') });
    pressComposerKey(view, { key });
    assert.equal(panel.requests.includes('approve'), false);
    press({});
    assert.deepEqual(panel.calls.at(-1), { action: 'approve', body: { id: 'pending', allow: key === 'Enter' } });
  }
});

test('a changed SSH connection or failed turn requires explicit queue resumption', async () => {
  for (const idle of [{ ...connection, connectionId: 'replacement' }, { ...connection, error: { code: 'turn_failed' } }]) {
    const panel = createPanel();
    panel.update({ ...connection, busy: true });
    queueFollowUp(panel, 'First');
    panel.update(idle);
    panel.update(idle);
    const view = await settle(panel);
    assert.equal(panel.requests.includes('send'), false);
    byText(view, 'resumeQueue').props.onClick();
    await settle(panel);
    assert.equal(panel.calls.find(call => call.action === 'send').body.expected.connectionId, idle.connectionId);
  }
});

test('steering with a lost response and disconnected event stream never resends automatically', async () => {
  const panel = createPanel(action => {
    if (action === 'steer') throw new Error('response lost');
    return success;
  });
  panel.update({ ...connection, busy: true, turnId: 'turn-1' });
  byAria(panel.render(), 'followUpMode').props.onClick();
  queueFollowUp(panel, 'Add this only once');
  panel.streams[0].fail(false);
  await settle(panel);
  panel.update(connection);
  const view = await settle(panel);
  assert.deepEqual(panel.calls.find(call => call.action === 'steer').body.expected, {
    connectionId: connection.connectionId, threadId: connection.binding.threadId, turnId: 'turn-1',
  });
  assert.equal(panel.requests.includes('send'), false);
  assert.ok(byText(view, 'resumeQueue'));
  assert.ok(containsText(byClass(view, 'dshcb-queue'), 'Add this only once'));
});

function find(tree, predicate) {
  if (Array.isArray(tree)) return tree.map(item => find(item, predicate)).find(Boolean);
  if (!tree || typeof tree !== 'object') return undefined;
  return predicate(tree) ? tree : find(tree.children, predicate);
}

function findAll(tree, predicate, found = []) {
  if (Array.isArray(tree)) {
    for (const item of tree) findAll(item, predicate, found);
    return found;
  }
  if (!tree || typeof tree !== 'object') return found;
  if (predicate(tree)) found.push(tree);
  findAll(tree.children, predicate, found);
  return found;
}

function containsText(tree, text) {
  if (typeof tree === 'string') return tree.includes(text);
  if (Array.isArray(tree)) return tree.some(item => containsText(item, text));
  if (!tree || typeof tree !== 'object') return false;
  return containsText(tree.children, text);
}

function byClass(tree, className) {
  return find(tree, element => typeof element.props?.className === 'string'
    && element.props.className.split(/\s+/).includes(className));
}

function byAria(tree, label) {
  return find(tree, element => element.props?.['aria-label'] === label);
}

function byText(tree, text) {
  return find(tree, element => element.type === 'button'
    && Array.isArray(element.children) && element.children.includes(text));
}

async function settle(panel, times = 1) {
  let view = panel.render();
  for (let index = 0; index < times; index += 1) {
    await setImmediate();
    view = panel.render();
  }
  return view;
}

function composerTextarea(view) {
  return find(view, element => element.type === 'textarea');
}

function typeIntoComposer(view, value, selectionStart = value.length) {
  composerTextarea(view).props.onChange({ target: { value, selectionStart } });
}

function pressComposerKey(view, options) {
  composerTextarea(view).props.onKeyDown({
    nativeEvent: {}, shiftKey: false, preventDefault() {}, ...options,
  });
}

function submitMessage(view) {
  pressComposerKey(view, { key: 'Enter' });
}

function imageFile(name, size = 2048, type = 'image/png') {
  return { name, type, size };
}

function textFile(name, content, type = 'text/plain') {
  return { name, type, size: content.length, text: async () => content };
}

function binaryFile(name, bytes = '\u0000\u0001\u0002', type = 'application/octet-stream') {
  return { name, type, size: bytes.length, text: async () => bytes };
}

test('sidebar pinning, filtering and resuming a recent chat respect a running turn', () => {
  const panel = createPanel();
  const recent = { ...connection, recentThreads: [
    { id: 'thread-1', title: 'Build preview' }, { id: 'thread-2', title: 'Fix the sidebar' },
  ] };
  panel.update(recent);
  let view = panel.render();
  byAria(view, 'pinChat').props.onClick();
  panel.unmount();
  view = panel.render();
  assert.ok(containsText(byClass(view, 'dshcb-nav'), 'pinnedChats'));
  assert.ok(byAria(view, 'unpinChat'));
  panel.update({ ...recent, busy: true });
  view = panel.render();
  assert.equal(find(view, element => element.props?.title === 'Fix the sidebar').props.disabled, true);
  panel.update(recent);
  byAria(panel.render(), 'quickOpen').props.onClick();
  view = panel.render();
  const input = find(byClass(view, 'dshcb-quick'), node => node.type === 'input');
  input.props.onChange({ target: { value: 'sidebar' } });
  view = panel.render();
  assert.equal(containsText(byClass(view, 'dshcb-quick'), 'Build preview'), false);
  byText(byClass(view, 'dshcb-quick'), 'Fix the sidebar').props.onClick();
  assert.deepEqual(panel.calls.at(-1), { action: 'resume', body: { threadId: 'thread-2' } });
});

test('prompt recall respects composition, draft contents and the current thread', () => {
  const panel = createPanel();
  panel.update({ ...connection, items: [
    { id: 'old', kind: 'user', text: 'old prompt' },
    { id: 'latest', kind: 'user', text: 'last prompt' },
    { id: 'reply', kind: 'assistant', text: 'response' },
  ] });
  let view = panel.render();
  pressComposerKey(view, { key: 'ArrowUp', nativeEvent: { isComposing: true } });
  assert.equal(composerTextarea(panel.render()).props.value, '');
  pressComposerKey(view, { key: 'ArrowUp' });
  view = panel.render();
  assert.equal(composerTextarea(view).props.value, 'last prompt');
  typeIntoComposer(view, 'my draft');
  pressComposerKey(panel.render(), { key: 'ArrowUp' });
  assert.equal(composerTextarea(panel.render()).props.value, 'my draft');
  assert.equal(panel.requests.includes('send'), false);
});

test('plan mode requires support and the selected mode accompanies the next send', () => {
  const panel = createPanel();
  panel.update(connection);
  assert.equal(byAria(panel.render(), 'planMode'), undefined);
  panel.update({ ...connection, capabilities: { planMode: true, slash: ['plan'] } });
  byAria(panel.render(), 'planMode').props.onClick();
  typeIntoComposer(panel.render(), 'Design migration');
  submitMessage(panel.render());
  assert.deepEqual(panel.calls.at(-1), { action: 'send', body: { text: 'Design migration', mode: 'plan' } });
});

function patchSnapshot(patch = '@@ -3 +8 @@\n-old\n+new\n') {
  return { ...connection, items: [{ id: 'reply', kind: 'assistant', text: 'Done' }],
    diff: { turnId: 'turn-1', patch: 'diff --git a/a.js b/a.js\n--- a/a.js\n+++ b/a.js\n' + patch } };
}

function editLineNote(panel, kind, value) {
  const row = find(panel.render(), e => e.props?.['data-kind'] === kind);
  byClass(row, 'dshcb-add-note').props.onClick();
  const editor = () => find(panel.render(), e => e.type === 'textarea' && e.props.placeholder === 'notePlaceholder');
  editor().props.onChange({ target: { value } });
  return options => editor().props.onKeyDown({ preventDefault() {}, stopPropagation() {}, ...options });
}

test('review notes preserve both sides and the existing draft until explicitly added together', () => {
  const panel = createPanel();
  panel.update(patchSnapshot());
  typeIntoComposer(panel.render(), 'Look at this');
  byClass(panel.render(), 'dshcb-patch-row').props.onClick();
  const key = editLineNote(panel, 'removed', 'Keep the fallback');
  key({ key: 'Enter', metaKey: true, nativeEvent: { isComposing: true } });
  assert.ok(byText(panel.render(), 'saveReviewNote'));
  key({ key: 'Enter', metaKey: true });
  editLineNote(panel, 'added', 'Check nulls');
  byText(panel.render(), 'saveReviewNote').props.onClick();
  assert.equal(composerTextarea(panel.render()).props.value, 'Look at this');
  assert.ok(!JSON.stringify([...panel.storage]).includes('Check nulls'));
  byAria(panel.render(), 'reviewNotes').props.onClick();
  const modal = byClass(panel.render(), 'dshcb-notes-overlay');
  assert.ok(containsText(modal, 'Keep the fallback'));
  assert.ok(containsText(modal, 'Check nulls'));
  byText(modal, 'notesToDraft').props.onClick();
  const prompt = composerTextarea(panel.render()).props.value;
  assert.match(prompt, /^Look at this\n\nnotesPrompt\n\n1\. a\.js:3 · recentPatch · lineBefore\n> old\nKeep the fallback/);
  assert.match(prompt, /2\. a\.js:8 · recentPatch · lineAfter\n> new\nCheck nulls$/);
  assert.equal(byAria(panel.render(), 'reviewNotes'), undefined);
  assert.equal(panel.requests.includes('send'), false);
});

test('unfinished reviews survive remount, remain private to the thread and keep earlier excerpts', async () => {
  const panel = createPanel();
  panel.update(patchSnapshot());
  byClass(panel.render(), 'dshcb-patch-row').props.onClick();
  editLineNote(panel, 'added', 'My local note');
  panel.unmount();
  panel.render();
  panel.update({ ...connection, binding: { ...connection.binding, threadId: 'other' } });
  assert.equal(byAria(await settle(panel), 'reviewNotes'), undefined);
  panel.update({ ...connection, binding: { ...connection.binding, workspace: '/other' } });
  assert.equal(byAria(await settle(panel), 'reviewNotes'), undefined);
  panel.update(patchSnapshot('@@ -3 +8 @@\n-old\n+revised\n'));
  byAria(await settle(panel), 'reviewNotes').props.onClick();
  const modal = () => byClass(panel.render(), 'dshcb-notes-overlay');
  assert.equal(composerTextarea(modal()).props.value, 'My local note');
  assert.equal(byText(modal(), 'notesToDraft').props.disabled, true);
  assert.ok(containsText(modal(), 'earlierRevision'));
  byText(modal(), 'saveReviewNote').props.onClick();
  byText(modal(), 'noteToDraft').props.onClick();
  assert.match(composerTextarea(panel.render()).props.value, /earlierRevision\n> new\nMy local note$/);
  assert.equal(panel.requests.includes('send'), false);
});

test('review editing can be cancelled and a full composer never drops a comment', () => {
  const panel = createPanel();
  panel.update(patchSnapshot());
  typeIntoComposer(panel.render(), 'x'.repeat(11998));
  byClass(panel.render(), 'dshcb-patch-row').props.onClick();
  editLineNote(panel, 'added', 'A keeper')({ key: 'Enter', ctrlKey: true });
  editLineNote(panel, 'added', 'Discard')({ key: 'Escape' });
  editLineNote(panel, 'removed', 'Temporary')({ key: 'Escape' });
  byAria(panel.render(), 'reviewNotes').props.onClick();
  const modal = byClass(panel.render(), 'dshcb-notes-overlay');
  assert.ok(containsText(modal, 'A keeper'));
  assert.ok(containsText(modal, 'noteLong'));
  assert.equal(byText(modal, 'notesToDraft').props.disabled, true);
  assert.equal(byText(modal, 'noteToDraft').props.disabled, true);
  byAria(modal, 'removeReviewNote').props.onClick();
  assert.equal(byAria(panel.render(), 'reviewNotes'), undefined);
  assert.equal(composerTextarea(panel.render()).props.value.length, 11998);
});

test('review layout pairs replacements, folds hunks, and marks only the viewed revision', () => {
  const panel = createPanel();
  panel.update(patchSnapshot('@@ -3,2 +8,3 @@\n-old\n+new\n+extra\n same\n@@ -9 +15 @@\n-last\n+next\n'));
  byClass(panel.render(), 'dshcb-patch-row').props.onClick();
  const aria = key => byAria(panel.render(), key);
  aria('markViewed').props.onClick();
  const wrapped = aria('wrapDiff').props['aria-pressed'];
  aria('wrapDiff').props.onClick();
  aria('splitDiff').props.onClick();
  assert.equal(aria('wrapDiff').props['aria-pressed'], !wrapped);
  assert.ok(aria('unmarkViewed'));
  const pair = byClass(panel.render(), 'dshcb-diff-pair');
  assert.ok(containsText(pair, '-old') && containsText(pair, '+new'));
  assert.ok(byClass(panel.render(), 'dshcb-diff-blank'));
  byClass(panel.render(), 'dshcb-hunk').props.onClick();
  const patch = byClass(panel.render(), 'dshcb-patch');
  assert.equal(containsText(patch, '+new'), false);
  assert.ok(containsText(patch, '+next'));
  panel.update(patchSnapshot());
  assert.ok(aria('markViewed'));
  assert.ok(containsText(byClass(panel.render(), 'dshcb-patch'), '+new'));
  panel.unmount();
  panel.render();
  byClass(panel.render(), 'dshcb-patch-row').props.onClick();
  assert.ok(aria('unifiedDiff'));
  assert.equal(aria('wrapDiff').props['aria-pressed'], !wrapped);
});

test('untracked previews refresh in place and keep comments when the file leaves its group', async () => {
  let text = 'first';
  const panel = createPanel((action, body) => action !== 'changes' ? success : body.op === 'status'
    ? jsonResponse({ status: { branch: 'main', untracked: text ? [{ path: 'src/new.ts' }] : [] } })
    : jsonResponse({ diff: { patch: '@@ -0,0 +1 @@\n+' + text + '\n' } }));
  const state = { ...connection, capabilities: { changes: true } };
  panel.update(state);
  byClass(await settle(panel), 'dshcb-changes-btn').props.onClick();
  byClass(await settle(panel), 'dshcb-change-row').props.onClick();
  let view = await settle(panel);
  assert.deepEqual(panel.calls.filter(c => c.action === 'changes').at(-1).body, {
    op: 'diff', path: 'src/new.ts', staged: false, untracked: true,
    expected: { connectionId: connection.connectionId, threadId: connection.binding.threadId },
  });
  assert.equal(byText(view, 'revert'), undefined);
  byAria(view, 'markViewed').props.onClick();
  editLineNote(panel, 'added', 'Check the default')({ key: 'Enter', ctrlKey: true });
  text = 'updated';
  byAria(panel.render(), 'changesRefresh').props.onClick();
  view = await settle(panel, 2);
  assert.ok(containsText(byClass(view, 'dshcb-patch'), '+updated'));
  assert.ok(byAria(view, 'markViewed'));
  assert.equal(byClass(view, 'dshcb-note-card'), undefined);
  assert.ok(byClass(view, 'dshcb-file-note-count'));
  text = '';
  panel.update({ ...state, busy: true });
  panel.render();
  panel.update(state);
  view = await settle(panel, 2);
  assert.equal(byClass(view, 'dshcb-patch'), undefined);
  byAria(view, 'reviewNotes').props.onClick();
  const modal = byClass(panel.render(), 'dshcb-notes-overlay');
  assert.ok(containsText(modal, 'earlierRevision'));
  assert.ok(containsText(modal, 'first'));
  assert.equal(panel.calls.some(c => c.action === 'send' || c.body.op === 'stage'), false);
});

test('a delayed refresh cannot reopen a previous selection or leak a diff into another thread', async () => {
  let waitStatus = false;
  let resolveStatus;
  let resolveDiff;
  const status = { unstaged: [{ path: 'a.js' }, { path: 'b.js' }] };
  const panel = createPanel((action, body) => {
    if (action !== 'changes') return success;
    if (body.op === 'status') return waitStatus ? new Promise(resolve => { resolveStatus = resolve; }) : jsonResponse({ status });
    if (body.path === 'b.js') return new Promise(resolve => { resolveDiff = resolve; });
    return jsonResponse({ diff: { patch: '@@ -1 +1 @@\n-a\n+b\n' } });
  });
  const state = { ...connection, capabilities: { changes: true } };
  panel.update(state);
  byClass(await settle(panel), 'dshcb-changes-btn').props.onClick();
  byClass(await settle(panel), 'dshcb-change-row').props.onClick();
  const view = await settle(panel);
  waitStatus = true;
  byAria(view, 'changesRefresh').props.onClick();
  find(panel.render(), n => n.props?.className === 'dshcb-change-row' && containsText(n, 'b.js')).props.onClick();
  waitStatus = false;
  resolveStatus(jsonResponse({ status }));
  await settle(panel);
  assert.deepEqual(panel.calls.filter(c => c.body.op === 'diff').map(c => c.body.path), ['a.js', 'b.js']);
  panel.update({ ...state, binding: { ...state.binding, threadId: 'next' } });
  await settle(panel);
  resolveDiff(jsonResponse({ diff: { patch: '@@ -1 +1 @@\n+previous-thread' } }));
  byClass(await settle(panel), 'dshcb-changes-btn').props.onClick();
  assert.equal(byClass(await settle(panel), 'dshcb-patch'), undefined);
});

test('long patches reveal later lines on demand with their original line numbers', () => {
  const panel = createPanel();
  panel.update(patchSnapshot('@@ -0,0 +1,510 @@\n' + '+line\n'.repeat(509) + '+last\n'));
  byClass(panel.render(), 'dshcb-patch-row').props.onClick();
  assert.equal(containsText(byClass(panel.render(), 'dshcb-patch'), '+last'), false);
  byText(byClass(panel.render(), 'dshcb-patch'), 'loadMore').props.onClick();
  const last = byAria(panel.render(), 'addReviewNote a.js:510 lineAfter');
  assert.ok(last);
  last.props.onClick();
  assert.ok(byClass(panel.render(), 'dshcb-note-card'));
});

test('the drawer offers a scoped Codex review without consuming a slash-prefixed draft', async () => {
  const panel = createPanel(action => action === 'changes' ? jsonResponse({ status: { branch: 'feature' } })
    : action === 'branches' ? jsonResponse({ branches: [{ name: 'main' }, { name: 'feature', current: true }] }) : success);
  panel.update({ ...connection, capabilities: { changes: true, slash: ['review'] } });
  typeIntoComposer(await settle(panel), '/keep this unfinished');
  byClass(panel.render(), 'dshcb-changes-btn').props.onClick();
  byText(await settle(panel), 'commandReview').props.onClick();
  assert.ok(containsText(panel.render(), 'reviewDesktop'));
  byAria(panel.render(), 'reviewTarget').props.onChange({ target: { value: 'sha' } });
  byAria(panel.render(), 'reviewSha').props.onChange({ target: { value: 'HEAD' } });
  assert.equal(byText(panel.render(), 'reviewStart').props.disabled, true);
  assert.ok(containsText(panel.render(), 'reviewInvalid'));
  panel.escape();
  assert.ok(byText(panel.render(), 'commandReview'));
  byText(panel.render(), 'commandReview').props.onClick();
  byAria(panel.render(), 'reviewTarget').props.onChange({ target: { value: 'branch' } });
  const list = find(await settle(panel), e => e.type === 'datalist' && e.props.id === 'dshcb-review-branches');
  assert.deepEqual(findAll(list, e => e.type === 'option').map(e => e.props.value), ['main']);
  assert.equal(byText(panel.render(), 'reviewStart').props.disabled, true);
  byAria(panel.render(), 'reviewRef').props.onChange({ target: { value: 'main' } });
  assert.equal(panel.requests.includes('review'), false);
  byText(panel.render(), 'reviewStart').props.onClick();
  const view = await settle(panel);
  assert.equal(byClass(view, 'dshcb-review-pane'), undefined);
  assert.equal(composerTextarea(view).props.value, '/keep this unfinished');
  assert.deepEqual(panel.calls.filter(c => c.action === 'review').map(c => c.body), [
    { branch: 'main', expected: { connectionId: connection.connectionId, threadId: connection.binding.threadId } },
  ]);
  assert.equal(panel.requests.includes('send'), false);
});

test('a failed review keeps the selected revision open and blocks submission during a running turn', async () => {
  const state = { ...connection, capabilities: { changes: true, slash: ['review'] } };
  const panel = createPanel(action => action === 'changes' ? jsonResponse({ status: { branch: 'main' } })
    : action === 'review' ? jsonResponse({ code: 'review_failed' }, false) : success);
  panel.update(state);
  byClass(await settle(panel), 'dshcb-changes-btn').props.onClick();
  byText(await settle(panel), 'commandReview').props.onClick();
  byAria(panel.render(), 'reviewTarget').props.onChange({ target: { value: 'sha' } });
  byAria(panel.render(), 'reviewSha').props.onChange({ target: { value: 'deadbee' } });
  byText(panel.render(), 'reviewStart').props.onClick();
  const view = await settle(panel);
  assert.equal(panel.calls.find(c => c.action === 'review').body.sha, 'deadbee');
  assert.equal(byAria(view, 'reviewSha').props.value, 'deadbee');
  assert.ok(byClass(byClass(view, 'dshcb-drawer'), 'dshcb-error'));
  panel.update({ ...state, busy: true });
  assert.equal(byText(panel.render(), 'reviewStart').props.disabled, true);
});

test('quoted UTF-8 paths stay selected as a live turn adds files ahead of them', () => {
  const panel = createPanel();
  const state = patchSnapshot();
  const file = '\\344\\270\\255\\346\\226\\207 file.ts';
  const patch = 'diff --git "a/' + file + '" "b/' + file + '"\n--- "a/' + file + '"\n+++ "b/' + file
    + '"\n@@ -1 +1 @@\n-old\n+second\n';
  panel.update({ ...state, diff: { ...state.diff, patch } });
  byClass(panel.render(), 'dshcb-patch-row').props.onClick();
  assert.ok(byAria(panel.render(), 'addReviewNote 中文 file.ts:1 lineAfter'));
  panel.update({ ...state, diff: { ...state.diff, patch: state.diff.patch + patch } });
  assert.ok(containsText(byClass(panel.render(), 'dshcb-patch'), '+second'));
  editLineNote(panel, 'added', '保留中文')({ key: 'Enter', ctrlKey: true });
  byAria(panel.render(), 'reviewNotes').props.onClick();
  byText(panel.render(), 'notesToDraft').props.onClick();
  assert.match(composerTextarea(panel.render()).props.value, /中文 file\.ts:1.*\n> second\n保留中文/);
});

test('filtering and stepping through changes separates the index and worktree for the same path', async () => {
  const status = { staged: [{ path: 'src/a.ts' }], unstaged: [{ path: 'src/a.ts' }], untracked: [{ path: 'docs/file.md' }] };
  const panel = createPanel((action, body) => action !== 'changes' ? success : body.op === 'status'
    ? jsonResponse({ status }) : jsonResponse({ diff: { patch: '@@ -0,0 +1 @@\n+' + (body.staged ? 'index' : 'working') } }));
  panel.update({ ...connection, capabilities: { changes: true } });
  byClass(await settle(panel), 'dshcb-changes-btn').props.onClick();
  await settle(panel);
  const filter = () => byAria(panel.render(), 'filterChanges');
  filter().props.onChange({ target: { value: 'missing' } });
  assert.ok(containsText(panel.render(), 'noChangesMatch'));
  filter().props.onChange({ target: { value: 'SRC/' } });
  filter().props.onKeyDown({ key: 'Enter', preventDefault() {} });
  assert.ok(containsText(byClass(await settle(panel), 'dshcb-patch'), '+index'));
  byAria(panel.render(), 'markViewed').props.onClick();
  byAria(panel.render(), 'nextChange').props.onClick();
  const view = await settle(panel);
  assert.ok(containsText(byClass(view, 'dshcb-patch'), '+working'));
  assert.ok(byAria(view, 'markViewed'));
  assert.equal(byAria(view, 'nextChange').props.disabled, true);
  byAria(view, 'previousChange').props.onClick();
  assert.ok(byAria(await settle(panel), 'unmarkViewed'));
  filter().props.onKeyDown({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
  assert.equal(filter().props.value, '');
  assert.ok(containsText(byClass(panel.render(), 'dshcb-change-list'), 'docs/file.md'));
});

test('selecting a diff line appends context without sending or discarding the draft', async () => {
  const panel = createPanel((action, body) => action !== 'changes' ? success : body.op === 'status'
    ? jsonResponse({ status: { branch: 'main', unstaged: [{ path: 'a.js', status: 'M' }] } })
    : jsonResponse({ diff: { patch: '@@ -3,2 +8,2 @@\n-old\n+new\n same' } }));
  panel.update({ ...connection, capabilities: { changes: true } });
  let view = await settle(panel);
  typeIntoComposer(view, 'Review this');
  byClass(view, 'dshcb-changes-btn').props.onClick();
  view = await settle(panel);
  byClass(view, 'dshcb-change-row').props.onClick();
  view = await settle(panel);
  const added = find(view, e => e.props?.['data-kind'] === 'added');
  byClass(added, 'dshcb-gutter').props.onClick();
  assert.match(composerTextarea(panel.render()).props.value, /Review this[\s\S]*a\.js:8[\s\S]*new/);
  assert.equal(panel.requests.includes('send'), false);
});

test('project file search inserts a quoted path in the draft without sending', async () => {
  const panel = createPanel(action => action === 'mentions'
    ? jsonResponse({ entries: [{ kind: 'file', path: 'src/my file.js' }] }) : success);
  panel.update(connection);
  let view = panel.render();
  typeIntoComposer(view, 'Inspect');
  byAria(view, 'quickOpen').props.onClick();
  view = panel.render();
  byText(byClass(view, 'dshcb-quick'), 'projectFiles').props.onClick();
  panel.render();
  panel.flushTimers();
  view = await settle(panel);
  assert.equal(panel.calls.find(call => call.action === 'mentions').body.localOnly, true);
  byText(byClass(view, 'dshcb-quick'), 'src/my file.js').props.onClick();
  assert.ok(composerTextarea(panel.render()).props.value.includes('@"src/my file.js"'));
  assert.equal(panel.requests.includes('send'), false);
});

const projectChat = { ...connection, capabilities: { projectFiles: true }, items: [
  { id: 'answer', kind: 'assistant', text: '[Review](/project/src/my%20file.js#L2-L4) '
    + '[Outside](/project-copy/other.txt) [Parent](../notes) [Web](https://example.com/docs) '
    + '[Unrecognized](data:raw) [Encoded](%2E%2E/private) `src/main.js:77:2`' },
] };

function projectLinks(view) {
  const row = find(view, node => node.props?.item?.id === 'answer');
  const rendered = row.type(row.props);
  return findAll(rendered, node => node.props.className === 'dshcb-source-link');
}

test('workspace links open on demand, honor root boundaries, and keep tabs scoped to the chat', () => {
  const panel = createPanel();
  panel.update({ ...projectChat, capabilities: {} });
  assert.equal(byClass(panel.render(), 'dshcb-tree-btn'), undefined);
  assert.equal(projectLinks(panel.render()).length, 0);
  panel.update(projectChat);
  typeIntoComposer(panel.render(), 'Keep this');
  const links = projectLinks(panel.render());
  assert.equal(links.length, 2);
  assert.equal(links[0].props.title, 'src/my file.js:2');
  assert.equal(links[1].props.title, 'src/main.js:77');
  assert.equal(panel.requests.includes('project'), false);
  links[0].props.onClick();
  let view = panel.render();
  const file = find(view, node => node.type?.name === 'ProjectFile');
  assert.equal(file.props.target.line, 2);
  assert.equal(file.props.target.end, 4);
  byText(view, 'addFileRef').props.onClick();
  assert.equal(composerTextarea(panel.render()).props.value, 'Keep this\n\n@"src/my file.js" ');
  links[1].props.onClick();
  view = panel.render();
  assert.ok(containsText(byClass(view, 'dshcb-file-tabs'), 'main.js'));
  byAria(view, 'closeFile src/main.js').props.onClick();
  assert.equal(find(panel.render(), node => node.type?.name === 'ProjectFile').props.target.path, 'src/my file.js');
  panel.update({ ...projectChat, binding: { ...connection.binding, threadId: 'other' } });
  assert.equal(byClass(panel.render(), 'dshcb-files-pane'), undefined);
  assert.equal(panel.requests.includes('send'), false);
});

test('file tree loads a folder only on expansion and scopes reads to the intended workspace', async () => {
  const panel = createPanel((action, body) => action === 'project'
    ? jsonResponse({ entries: body.path === '.' ? [{ name: 'app', type: 'file' }, { name: 'src', type: 'directory' }]
      : [{ name: 'main.js', type: 'file' }] }) : success);
  panel.update(projectChat);
  byClass(panel.render(), 'dshcb-tree-btn').props.onClick();
  const tree = find(panel.render(), node => node.type?.name === 'ProjectDirectory');
  panel.mountChild(tree);
  const view = await settle(panel);
  const first = byClass(view, 'dshcb-tree-row');
  assert.equal(first.props.title, 'src');
  assert.equal(panel.requests.filter(action => action === 'project').length, 1);
  first.props.onClick();
  const nested = find(panel.render(), node => node.type?.name === 'ProjectDirectory');
  panel.mountChild(nested);
  assert.equal(byClass(await settle(panel), 'dshcb-tree-row').props.title, 'src/main.js');
  assert.deepEqual(panel.calls.at(-1).body, {
    op: 'list', path: 'src', offset: 0, expected: { connectionId: connection.connectionId, threadId: connection.binding.threadId },
  });
});

test('line previews render a small window, allow reverse range selection and only quote explicit selections', async () => {
  const content = Array.from({ length: 5000 }, (_, i) => 'value ' + (i + 1)).join('\r\n');
  const panel = createPanel(action => action === 'project' ? jsonResponse({ text: content, truncated: true }) : success);
  panel.update(projectChat);
  projectLinks(panel.render())[0].props.onClick();
  const file = find(panel.render(), node => node.type?.name === 'ProjectFile');
  panel.mountChild(file);
  const source = await settle(panel);
  const quotes = [];
  const view = panel.mountChild({ ...source, props: { ...source.props, insert: text => quotes.push(text) } });
  const rows = view => findAll(view, node => node.props.className === 'dshcb-source-row');
  assert.ok(rows(view).length < 300);
  assert.ok(containsText(view, 'previewClipped'));
  assert.equal(rows(view).filter(row => row.props['data-selected']).length, 3);
  byText(view, 'insertLines').props.onClick();
  assert.deepEqual(quotes, ['@"src/my file.js":2-4\nvalue 2\nvalue 3\nvalue 4']);
  byClass(view, 'dshcb-source-lines').props.onScroll({ currentTarget: { scrollTop: 22 * 4500 } });
  const line = n => find(panel.render(), node => node.type === 'button' && node.children.includes(String(n)));
  line(4503).props.onClick({});
  line(4501).props.onClick({ shiftKey: true });
  byText(panel.render(), 'insertLines').props.onClick();
  assert.equal(quotes.at(-1), '@"src/my file.js":4501-4503\nvalue 4501\nvalue 4502\nvalue 4503');
  const go = value => {
    byAria(panel.render(), 'goToLine').props.onChange({ target: { value } });
    byAria(panel.render(), 'goToLine').props.onKeyDown({ key: 'Enter', preventDefault() {} });
  };
  go('5001');
  assert.ok(containsText(panel.render(), 'noLine'));
  go('4508');
  assert.ok(line(4508).props['aria-pressed']);
  byClass(panel.render(), 'dshcb-source-lines').props.onKeyDown({
    key: 'ArrowDown', shiftKey: true, currentTarget: { scrollTop: 22 * 4500, clientHeight: 600 }, preventDefault() {},
  });
  assert.equal(rows(panel.render()).filter(row => row.props['data-selected']).length, 2);
  assert.ok(line(4509).props['aria-pressed']);
  assert.equal(panel.requests.includes('send'), false);
});

test('manual refresh and turn completion recheck the open document without switching tabs', () => {
  const panel = createPanel();
  panel.update(projectChat);
  projectLinks(panel.render())[0].props.onClick();
  const current = () => find(panel.render(), node => node.type?.name === 'ProjectFile').props;
  assert.equal(current().revision, 0);
  panel.update({ ...projectChat, busy: true });
  assert.equal(current().revision, 0);
  panel.update(projectChat);
  panel.render();
  assert.equal(current().revision, 1);
  assert.equal(current().target.path, 'src/my file.js');
  byAria(byClass(panel.render(), 'dshcb-project-head'), 'refresh').props.onClick();
  assert.equal(current().revision, 2);
  panel.escape();
  assert.equal(byClass(panel.render(), 'dshcb-files-pane'), undefined);
});

test('quick file search accepts workspace locations and preserves the requested line range', async () => {
  for (const query of ['/project/src/main.js:42-45', 'src/main.js#L42-L45', 'src/main.js:42:8']) {
    const panel = createPanel(action => action === 'mentions'
      ? jsonResponse({ entries: [{ kind: 'file', path: 'src/main.js' }] }) : success);
    panel.update(projectChat);
    byAria(panel.render(), 'quickOpen').props.onClick();
    byText(panel.render(), 'projectFiles').props.onClick();
    const search = () => find(byClass(panel.render(), 'dshcb-quick'), node => node.type === 'input');
    search().props.onChange({ target: { value: query } });
    panel.render();
    panel.flushTimers();
    await settle(panel);
    assert.equal(panel.calls.find(call => call.action === 'mentions').body.query, 'src/main.js');
    search().props.onKeyDown({ key: 'Enter', altKey: true, preventDefault() {} });
    const file = find(panel.render(), node => node.type?.name === 'ProjectFile');
    assert.equal(file.props.target.line, 42);
    assert.equal(file.props.target.end, query.endsWith(':8') ? 42 : 45);
    assert.equal(panel.requests.includes('send'), false);
  }
});

test('Alt+Enter previews the search result without changing a draft and handles binary files', async () => {
  const panel = createPanel(action => action === 'mentions'
    ? jsonResponse({ entries: [{ kind: 'file', path: 'icon.png' }] })
    : action === 'project' ? jsonResponse({ code: 'invalid_text' }, false) : success);
  panel.update(projectChat);
  typeIntoComposer(panel.render(), 'My draft');
  byAria(panel.render(), 'quickOpen').props.onClick();
  byText(panel.render(), 'projectFiles').props.onClick();
  panel.render();
  panel.flushTimers();
  const view = await settle(panel);
  const search = find(byClass(view, 'dshcb-quick'), node => node.type === 'input');
  search.props.onKeyDown({ key: 'Enter', altKey: true, preventDefault() {} });
  assert.equal(composerTextarea(panel.render()).props.value, 'My draft');
  assert.equal(byClass(panel.render(), 'dshcb-quick'), undefined);
  panel.mountChild(find(panel.render(), node => node.type?.name === 'ProjectFile'));
  assert.ok(containsText(await settle(panel), 'previewBinary'));
  assert.equal(panel.calls.at(-1).body.path, 'icon.png');
  assert.equal(panel.requests.includes('send'), false);
});

test('assistant tables preserve inline code, escaped pipes and alignment', () => {
  const panel = createPanel();
  panel.update({ ...connection, items: [{ id: 'table', kind: 'assistant',
    text: 'Status\n| Label | Value |\n| --- | ---: |\n| A\\|B | `a|b` |' }] });
  const row = find(panel.render(), entry => entry.props?.item?.id === 'table');
  const table = byClass(row.type(row.props), 'dshcb-table');
  const cells = findAll(table, entry => entry.type === 'td');
  assert.equal(cells.length, 2);
  assert.ok(containsText(cells[0], 'A|B'));
  assert.ok(containsText(cells[1], 'a|b'));
  assert.equal(cells[1].props.style.textAlign, 'right');
});

test('a previous project cannot overwrite the current changes badge', async () => {
  let resolveOld;
  const panel = createPanel(action => {
    if (action !== 'changes') return success;
    if (!resolveOld) return new Promise(resolve => { resolveOld = resolve; });
    return jsonResponse({ status: { branch: 'current-project' } });
  });
  panel.update({ ...connection, capabilities: { changes: true } });
  panel.render();
  panel.update({ ...connection, connectionId: 'other', capabilities: { changes: true } });
  await settle(panel);
  resolveOld(jsonResponse({ status: { branch: 'old-project' } }));
  const view = await settle(panel);
  assert.ok(containsText(byClass(view, 'dshcb-changes-btn'), 'current-project'));
});

test('remount immediately shows updates received while the panel was away', () => {
  const panel = createPanel();
  panel.update(connection);
  panel.render();
  panel.unmount();
  panel.update({ ...connection, usage: { total: { totalTokens: 123 } } });
  assert.ok(containsText(panel.render(), 'tokens: 123'));
  assert.equal(panel.streams.length, 1);
  assert.equal(panel.requests.includes('connect'), false);
});

test('browser reconnect keeps one stream and waits for fresh state before enabling Send', () => {
  const panel = createPanel();
  panel.update(connection);
  typeIntoComposer(panel.render(), 'keep my draft');
  const [stream] = panel.streams;
  stream.fail(false);
  assert.ok(containsText(panel.render(), 'streamError'));
  assert.deepEqual(panel.delays(), []);
  stream.open();
  assert.equal(byAria(panel.render(), 'send').props.disabled, true);
  panel.update(connection);
  const view = panel.render();
  assert.equal(composerTextarea(view).props.value, 'keep my draft');
  assert.equal(byAria(view, 'send').props.disabled, false);
  assert.equal(panel.streams.length, 1);
});

test('a closed stream retries once across remounts and ignores late events', () => {
  const panel = createPanel();
  panel.update(connection);
  panel.render();
  const [old] = panel.streams;
  old.fail();
  old.fail();
  panel.unmount();
  const cached = panel.render();
  assert.ok(composerTextarea(cached));
  assert.ok(containsText(cached, 'streamError'));
  assert.equal(panel.streams.length, 1);
  assert.deepEqual(panel.delays(), [1500]);
  panel.flushTimers();
  assert.equal(panel.streams.length, 2);
  panel.update(connection);
  old.onmessage?.({ data: JSON.stringify({ status: 'disconnected', binding: connection.binding }) });
  old.fail();
  const view = panel.render();
  assert.ok(composerTextarea(view));
  assert.equal(containsText(view, 'streamError'), false);
  assert.equal(panel.requests.includes('connect'), false);
  assert.deepEqual(panel.delays(), []);
});

test('malformed events keep the last snapshot visible until a replacement arrives', () => {
  const panel = createPanel();
  panel.update(connection);
  panel.render();
  for (const data of ['{', 'null']) {
    panel.streams.at(-1).onmessage({ data });
    const view = panel.render();
    assert.ok(composerTextarea(view));
    assert.ok(containsText(view, 'streamError'));
    panel.flushTimers();
  }
  assert.equal(panel.streams.length, 3);
  panel.update(connection);
  assert.equal(containsText(panel.render(), 'streamError'), false);
});

test('stream retries back off on repeated failures and reset after a snapshot', () => {
  const panel = createPanel(undefined, { streamFailures: 1 });
  panel.unmount();
  panel.render();
  assert.equal(panel.streams.length, 0);
  for (const delay of [1500, 3000, 6000, 12000, 15000, 15000]) {
    assert.deepEqual(panel.delays(), [delay]);
    panel.flushTimers();
    const stream = panel.streams.at(-1);
    stream.open();
    stream.fail();
  }
  panel.flushTimers();
  panel.update(connection);
  panel.streams.at(-1).fail();
  assert.deepEqual(panel.delays(), [1500]);
});

test('plugin disposal closes the stream or cancels a pending retry', () => {
  const panel = createPanel();
  panel.streams[0].open();
  panel.unmount();
  panel.dispose();
  assert.equal(panel.streams[0].readyState, 2);
  const retrying = createPanel();
  retrying.streams[0].fail();
  retrying.unmount();
  retrying.dispose();
  retrying.flushTimers();
  assert.equal(retrying.streams.length, 1);
});

test('a connected panel supports missing usage, limits alone, and current-context usage', () => {
  const panel = createPanel();
  panel.update(connection);
  assert.doesNotThrow(panel.render);

  const rateLimits = { primary: { usedPercent: 12 } };
  panel.update({ ...connection, rateLimits });
  const limitsOnly = panel.render();
  assert.ok(find(limitsOnly, element => element.props.className === 'dshcb-meter'));
  // Quotas show what is left (100 - usedPercent), not what was used.
  assert.ok(find(limitsOnly, element => element.children.includes('limitPrimary')));
  assert.ok(find(limitsOnly, element => element.children.includes('88%')));
  assert.equal(find(limitsOnly, element => element.props.className === 'dshcb-chip'), undefined);

  const usage = {
    total: { inputTokens: 120_000, totalTokens: 131_000 },
    last: { totalTokens: 30_000 },
    contextWindow: 100_000,
  };
  panel.update({ ...connection, rateLimits, usage });
  const complete = panel.render();
  assert.ok(find(complete, element => element.children.includes('context 30%')));
  assert.ok(find(complete, element => element.children.includes('tokens: 131k')));
});

test('metadata refreshes for each connection, even with cached models, and survives thread changes', async () => {
  let finishInitialRefresh;
  const panel = createPanel(() => finishInitialRefresh ? success : new Promise(resolve => { finishInitialRefresh = resolve; }));
  const cached = { ...connection, models: [{ id: 'cached', displayName: 'Cached' }] };
  panel.update(cached);
  panel.render();

  panel.update({ ...cached, binding: { ...cached.binding, threadId: 'thread-2' } });
  panel.render();
  assert.deepEqual(panel.requests, ['refresh']);

  panel.update({ ...cached, connectionId: 'connection-2' });
  panel.render();
  assert.deepEqual(panel.requests, ['refresh']);
  finishInitialRefresh(success);
  await setImmediate();
  panel.render();
  assert.deepEqual(panel.requests, ['refresh', 'refresh']);
});

test('a pending chat switch blocks Send and a pending SSH connection can be canceled', () => {
  const panel = createPanel(action => ['new', 'connect'].includes(action) ? new Promise(() => {}) : success);
  panel.update(connection);
  let view = panel.render();
  find(view, element => element.type === 'textarea').props.onChange({ target: { value: 'A draft' } });
  view = panel.render();
  find(view, element => element.type === 'button' && element.children.includes('newChat')).props.onClick();
  view = panel.render();
  assert.equal(byAria(view, 'send').props.disabled, true);
  find(view, element => element.type === 'textarea').props.onKeyDown({ key: 'Enter', nativeEvent: {}, preventDefault() {} });
  assert.equal(panel.requests.includes('send'), false);

  const connecting = createPanel(action => action === 'connect' ? new Promise(() => {}) : success);
  // Seed the input fields during the initial disconnected snapshot.
  connecting.update({ status: 'disconnected', binding: connection.binding, items: [] });
  view = connecting.render();
  find(view, element => element.type === 'form').props.onSubmit({ preventDefault() {} });
  connecting.update({ status: 'connecting', binding: connection.binding, items: [] });
  view = connecting.render();
  const disconnect = find(view, element => element.type === 'button' && element.children.includes('disconnect'));
  assert.equal(disconnect.props.disabled, false);
  disconnect.props.onClick();
  assert.deepEqual(connecting.requests, ['connect', 'disconnect']);
});

test('client i18n dictionaries stay in parity and cover the Wave 2 surface', () => {
  const panel = createPanel();
  const dictionaries = panel.locales['dsh-codex-bridge'];
  assert.ok(dictionaries, 'the client registers its locale dictionaries');
  assert.deepEqual(Object.keys(dictionaries.en).sort(), Object.keys(dictionaries.zh).sort());
  for (const key of Object.keys(dictionaries.en)) {
    assert.equal(typeof dictionaries.en[key], 'string', key);
    assert.equal(typeof dictionaries.zh[key], 'string', key);
    // Empty strings are only expected for formatting suffixes.
    if (key !== 'youSuffix') assert.ok(dictionaries.en[key].length > 0, key);
    if (key !== 'youSuffix') assert.ok(dictionaries.zh[key].length > 0, key);
  }
  for (const key of ['probe', 'attachImage', 'approvalPolicy', 'sandboxPolicy', 'reconnectFailed',
    'commands', 'mcpServers', 'rename', 'deleteThread', 'statusTitle', 'imageLimit', 'probe_failed']) {
    assert.ok(key in dictionaries.en, key);
    assert.ok(key in dictionaries.zh, key);
  }
});

test('testing a connection shows the Codex version and login state', async () => {
  const panel = createPanel(action => action === 'probe'
    ? jsonResponse({ ok: true, version: 'codex-cli 0.173.0', loggedIn: true, codexHome: '/root/.codex', ssh: { ok: true } })
    : success, { translations: true });
  panel.update({
    status: 'disconnected', binding: { alias: 'codex-vps', workspace: '/project' }, items: [],
    settings: { connections: [{ alias: 'codex-vps', workspace: '/project' }] },
  });
  let view = panel.render();
  byText(view, 'Test connection').props.onClick();
  view = await settle(panel, 1);
  const line = byClass(view, 'dshcb-probe');
  assert.ok(line);
  assert.equal(line.props['data-ok'], 'true');
  assert.ok(containsText(line, 'codex 0.173.0'));
  assert.ok(containsText(line, 'signed in'));
  assert.deepEqual(panel.calls.find(call => call.action === 'probe').body, { alias: 'codex-vps' });
});

test('a failed connection test shows the host message and hint', async () => {
  const panel = createPanel(action => action === 'probe'
    ? jsonResponse({ code: 'probe_failed', message: 'ssh: connect to host 43.143.37.8 port 22: timed out', hint: 'Check the SSH host alias.' }, false)
    : success, { translations: true });
  panel.update({ status: 'disconnected', binding: { alias: 'codex-vps', workspace: '/project' }, items: [] });
  let view = panel.render();
  byText(view, 'Test connection').props.onClick();
  view = await settle(panel, 1);
  const line = byClass(view, 'dshcb-probe');
  assert.ok(line);
  assert.equal(line.props['data-ok'], 'false');
  assert.ok(containsText(line, 'Connection test failed: ssh: connect to host 43.143.37.8 port 22: timed out'));
  assert.ok(containsText(line, 'Check the SSH host alias.'));
});

test('pasted images become removable chips and are sent with the message payload', async () => {
  const panel = createPanel(action => action === 'send'
    ? jsonResponse({
      ok: true,
      images: [{ id: 'img-1', name: 'shot.png', mime: 'image/png', size: 2048, preview: 'data:image/png;base64,SENT' }],
    })
    : success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  const textarea = find(view, element => element.type === 'textarea');
  textarea.props.onPaste({
    preventDefault() {},
    clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => imageFile('shot.png') }] },
  });
  view = await settle(panel, 1);
  const thumb = find(view, element => element.type === 'img' && element.props.className === 'dshcb-attachment-thumb');
  assert.ok(thumb);
  assert.equal(thumb.props.src, 'data:image/png;base64,AAAA');
  assert.ok(containsText(view, 'shot.png'));
  assert.ok(containsText(view, '2 KB'));

  submitMessage(view);
  view = await settle(panel, 1);
  const send = panel.calls.find(call => call.action === 'send');
  assert.deepEqual(send.body, {
    images: [{ name: 'shot.png', mime: 'image/png', dataUrl: 'data:image/png;base64,AAAA' }],
  });
  assert.equal(find(view, element => element.props?.className === 'dshcb-attachment-thumb'), undefined);
  assert.match(find(view, element => element.type === 'textarea').props.value, /^\s*$/);

  // The send response carries the preview data URL; the SSE snapshot only has the id.
  panel.update({
    ...connection,
    items: [{ id: 'img-1', kind: 'image', name: 'shot.png', mime: 'image/png', size: 2048 }],
  });
  view = panel.render();
  const feedImage = find(view, element => element.props?.item?.id === 'img-1');
  assert.equal(feedImage.props.preview, 'data:image/png;base64,SENT');
  const rendered = feedImage.type(feedImage.props);
  const img = find(rendered, element => element.type === 'img');
  assert.ok(img);
  assert.equal(img.props.src, 'data:image/png;base64,SENT');
  assert.equal(find(rendered, element => element.props?.className === 'dshcb-image-placeholder'), undefined);
});

test('dropped files and the file picker attach images, and a chip can be removed', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  const box = byClass(view, 'dshcb-compose-box');
  box.props.onDragOver({ preventDefault() {}, dataTransfer: {} });
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-compose-box').props['data-dragging'], 'true');
  byClass(view, 'dshcb-compose-box').props.onDrop({
    preventDefault() {}, dataTransfer: { files: [imageFile('dropped.png', 512)] },
  });
  view = await settle(panel, 1);
  assert.equal(findAll(view, element => element.props?.className === 'dshcb-attachment-thumb').length, 1);

  const picker = find(view, element => element.type === 'input' && element.props.type === 'file');
  assert.equal(picker.props.accept, undefined);
  picker.props.onChange({ target: { value: 'picked', files: [imageFile('picked.jpg', 1024, 'image/jpeg')] } });
  view = await settle(panel, 1);
  assert.equal(findAll(view, element => element.props?.className === 'dshcb-attachment-thumb').length, 2);

  const remove = byAria(view, 'Remove image: picked.jpg');
  remove.props.onClick();
  view = panel.render();
  assert.equal(findAll(view, element => element.props?.className === 'dshcb-attachment-thumb').length, 1);
});

test('oversized, invalid, and excess images produce localized errors', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  const paste = files => find(view, element => element.type === 'textarea').props.onPaste({
    preventDefault() {}, clipboardData: { items: files.map(file => ({ kind: 'file', type: file.type, getAsFile: () => file })) },
  });
  paste([imageFile('huge.png', 5 * 1024 * 1024)]);
  view = await settle(panel, 1);
  assert.ok(containsText(byClass(view, 'dshcb-attach-error'), 'Each image must be 4 MB or smaller (10 MB total).'));

  byClass(view, 'dshcb-compose-box').props.onDrop({
    preventDefault() {}, dataTransfer: { files: [{ name: 'archive.bin', type: 'application/octet-stream', size: 10 }] },
  });
  view = await settle(panel, 1);
  assert.ok(containsText(byClass(view, 'dshcb-attach-error'), 'Binary files are not supported yet.'));

  paste([1, 2, 3, 4, 5].map(index => imageFile('photo-' + index + '.png')));
  view = await settle(panel, 1);
  assert.equal(findAll(view, element => element.props?.className === 'dshcb-attachment-thumb').length, 4);
  assert.ok(containsText(byClass(view, 'dshcb-attach-error'), 'You can attach up to 4 images.'));
});

test('approval and sandbox policies call prefs, with a confirmation gate for full access', async () => {
  const panel = createPanel((action, body) => action === 'prefs'
    ? jsonResponse({ ok: true, approvalPolicy: body.approvalPolicy ?? 'on-request', sandbox: body.sandbox ?? 'workspace-write' })
    : success, { translations: true });
  panel.update({
    ...connection,
    binding: { ...connection.binding, native: false, approvalPolicy: 'untrusted', sandbox: 'workspace-write' },
    capabilities: {
      native: false, approvalPolicies: ['untrusted', 'on-request', 'never'],
      sandboxes: ['read-only', 'workspace-write', 'danger-full-access'],
      slash: ['compact', 'status', 'help', 'new', 'review'],
    },
  });
  let view = await settle(panel, 1);
  const approval = find(view, element => element.type === 'select' && element.props['aria-label'] === 'Approval');
  assert.equal(approval.props.value, 'untrusted');
  approval.props.onChange({ target: { value: 'on-request' } });
  view = await settle(panel, 1);
  assert.deepEqual(panel.calls.find(call => call.action === 'prefs').body, { approvalPolicy: 'on-request' });
  assert.ok(containsText(view, 'Policy updated'));

  const sandbox = find(view, element => element.type === 'select' && element.props['aria-label'] === 'Sandbox');
  sandbox.props.onChange({ target: { value: 'danger-full-access' } });
  view = panel.render();
  assert.equal(panel.calls.filter(call => call.action === 'prefs').length, 1);
  assert.ok(containsText(view, 'Allow cross-sandbox access?'));
  byText(view, 'Allow').props.onClick();
  view = await settle(panel, 1);
  assert.deepEqual(panel.calls.filter(call => call.action === 'prefs').at(-1).body, { sandbox: 'danger-full-access' });
  assert.equal(find(view, element => element.props?.['aria-label'] === 'Allow cross-sandbox access?'), undefined);
});

test('native connections show the approval dropdown as ask/auto and list the host sandbox options', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    binding: { ...connection.binding, native: true },
    capabilities: { native: true, approvalPolicies: ['never'], sandboxes: ['workspace-write'], slash: ['compact', 'status', 'help', 'new'] },
  });
  const view = await settle(panel, 1);
  const approval = find(view, element => element.type === 'select' && element.props['aria-label'] === 'Approval');
  assert.equal(approval.props.value, 'ask');
  assert.equal(approval.props.disabled, false);
  assert.equal(approval.props.title, 'Approval');
  assert.deepEqual(findAll(approval, element => element.type === 'option').map(option => option.props.value), ['ask', 'auto']);
  const sandbox = find(view, element => element.type === 'select' && element.props['aria-label'] === 'Sandbox');
  assert.deepEqual(findAll(sandbox, element => element.type === 'option').map(option => option.props.value), ['workspace-write']);

  panel.update({ ...connection, binding: { ...connection.binding, native: true }, settings: { connections: [], autoApprove: true },
    capabilities: { native: true, approvalPolicies: ['never'], sandboxes: ['workspace-write'] } });
  const autoView = await settle(panel, 1);
  const autoApproval = find(autoView, element => element.type === 'select' && element.props['aria-label'] === 'Approval');
  assert.equal(autoApproval.props.value, 'auto');
});

test('native connections offer the cross-sandbox mode and confirm before widening local tools', async () => {
  const panel = createPanel((action, body) => (action === 'prefs'
    ? jsonResponse({
      ok: true,
      approvalPolicy: 'never',
      sandbox: typeof body.sandbox === 'string' ? body.sandbox : 'workspace-write',
      autoApprove: false,
    })
    : success), { translations: true });
  panel.update({
    ...connection,
    binding: { ...connection.binding, native: true },
    capabilities: { native: true, approvalPolicies: ['never'], sandboxes: ['workspace-write', 'danger-full-access'] },
    settings: { connections: [], autoApprove: false },
  });
  let view = await settle(panel, 1);
  const sandboxSelect = () => find(view, element => element.type === 'select' && element.props['aria-label'] === 'Sandbox');
  assert.deepEqual(findAll(sandboxSelect(), element => element.type === 'option').map(option => option.props.value),
    ['workspace-write', 'danger-full-access']);

  sandboxSelect().props.onChange({ target: { value: 'danger-full-access' } });
  view = panel.render();
  assert.ok(containsText(view, 'Allow cross-sandbox access?'));
  byText(view, 'Allow').props.onClick();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'prefs').at(-1).body, { sandbox: 'danger-full-access' });
  assert.equal(sandboxSelect().props.value, 'danger-full-access');
});

test('reconnecting shows an attempt banner with retry and stop controls', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    status: 'reconnecting', connectionId: null,
    binding: {
      alias: 'codex-vps', workspace: '/project', native: false,
      model: 'gpt-5-codex', effort: 'high', approvalPolicy: 'on-request', sandbox: 'read-only',
    },
    reconnect: { attempt: 2, maxAttempts: 5, delayMs: 2000 }, items: [],
  });
  let view = await settle(panel, 1);
  const banner = byClass(view, 'dshcb-reconnect');
  assert.ok(banner);
  assert.equal(banner.props['data-failed'], 'false');
  assert.ok(containsText(banner, 'attempt 2/5'));
  assert.ok(containsText(banner, ', 2s)'));

  byText(view, 'Retry now').props.onClick();
  await setImmediate();
  const retry = panel.calls.find(call => call.action === 'connect');
  assert.ok(retry);
  assert.equal(retry.body.alias, 'codex-vps');
  assert.equal(retry.body.workspace, '/project');
  assert.notEqual(retry.body.fresh, true);
  assert.equal(retry.body.model, 'gpt-5-codex');
  assert.equal(retry.body.effort, 'high');
  assert.equal(retry.body.approvalPolicy, 'on-request');
  assert.equal(retry.body.sandbox, 'read-only');

  view = panel.render();
  byText(view, 'Stop reconnecting').props.onClick();
  await setImmediate();
  assert.ok(panel.calls.some(call => call.action === 'disconnect'));
});

test('reconnecting keeps the previous conversation and hides the setup form', async () => {
  const panel = createPanel(() => success, { translations: true });
  const binding = { alias: 'codex-vps', workspace: '/project', native: false };
  const items = [
    { id: 'm1', kind: 'user', text: 'ping' },
    { id: 'm2', kind: 'assistant', text: 'pong' },
  ];
  panel.update({
    status: 'reconnecting', connectionId: null, binding, items,
    reconnect: { attempt: 1, maxAttempts: 5, delayMs: 1000 },
  });
  let view = await settle(panel, 1);
  assert.ok(byClass(view, 'dshcb-reconnect'));
  // No setup form next to the dropped conversation, and no composer either.
  assert.equal(byClass(view, 'dshcb-card'), undefined);
  assert.equal(find(view, element => element.props?.className === 'dshcb-composer'), undefined);
  assert.equal(find(view, element => element.props?.className === 'dshcb-empty'), undefined);
  const conversation = () => findAll(view, element => ['user', 'assistant'].includes(element.props?.item?.kind))
    .map(element => element.type(element.props));
  assert.ok(containsText(conversation(), 'ping'));
  assert.ok(containsText(conversation(), 'pong'));
  // The workspace chip keeps the saved target while a connection is in flight.
  const chip = byClass(view, 'dshcb-workspace-chip');
  assert.ok(chip);
  assert.equal(chip.props.title, '/project \u00b7 codex-vps');
  assert.ok(containsText(chip, 'project'));

  // Exhausted retries keep the same feed behind the red banner.
  panel.update({
    status: 'disconnected', connectionId: null, binding, items, reconnect: null,
    error: { code: 'reconnect_failed', detail: 'The SSH connection could not be restored.' },
  });
  view = await settle(panel, 1);
  assert.equal(byClass(view, 'dshcb-reconnect').props['data-failed'], 'true');
  assert.equal(byClass(view, 'dshcb-card'), undefined);
  const staleFeed = findAll(view, element => element.props?.item?.kind === 'assistant')
    .map(element => element.type(element.props));
  assert.ok(containsText(staleFeed, 'pong'));

  // A manual disconnect (no binding) still falls back to the setup form.
  panel.update({ status: 'disconnected', connectionId: null, binding: null, items: [], reconnect: null, error: null });
  view = await settle(panel, 1);
  assert.ok(byClass(view, 'dshcb-card'));
  assert.ok(containsText(byClass(view, 'dshcb-workspace-chip'), 'Workspaces'));
});

test('connecting with a saved binding shows the alias and workspace in the subtitle', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    status: 'connecting', connectionId: null, items: [],
    binding: { alias: 'codex-vps', workspace: '/project', native: false },
  });
  const view = await settle(panel, 1);
  const chip = byClass(view, 'dshcb-workspace-chip');
  assert.equal(chip.props.title, '/project \u00b7 codex-vps');
  assert.ok(containsText(chip, 'project'));
  // Retrying a dropped connection is also not a fresh setup screen.
  assert.equal(byClass(view, 'dshcb-card'), undefined);
  assert.equal(find(view, element => element.props?.className === 'dshcb-composer'), undefined);
});

test('sandbox wording matches between the toolbar and saved connections', () => {
  const dictionaries = createPanel().locales['dsh-codex-bridge'];
  assert.equal(dictionaries.en.sandboxWorkspaceWrite, 'Workspace write');
  assert.equal(dictionaries.zh.sandboxWorkspaceWrite, '工作区写入');

  const panel = createPanel(() => success, { translations: true, locale: 'zh' });
  panel.update({
    status: 'disconnected', binding: null, items: [],
    settings: { connections: [{ alias: 'codex-vps', workspace: '/project', sandbox: 'workspace-write' }] },
  });
  let view = panel.render();
  assert.ok(containsText(view, '工作区写入'));
  assert.ok(!containsText(view, '工作区可写'));

  panel.update({
    ...connection,
    capabilities: { sandboxes: ['workspace-write'], approvalPolicies: ['untrusted'] },
    binding: { ...connection.binding, sandbox: 'workspace-write' },
  });
  view = panel.render();
  const sandboxSelect = byAria(view, '沙箱');
  assert.ok(sandboxSelect);
  assert.ok(containsText(sandboxSelect, '工作区写入'));
  assert.ok(!containsText(view, '工作区可写'));
});

test('saved connections carry their policy summary into connect', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    status: 'disconnected', binding: { alias: 'codex-vps', workspace: '/project' }, items: [],
    settings: {
      connections: [{ alias: 'codex-vps', workspace: '/project', native: false, approvalPolicy: 'on-request', sandbox: 'read-only' }],
    },
  });
  const view = await settle(panel, 1);
  assert.ok(containsText(view, 'On request \u00b7 Read only'));
  byText(view, 'Connect').props.onClick();
  await setImmediate();
  const calls = panel.calls.filter(entry => entry.action === 'connect');
  assert.ok(calls.length >= 2, 'the panel connects automatically and again on click');
  const call = calls.at(-1);
  assert.equal(call.body.approvalPolicy, 'on-request');
  assert.equal(call.body.sandbox, 'read-only');
});

test('an exhausted reconnect turns red, hides stop, and shows the host hint', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    status: 'disconnected', connectionId: null,
    binding: { alias: 'codex-vps', workspace: '/project', native: false },
    reconnect: null, items: [],
    error: {
      code: 'reconnect_failed', detail: 'The SSH connection could not be restored.',
      hint: 'Check the host alias and the network, then connect again.',
    },
  });
  const view = await settle(panel, 1);
  const banner = byClass(view, 'dshcb-reconnect');
  assert.ok(banner);
  assert.equal(banner.props['data-failed'], 'true');
  assert.ok(containsText(banner, 'Reconnection failed'));
  assert.ok(containsText(banner, 'DSH could not reach the Codex host.'));
  assert.ok(containsText(banner, 'Check the host alias and the network, then connect again.'));
  assert.equal(byText(view, 'Stop reconnecting'), undefined);
  assert.ok(byText(view, 'Retry now'));
  // The reconnect banner replaces the generic footer error on a dropped link.
  assert.equal(find(view, element => element.props?.className === 'dshcb-error'), undefined);
});

test('the last retry attempt stays yellow until the host reports exhaustion', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    status: 'reconnecting', connectionId: null,
    binding: { alias: 'codex-vps', workspace: '/project', native: false },
    reconnect: { attempt: 6, maxAttempts: 6, delayMs: 30_000 }, items: [],
  });
  let view = await settle(panel, 1);
  const banner = byClass(view, 'dshcb-reconnect');
  // attempt === maxAttempts is still the final wait; only the host knows when retries are over.
  assert.equal(banner.props['data-failed'], 'false');
  assert.ok(containsText(banner, 'attempt 6/6'));
  assert.ok(byText(view, 'Stop reconnecting'));

  panel.update({
    status: 'disconnected', connectionId: null, reconnect: null, items: [],
    binding: { alias: 'codex-vps', workspace: '/project', native: false },
    error: { code: 'reconnect_failed', detail: 'The SSH connection could not be restored.' },
  });
  view = await settle(panel, 1);
  assert.equal(byClass(view, 'dshcb-reconnect').props['data-failed'], 'true');
  assert.ok(containsText(byClass(view, 'dshcb-reconnect'), 'Reconnection failed'));
  assert.equal(byText(view, 'Stop reconnecting'), undefined);
});

test('typing / opens a filterable command palette and Enter runs the command', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    binding: { ...connection.binding, native: false },
    capabilities: {
      native: false, approvalPolicies: ['untrusted', 'on-request', 'never'],
      sandboxes: ['read-only', 'workspace-write', 'danger-full-access'],
      slash: ['compact', 'status', 'help', 'new', 'review'],
    },
  });
  let view = panel.render();
  let textarea = find(view, element => element.type === 'textarea');
  textarea.props.onChange({ target: { value: '/' } });
  view = panel.render();
  const palette = byClass(view, 'dshcb-palette');
  assert.ok(palette);
  for (const id of ['/compact', '/status', '/help', '/new', '/review']) assert.ok(containsText(palette, id));

  textarea = find(view, element => element.type === 'textarea');
  textarea.props.onChange({ target: { value: '/co' } });
  view = panel.render();
  const filtered = byClass(view, 'dshcb-palette');
  assert.ok(containsText(filtered, '/compact'));
  assert.equal(containsText(filtered, '/status'), false);
  assert.ok(containsText(filtered, 'Compact the conversation context'));

  find(view, element => element.type === 'textarea').props.onKeyDown({
    key: 'Enter', shiftKey: false, nativeEvent: {}, preventDefault() {},
  });
  view = await settle(panel, 1);
  assert.deepEqual(panel.calls.find(call => call.action === 'compact').body, {});
  assert.equal(find(view, element => element.type === 'textarea').props.value, '');
});

test('/status opens a local status overlay with usage and policy details', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    account: { email: 'dev@example.com', planType: 'plus' },
    rateLimits: { primary: { usedPercent: 12 }, secondary: { usedPercent: 34 } },
    usage: { total: { inputTokens: 1000, totalTokens: 2000 }, last: { totalTokens: 500 }, contextWindow: 100_000 },
    thread: { id: 'thread-1', name: 'Panel work', model: 'gpt-5-codex' },
    binding: { ...connection.binding, native: false, model: 'gpt-5-codex', approvalPolicy: 'on-request', sandbox: 'workspace-write' },
    capabilities: { native: false, approvalPolicies: ['untrusted', 'on-request', 'never'], sandboxes: ['read-only', 'workspace-write'], slash: ['status', 'help'] },
  });
  let view = await settle(panel, 1);
  find(view, element => element.type === 'textarea').props.onChange({ target: { value: '/status' } });
  view = panel.render();
  find(view, element => element.type === 'textarea').props.onKeyDown({
    key: 'Enter', shiftKey: false, nativeEvent: {}, preventDefault() {},
  });
  view = panel.render();
  const overlay = byClass(view, 'dshcb-status-overlay');
  assert.ok(overlay);
  assert.ok(containsText(overlay, 'Session status'));
  assert.ok(containsText(overlay, 'dev@example.com'));
  assert.ok(containsText(overlay, '5h left 88%'));
  assert.ok(containsText(overlay, 'Weekly left 66%'));
  assert.ok(containsText(overlay, 'On request \u00b7 Workspace write'));
  assert.ok(containsText(overlay, 'codex-vps \u00b7 /project'));
  byAria(view, 'Close').props.onClick();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-status-overlay'), undefined);
});

test('/help lists commands from capabilities and unknown slash text is not intercepted', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    binding: { ...connection.binding, native: false },
    capabilities: { native: false, approvalPolicies: ['never'], sandboxes: ['workspace-write'], slash: ['compact', 'status', 'help', 'new'] },
  });
  let view = panel.render();
  find(view, element => element.type === 'textarea').props.onChange({ target: { value: '/help' } });
  view = panel.render();
  find(view, element => element.type === 'textarea').props.onKeyDown({
    key: 'Enter', shiftKey: false, nativeEvent: {}, preventDefault() {},
  });
  view = await settle(panel, 1);
  const notice = byClass(view, 'dshcb-notice');
  assert.ok(notice);
  assert.ok(containsText(notice, 'Available commands: /compact, /status, /help, /new'));

  find(view, element => element.type === 'textarea').props.onChange({ target: { value: '/usr/bin/env' } });
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-palette'), undefined);
  find(view, element => element.type === 'textarea').props.onKeyDown({
    key: 'Enter', shiftKey: false, nativeEvent: {}, preventDefault() {},
  });
  view = await settle(panel, 1);
  assert.ok(panel.calls.some(call => call.action === 'send' && call.body.text === '/usr/bin/env'));
});

test('history rows expose rename and archive actions that refresh the list', async () => {
  const threads = [{ id: 'thread-2', name: 'Old conversation', model: 'gpt-5-codex', updatedAt: 1_700_000_000 }];
  const panel = createPanel(action => {
    if (action === 'threads') return jsonResponse({ threads });
    return success;
  }, { translations: true });
  panel.update(connection);
  let view = panel.render();
  byText(view, 'History').props.onClick();
  view = await settle(panel, 1);
  byAria(view, 'More actions').props.onClick();
  view = panel.render();
  assert.ok(containsText(view, 'Rename'));
  assert.ok(containsText(view, 'Fork conversation'));
  assert.ok(containsText(view, 'Archive'));
  assert.ok(containsText(view, 'Delete'));

  byText(view, 'Rename').props.onClick();
  view = panel.render();
  const input = find(view, element => element.type === 'input'
    && String(element.props.className).includes('dshcb-thread-rename-input'));
  assert.ok(input);
  input.props.onChange({ target: { value: 'Renamed conversation' } });
  view = panel.render();
  byText(view, 'Save').props.onClick();
  view = await settle(panel, 1);
  const rename = panel.calls.find(call => call.action === 'rename');
  assert.deepEqual(rename.body, { threadId: 'thread-2', name: 'Renamed conversation' });
  assert.ok(panel.calls.filter(call => call.action === 'threads').length >= 2);

  byAria(view, 'More actions').props.onClick();
  view = panel.render();
  byText(view, 'Archive').props.onClick();
  await setImmediate();
  const archive = panel.calls.find(call => call.action === 'archive');
  assert.deepEqual(archive.body, { threadId: 'thread-2' });
});

test('history rows fork conversations and only allow deleting other sessions', async () => {
  const threads = [
    { id: 'thread-1', name: 'Current conversation', model: 'gpt-5-codex', updatedAt: 1_700_000_000 },
    { id: 'thread-2', name: 'Older conversation', model: 'gpt-5-codex', updatedAt: 1_700_000_000 },
  ];
  const panel = createPanel(action => {
    if (action === 'threads') return jsonResponse({ threads });
    return success;
  }, { translations: true });
  panel.update(connection);
  let view = panel.render();
  byText(view, 'History').props.onClick();
  view = await settle(panel, 1);

  // The current session cannot be deleted, so its menu has no Delete item.
  const rows = findAll(view, element => element.props?.className === 'dshcb-thread-row');
  assert.equal(rows.length, 2);
  const currentRow = rows.find(row => containsText(row, 'Current conversation'));
  byAria(currentRow, 'More actions').props.onClick();
  view = panel.render();
  assert.equal(containsText(byClass(view, 'dshcb-thread-menu'), 'Delete'), false);
  // The host rejects archiving the open conversation, so the action is hidden too.
  assert.equal(containsText(byClass(view, 'dshcb-thread-menu'), 'Archive'), false);

  byText(view, 'Fork conversation').props.onClick();
  view = await settle(panel, 1);
  assert.deepEqual(panel.calls.find(call => call.action === 'fork').body, { threadId: 'thread-1' });
  assert.equal(byClass(view, 'dshcb-drawer'), undefined);

  view = panel.render();
  byText(view, 'History').props.onClick();
  view = await settle(panel, 1);
  const secondRow = findAll(view, element => element.props?.className === 'dshcb-thread-row')
    .find(row => containsText(row, 'Older conversation'));
  byAria(secondRow, 'More actions').props.onClick();
  view = panel.render();
  assert.ok(containsText(byClass(view, 'dshcb-thread-menu'), 'Archive'));
  byText(view, 'Delete').props.onClick();
  view = panel.render();
  assert.ok(containsText(view, 'Delete this conversation?'));
  byText(view, 'Delete').props.onClick();
  await setImmediate();
  assert.deepEqual(panel.calls.find(call => call.action === 'delete').body, { threadId: 'thread-2' });
});

test('the drawer loads MCP servers with statuses and supports refresh', async () => {
  const servers = [
    { name: 'filesystem', runtimeStatus: 'ready', toolCount: 3 },
    { name: 'github', runtimeStatus: 'error', authStatus: 'missing', toolCount: 0 },
  ];
  const panel = createPanel(action => {
    if (action === 'mcp') return jsonResponse({ ok: true, servers });
    if (action === 'threads') return jsonResponse({ threads: [] });
    return success;
  }, { translations: true });
  panel.update(connection);
  let view = panel.render();
  byText(view, 'History').props.onClick();
  view = await settle(panel, 2);
  assert.ok(containsText(view, 'MCP servers'));
  const rows = findAll(view, element => element.props?.className === 'dshcb-mcp-row');
  assert.equal(rows.length, 2);
  assert.ok(containsText(view, 'filesystem'));
  assert.ok(containsText(view, '3 tools'));
  assert.ok(containsText(view, 'Ready'));
  assert.ok(containsText(view, 'Error'));
  assert.ok(containsText(view, 'Auth: missing'));
  assert.equal(panel.calls.filter(call => call.action === 'mcp').length, 1);

  byAria(view, 'Refresh MCP servers').props.onClick();
  view = await settle(panel, 1);
  assert.equal(panel.calls.filter(call => call.action === 'mcp').length, 2);
});

test('the MCP section shows an empty state when no servers are configured', async () => {
  const panel = createPanel(action => {
    if (action === 'mcp') return jsonResponse({ ok: true, servers: [] });
    if (action === 'threads') return jsonResponse({ threads: [] });
    return success;
  }, { translations: true });
  panel.update(connection);
  let view = panel.render();
  byText(view, 'History').props.onClick();
  view = await settle(panel, 2);
  assert.ok(containsText(view, 'No MCP servers are configured for this session.'));
  assert.equal(findAll(view, element => element.props?.className === 'dshcb-mcp-row').length, 0);
});

test('persisted image items without a data URL render a labelled placeholder', () => {
  const panel = createPanel();
  const items = [
    { id: 'image-old', kind: 'image', name: 'history.png', mime: 'image/png', size: 1536 },
    { id: 'image-old-size', kind: 'image', name: 'no-size.png', mime: 'image/png' },
  ];
  panel.update({ ...connection, items });
  const view = panel.render();
  const rendered = findAll(view, element => element.props?.item?.kind === 'image')
    .map(element => element.type(element.props));
  // No broken <img src=undefined>: only placeholder chips.
  assert.equal(findAll(rendered, element => element.type === 'img').length, 0);
  assert.equal(findAll(rendered, element => element.props?.className === 'dshcb-image-placeholder').length, 2);
  assert.ok(containsText(rendered, 'history.png'));
  assert.ok(containsText(rendered, '2 KB'));
  assert.ok(containsText(rendered, 'no-size.png'));
});

test('clicking an image opens an inline lightbox that closes on button, backdrop, and reconnect', async () => {
  const panel = createPanel(action => action === 'send'
    ? jsonResponse({
      ok: true,
      images: [{ id: 'img-1', name: 'shot.png', mime: 'image/png', size: 2048, preview: 'data:image/png;base64,SENT' }],
    })
    : success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  find(view, element => element.type === 'textarea').props.onChange({ target: { value: 'with image' } });
  view = panel.render();
  submitMessage(view);
  view = await settle(panel, 1);
  panel.update({
    ...connection,
    items: [{ id: 'img-1', kind: 'image', name: 'shot.png', mime: 'image/png', size: 2048 }],
  });
  view = panel.render();

  const openImageButton = current => {
    const imageElement = find(current, element => element.props?.item?.id === 'img-1');
    const imageTree = imageElement.type(imageElement.props);
    return find(imageTree, element => element.type === 'button'
      && element.props.className === 'dshcb-image-open');
  };
  openImageButton(view).props.onClick();
  view = panel.render();
  const lightbox = byClass(view, 'dshcb-lightbox');
  assert.ok(lightbox);
  const big = find(lightbox, element => element.type === 'img' && element.props.className === 'dshcb-lightbox-image');
  assert.equal(big.props.src, 'data:image/png;base64,SENT');

  byAria(view, 'Close').props.onClick();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-lightbox'), undefined);

  openImageButton(view).props.onClick();
  view = panel.render();
  byClass(view, 'dshcb-lightbox').props.onClick();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-lightbox'), undefined);

  // Dropping the link closes the lightbox instead of floating over the reconnect banner.
  openImageButton(view).props.onClick();
  view = panel.render();
  assert.ok(byClass(view, 'dshcb-lightbox'));
  panel.update({
    status: 'reconnecting', connectionId: null, items: [], reconnect: { attempt: 1, maxAttempts: 5, delayMs: 1000 },
    binding: connection.binding,
  });
  view = await settle(panel, 1);
  assert.equal(byClass(view, 'dshcb-lightbox'), undefined);
});

test('image previews keep only the latest eight entries', async () => {
  const images = Array.from({ length: 9 }, (_, index) => ({
    id: 'p' + (index + 1), name: 'img-' + (index + 1) + '.png', mime: 'image/png', size: 1024,
    preview: 'data:image/png;base64,P' + (index + 1),
  }));
  const panel = createPanel(action => action === 'send' ? jsonResponse({ ok: true, images }) : success,
    { translations: true });
  panel.update(connection);
  let view = panel.render();
  find(view, element => element.type === 'textarea').props.onChange({ target: { value: 'nine images' } });
  view = panel.render();
  submitMessage(view);
  view = await settle(panel, 1);
  panel.update({
    ...connection,
    items: images.map(entry => ({ id: entry.id, kind: 'image', name: entry.name, mime: 'image/png', size: entry.size })),
  });
  view = panel.render();
  const rendered = findAll(view, element => element.props?.item?.kind === 'image')
    .map(element => element.type(element.props));
  assert.equal(findAll(rendered, element => element.type === 'img').length, 8);
  assert.equal(findAll(rendered, element => element.props?.className === 'dshcb-image-placeholder').length, 1);
  // The oldest preview is the one that was dropped.
  assert.ok(containsText(rendered, 'img-1.png'));
  assert.equal(containsText(rendered, 'img-2.png'), false);
});

test('host error codes have localized copy and unknown codes fall back to the host detail', async () => {
  const panel = createPanel(() => success, { translations: true });
  const dictionaries = panel.locales['dsh-codex-bridge'];
  const hostCodes = [
    'already_connected', 'approval_expired', 'approval_unsupported', 'canceled', 'codex_error',
    'compact_failed', 'connect_failed', 'fork_failed', 'image_invalid', 'image_too_large',
    'inactive_turn', 'invalid_arguments', 'invalid_command', 'invalid_command_directory',
    'invalid_command_timeout', 'invalid_effort', 'invalid_message', 'invalid_model',
    'invalid_native_port', 'invalid_path', 'invalid_policy', 'invalid_request', 'invalid_rpc',
    'invalid_sandbox', 'invalid_ssh_alias', 'invalid_test_directory', 'invalid_text', 'invalid_thread',
    'invalid_transport', 'invalid_turn', 'invalid_workspace', 'mcp_failed', 'native_new_conversation',
    'native_ssh_config_failed', 'native_ssh_forward_conflict', 'native_ssh_forward_failed',
    'native_unavailable', 'not_connected', 'probe_failed', 'probe_unavailable', 'rpc_backpressure',
    'rpc_frame_too_large', 'rpc_timeout', 'sandbox_unavailable', 'shutdown_failed', 'ssh_disconnected',
    'ssh_failed', 'state_invalid', 'storage_failed', 'tool_limit', 'turn_busy', 'unavailable',
    'unknown_test_preset', 'unknown_tool', 'unsupported_request', 'reconnect_failed', 'operation_failed',
  ];
  for (const code of hostCodes) {
    if (code === 'operation_failed') continue;
    assert.ok(dictionaries.en[code], 'en ' + code);
    assert.ok(dictionaries.zh[code], 'zh ' + code);
  }

  panel.update({ ...connection, error: { code: 'invalid_thread', detail: 'raw host detail' } });
  let view = panel.render();
  assert.ok(containsText(view, 'That conversation is no longer available.'));
  assert.equal(containsText(view, 'raw host detail'), false);

  panel.update({ ...connection, error: { code: 'some_future_code', detail: 'raw host detail' } });
  view = panel.render();
  assert.ok(containsText(view, 'raw host detail'));
});

test('image and notice feed items render without touching the host', () => {
  const panel = createPanel();
  const items = [
    { id: 'image-1', kind: 'image', name: 'screenshot.png', mime: 'image/png', size: 1234, url: 'data:image/png;base64,BBBB' },
    { id: 'notice-1', kind: 'notice', text: 'The context has been compacted.' },
  ];
  panel.update({ ...connection, items });
  const view = panel.render();
  const imageElement = find(view, element => element.props?.item?.kind === 'image');
  assert.ok(imageElement);
  const imageTree = imageElement.type(imageElement.props);
  assert.equal(find(imageTree, element => element.type === 'img').props.src, 'data:image/png;base64,BBBB');
  const noticeElement = find(view, element => element.props?.item?.kind === 'notice');
  assert.ok(noticeElement);
  assert.ok(containsText(noticeElement.type(noticeElement.props), 'The context has been compacted.'));
});

test('connects the last configuration automatically when the panel opens', async () => {
  const panel = createPanel(() => success);
  panel.update({
    status: 'disconnected', connectionId: null, items: [],
    binding: { alias: 'codex-vps', workspace: '/project', native: false },
    settings: {
      connections: [{
        alias: 'codex-vps', workspace: '/project', native: false,
        approvalPolicy: 'on-request', sandbox: 'read-only', model: 'gpt-6.2-astra', effort: 'high',
      }],
    },
  });
  await settle(panel, 2);
  const calls = panel.calls.filter(entry => entry.action === 'connect');
  assert.equal(calls.length, 1, 'only one automatic attempt per panel mount');
  assert.equal(calls[0].body.alias, 'codex-vps');
  assert.equal(calls[0].body.workspace, '/project');
  assert.equal(calls[0].body.native, false);
  assert.equal(calls[0].body.approvalPolicy, 'on-request');
  assert.equal(calls[0].body.sandbox, 'read-only');
  assert.equal(calls[0].body.model, 'gpt-6.2-astra');
  assert.equal(calls[0].body.effort, 'high');
  // Further snapshots must not start another connection attempt.
  panel.update(connection);
  await settle(panel, 1);
  assert.equal(panel.calls.filter(entry => entry.action === 'connect').length, 1);
});

test('falls back to the most recent saved connection when no binding is restored', async () => {
  const panel = createPanel(() => success);
  panel.update({
    status: 'disconnected', connectionId: null, binding: null, items: [],
    settings: {
      connections: [
        { alias: 'mini', workspace: '/srv/mini', native: true, approvalPolicy: 'never', sandbox: 'workspace-write' },
        { alias: 'codex-vps', workspace: '/project', native: false },
      ],
    },
  });
  await settle(panel, 2);
  const calls = panel.calls.filter(entry => entry.action === 'connect');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.alias, 'mini');
  assert.equal(calls[0].body.workspace, '/srv/mini');
  assert.equal(calls[0].body.native, true);
});

test('keeps the setup card when there is no saved configuration', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({ status: 'disconnected', connectionId: null, binding: null, items: [], settings: { connections: [] } });
  const view = await settle(panel, 2);
  assert.equal(panel.calls.filter(entry => entry.action === 'connect').length, 0);
  assert.ok(byText(view, 'Connect'));
});

test('shows the Codex error detail next to the friendly summary', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    status: 'disconnected', connectionId: null, binding: null, items: [], settings: { connections: [] },
    error: { code: 'codex_error', detail: 'no rollout found for thread id 01a24f4b' },
  });
  const view = await settle(panel, 1);
  const text = [];
  const walk = tree => {
    if (typeof tree === 'string') { text.push(tree); return; }
    if (Array.isArray(tree)) { tree.forEach(walk); return; }
    if (tree && typeof tree === 'object') walk(tree.children);
  };
  walk(view);
  const joined = text.join(' ');
  assert.ok(joined.includes('Codex reported an error.'), 'keeps the friendly summary');
  assert.ok(joined.includes('no rollout found for thread id 01a24f4b'), 'surfaces the host detail');
});

test('assistant messages render safe Markdown blocks and inline formatting', () => {
  const panel = createPanel();
  const text = [
    '# Heading one',
    '',
    'Hello **bold** and *italic* and `inline code`.',
    '',
    '- first item',
    '- second item',
    '',
    '1. ordered one',
    '2. ordered two',
    '',
    '> quoted line',
    '',
    '[site](https://example.com/docs)',
    '',
    '[bad](javascript:alert(1))',
    '[data](data:text/html,hi)',
    '[vb](vbscript:msgbox(1))',
    '[caps](JAVASCRIPT:alert(1))',
    '[space]( javascript:alert(1))',
    '[relative](//evil.example/path)',
    '',
    '<img src=x onerror=alert(1)>',
    '',
    '```js',
    'const value = 1;',
    '```',
  ].join('\n');
  panel.update({ ...connection, items: [{ id: 'a1', kind: 'assistant', text }] });
  const view = panel.render();
  const row = find(view, element => element.props?.item?.id === 'a1');
  assert.ok(row);
  const tree = row.type(row.props);
  const md = find(tree, element => element.props?.className === 'dshcb-md');
  assert.ok(md);
  assert.equal(md.props['data-streaming'], 'false');
  assert.ok(containsText(tree, 'Heading one'));
  assert.ok(find(tree, element => element.props?.className === 'dshcb-md-heading'
    && element.props['data-level'] === '1'));
  assert.ok(find(tree, element => element.type === 'strong'));
  assert.ok(find(tree, element => element.type === 'em'));
  assert.ok(find(tree, element => element.type === 'code' && element.children.includes('inline code')));
  assert.equal(findAll(tree, element => element.type === 'li').length, 4);
  assert.ok(find(tree, element => element.type === 'blockquote'));
  const pre = find(tree, element => element.props?.className === 'dshcb-md-pre');
  assert.ok(pre);
  assert.ok(containsText(pre, 'const value = 1;'));
  const anchored = findAll(tree, element => element.type === 'a');
  assert.equal(anchored.length, 1);
  assert.equal(anchored[0].props.href, 'https://example.com/docs');
  assert.equal(anchored[0].props.rel, 'noreferrer noopener');
  // Unsafe schemes stay inert text and never become links.
  assert.equal(findAll(tree, element => element.type === 'a'
    && /^(javascript|data|vbscript|\/\/)/iu.test(String(element.props.href))).length, 0);
  // Raw HTML and unsupported image syntax are rendered as inert text.
  assert.ok(containsText(tree, '<img src=x onerror=alert(1)>'));
  assert.ok(containsText(tree, 'bad'));
  assert.ok(containsText(tree, 'relative'));
});

test('reasoning streams expanded and the latest finished block stays expanded until collapsed', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    items: [{ id: 'r1', kind: 'reasoning', status: 'running', text: 'Reading the project first.' }],
  });
  let view = await settle(panel, 1);
  let row = find(view, element => element.props?.item?.id === 'r1');
  let tree = row.type(row.props);
  assert.equal(tree.props['data-running'], 'true');
  assert.equal(tree.props.open, true);
  assert.ok(containsText(tree, 'Thinking…'));
  assert.ok(find(tree, element => element.props?.className === 'dshcb-shimmer'));

  panel.update({
    ...connection,
    items: [{ id: 'r1', kind: 'reasoning', status: 'completed', text: 'Reading the project first.' }],
  });
  view = await settle(panel, 1);
  row = find(view, element => element.props?.item?.id === 'r1');
  tree = row.type(row.props);
  assert.equal(tree.props['data-running'], 'false');
  assert.equal(tree.props.open, true);
  assert.ok(containsText(tree, 'Thought for 1s'));
  assert.ok(containsText(tree, 'Reading the project first.'));

  // Clicking the summary collapses it again.
  find(tree, element => element.type === 'summary').props.onClick({ preventDefault() {} });
  view = panel.render();
  row = find(view, element => element.props?.item?.id === 'r1');
  tree = row.type(row.props);
  assert.equal(tree.props.open, undefined);
});

test('the panel shows a thinking placeholder until the assistant starts streaming', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({ ...connection, busy: true, items: [{ id: 'u1', kind: 'user', text: 'hello' }] });
  let view = await settle(panel, 1);
  const waiting = byClass(view, 'dshcb-waiting');
  assert.ok(waiting);
  assert.ok(containsText(waiting, 'Codex is thinking…'));
  assert.ok(findAll(waiting, element => element.props?.className === 'dshcb-shimmer-line').length >= 2);

  panel.update({
    ...connection, busy: true,
    items: [{ id: 'u1', kind: 'user', text: 'hello' }, { id: 'a1', kind: 'assistant', text: 'Hel' }],
  });
  view = await settle(panel, 1);
  assert.equal(byClass(view, 'dshcb-waiting'), undefined);
  let row = find(view, element => element.props?.item?.id === 'a1');
  let tree = row.type(row.props);
  assert.equal(find(tree, element => element.props?.className === 'dshcb-md').props['data-streaming'], 'true');

  panel.update({
    ...connection, busy: false,
    items: [{ id: 'u1', kind: 'user', text: 'hello' }, { id: 'a1', kind: 'assistant', text: 'Hello there' }],
  });
  view = await settle(panel, 1);
  row = find(view, element => element.props?.item?.id === 'a1');
  tree = row.type(row.props);
  assert.equal(find(tree, element => element.props?.className === 'dshcb-md').props['data-streaming'], 'false');
});

test('auto-approve lives in the approval dropdown and persists through prefs', async () => {
  const panel = createPanel((action, body) => (action === 'prefs'
    ? jsonResponse({
      ok: true,
      approvalPolicy: typeof body.approvalPolicy === 'string' ? body.approvalPolicy : null,
      sandbox: null,
      autoApprove: body.autoApprove ?? false,
    })
    : success), { translations: true });
  panel.update({
    status: 'disconnected', connectionId: null, binding: null, items: [],
    settings: { connections: [], autoApprove: false },
  });
  let view = await settle(panel, 1);
  const approvalSelect = () => find(view, element => element.type === 'select' && element.props['aria-label'] === 'Approval');
  const choose = async value => {
    approvalSelect().props.onChange({ target: { value } });
    view = panel.render();
  };
  const prefsCalls = () => panel.calls.filter(call => call.action === 'prefs');

  // The setup card exposes the same merged dropdown.
  assert.deepEqual(findAll(approvalSelect(), element => element.type === 'option').map(option => option.props.value), ['ask', 'auto']);
  assert.equal(approvalSelect().props.value, 'ask');

  await choose('auto');
  assert.ok(containsText(view, 'Auto-approve every local command?'));
  assert.ok(containsText(view, 'including writing or deleting files and network operations'));
  byText(view, 'Cancel').props.onClick();
  view = panel.render();
  assert.equal(prefsCalls().length, 0);

  await choose('auto');
  byText(view, 'Enable auto-approve').props.onClick();
  view = await settle(panel, 1);
  assert.deepEqual(prefsCalls().find(call => call.body.autoApprove === true).body, { autoApprove: true });
  assert.equal(approvalSelect().props.value, 'auto');
  assert.ok(containsText(view, 'Auto-approve enabled'));

  // Turning it off is immediate and skips the danger confirmation.
  await choose('ask');
  view = await settle(panel, 1);
  assert.deepEqual(prefsCalls().at(-1).body, { autoApprove: false });
  assert.equal(approvalSelect().props.value, 'ask');

  // Connected plain panels list the approval policies and the auto entry in one dropdown.
  const plain = createPanel((action, body) => (action === 'prefs'
    ? jsonResponse({
      ok: true,
      approvalPolicy: typeof body.approvalPolicy === 'string' ? body.approvalPolicy : 'untrusted',
      sandbox: null,
      autoApprove: body.autoApprove ?? true,
    })
    : success), { translations: true });
  plain.update({ ...connection, busy: false, settings: { connections: [], autoApprove: true } });
  view = await settle(plain, 2);
  const plainSelect = () => find(view, element => element.type === 'select' && element.props['aria-label'] === 'Approval');
  assert.equal(plainSelect().props.value, 'auto');
  assert.deepEqual(findAll(plainSelect(), element => element.type === 'option').map(option => option.props.value),
    ['untrusted', 'on-request', 'never', 'auto']);
  plainSelect().props.onChange({ target: { value: 'on-request' } });
  view = await settle(plain, 2);
  assert.deepEqual(plain.calls.filter(call => call.action === 'prefs').at(-1).body, { approvalPolicy: 'on-request', autoApprove: false });
  assert.equal(plainSelect().props.value, 'on-request');
  assert.equal(plainSelect().props.disabled, false);

  // The host allows changing auto-approve mid-turn, so the dropdown stays enabled while busy.
  const busy = createPanel((action, body) => (action === 'prefs'
    ? jsonResponse({ ok: true, approvalPolicy: 'untrusted', sandbox: null, autoApprove: body.autoApprove ?? false })
    : success), { translations: true });
  busy.update({ ...connection, busy: true, items: [], settings: { connections: [], autoApprove: true } });
  view = await settle(busy, 2);
  const busySelect = () => find(view, element => element.type === 'select' && element.props['aria-label'] === 'Approval');
  assert.equal(busySelect().props.value, 'auto');
  assert.equal(busySelect().props.disabled, false);
  busySelect().props.onChange({ target: { value: 'ask' } });
  view = await settle(busy, 2);
  // Connected plain panels fall back to the approval policy once auto-approve is off.
  assert.equal(busySelect().props.value, 'untrusted');
  assert.deepEqual(busy.calls.filter(call => call.action === 'prefs').at(-1).body, { autoApprove: false });

  // A host rejection rolls the optimistic choice back and surfaces the error.
  const failing = createPanel(() => jsonResponse({ code: 'storage_failed' }, false), { translations: true });
  failing.update({
    status: 'disconnected', connectionId: null, binding: null, items: [],
    settings: { connections: [], autoApprove: false },
  });
  view = await settle(failing, 1);
  approvalSelect().props.onChange({ target: { value: 'auto' } });
  view = failing.render();
  byText(view, 'Enable auto-approve').props.onClick();
  view = await settle(failing, 1);
  assert.equal(approvalSelect().props.value, 'ask');
  assert.ok(containsText(view, 'The connection state could not be saved.'));
});

test('new connections default to native Codex tools', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({ status: 'disconnected', connectionId: null, binding: null, items: [] });
  let view = await settle(panel, 1);
  const nativeBox = () => find(view, element => element.type === 'input' && element.props.type === 'checkbox');
  const field = placeholder => find(view, element => element.type === 'input' && element.props.placeholder === placeholder);
  assert.equal(nativeBox().props.checked, true, 'new profiles start with native tools selected');
  field('codex-vps').props.onChange({ target: { value: 'codex-vps' } });
  field('/path/to/project').props.onChange({ target: { value: '/project' } });
  view = panel.render();
  find(view, element => element.type === 'form').props.onSubmit({ preventDefault() {} });
  await settle(panel, 1);
  assert.equal(panel.calls.filter(call => call.action === 'connect').at(-1).body.native, true);

  const compat = createPanel(() => success, { translations: true });
  compat.update({ status: 'disconnected', connectionId: null, binding: null, items: [] });
  view = await settle(compat, 1);
  const compatBox = find(view, element => element.type === 'input' && element.props.type === 'checkbox');
  compatBox.props.onChange({ target: { checked: false } });
  view = compat.render();
  find(view, element => element.type === 'input' && element.props.placeholder === 'codex-vps')
    .props.onChange({ target: { value: 'codex-vps' } });
  find(view, element => element.type === 'input' && element.props.placeholder === '/path/to/project')
    .props.onChange({ target: { value: '/project' } });
  view = compat.render();
  find(view, element => element.type === 'form').props.onSubmit({ preventDefault() {} });
  await settle(compat, 1);
  assert.equal(compat.calls.filter(call => call.action === 'connect').at(-1).body.native, false);
});

test('a retrying codex error never becomes a sticky banner', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection, busy: true,
    error: { code: 'codex_error', detail: 'Reconnecting... 5/5', willRetry: true },
  });
  let view = await settle(panel, 1);
  assert.equal(byClass(view, 'dshcb-error'), undefined);

  panel.update({ ...connection, busy: true, error: { code: 'codex_error', detail: 'fatal problem' } });
  view = await settle(panel, 1);
  assert.ok(containsText(byClass(view, 'dshcb-error'), 'fatal problem'));
});

test('finished command details stay collapsed until expanded', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    items: [{
      id: 't1', kind: 'tool', name: 'native_command', status: 'completed', command: 'npm test',
      output: JSON.stringify({ stdout: 'ok', exitCode: 0 }),
    }],
  });
  let view = await settle(panel, 1);
  const finished = find(view, element => element.props?.item?.id === 't1');
  assert.equal(byClass(finished.type(finished.props), 'dshcb-tool-details').props.open, undefined);

  panel.update({
    ...connection,
    items: [{ id: 't2', kind: 'tool', name: 'native_command', status: 'running', command: 'npm test' }],
  });
  view = await settle(panel, 1);
  const running = find(view, element => element.props?.item?.id === 't2');
  assert.equal(byClass(running.type(running.props), 'dshcb-tool-details').props.open, true);
});

test('web-search cards show the query and explain missing result text', () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    items: [{ id: 's1', kind: 'tool', name: 'web_search', status: 'completed', command: 'codex app-server reasoning' }],
  });
  const view = panel.render();
  const card = find(view, element => element.props?.item?.id === 's1');
  const rendered = card.type(card.props);
  assert.ok(containsText(rendered, 'Search query'));
  assert.ok(containsText(rendered, 'Results go into the model context'));
  assert.ok(byClass(rendered, 'dshcb-tool-hint'));
});

test('a hidden-reasoning notice renders the reasoning token count', () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    items: [{ id: 'n1', kind: 'notice', notice: 'reasoning_hidden', code: 'reasoning_hidden', text: '37' }],
  });
  const view = panel.render();
  const node = find(view, element => element.props?.item?.id === 'n1');
  const rendered = node.type(node.props);
  assert.ok(containsText(rendered, '37'));
  assert.ok(containsText(rendered, 'does not stream a reasoning summary'));
});

test('tool cards show approval actions and the auto-approved badge', () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    items: [
      {
        id: 't1', kind: 'tool', name: 'native_command', status: 'approval', command: 'rm -rf build',
        autoApproved: true,
      },
      {
        id: 't2', kind: 'tool', name: 'local_run_command', status: 'approval', command: 'npm test',
      },
    ],
  });
  const view = panel.render();
  const autoTree = find(view, element => element.props?.item?.id === 't1').type(
    find(view, element => element.props?.item?.id === 't1').props,
  );
  assert.ok(containsText(autoTree, 'Auto-approved'));
  const pendingElement = find(view, element => element.props?.item?.id === 't2');
  const pendingTree = pendingElement.type(pendingElement.props);
  assert.equal(containsText(pendingTree, 'Auto-approved'), false);
  assert.ok(containsText(pendingTree, 'Allow'));
  assert.ok(containsText(pendingTree, 'Decline'));
});


test('composer sends on Enter, ignores Shift+Enter and IME, and shows Stop only for an empty busy composer', async () => {
  const panel = createPanel(action => (action === 'send' || action === 'stop')
    ? jsonResponse({ ok: true }) : success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  assert.equal(composerTextarea(view).props.placeholder,
    'Ask Codex anything. Type @ to use plugins or mention files.');
  assert.ok(byAria(view, 'Send'));
  assert.equal(byAria(view, 'Stop turn'), undefined);

  // Empty input never sends.
  submitMessage(view);
  view = await settle(panel, 1);
  assert.equal(panel.requests.includes('send'), false);

  // Shift+Enter and IME composition keep the draft; Shift+Enter must not preventDefault.
  typeIntoComposer(view, 'Line one');
  view = panel.render();
  let prevented = false;
  pressComposerKey(view, {
    key: 'Enter', shiftKey: true, preventDefault: () => { prevented = true; },
  });
  assert.equal(prevented, false);
  pressComposerKey(view, { key: 'Enter', nativeEvent: { isComposing: true } });
  pressComposerKey(view, { key: 'Enter', isComposing: true });
  pressComposerKey(view, { key: 'Enter', keyCode: 229 });
  view = await settle(panel, 1);
  assert.equal(panel.requests.includes('send'), false);
  assert.equal(composerTextarea(view).props.value, 'Line one');

  // Cmd/Ctrl+Enter sends too.
  pressComposerKey(view, { key: 'Enter', metaKey: true });
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'send').map(call => call.body.text), ['Line one']);
  assert.equal(composerTextarea(view).props.value, '');

  // Busy with an empty composer swaps the round Send for a square Stop.
  panel.update({ ...connection, busy: true });
  view = panel.render();
  assert.equal(byAria(view, 'Send'), undefined);
  byAria(view, 'Stop turn').props.onClick();
  view = await settle(panel, 1);
  assert.ok(panel.requests.includes('stop'));
});

test('busy submissions queue with a chip, flush exactly once when the turn ends, and can be canceled', async () => {
  const panel = createPanel(action => action === 'send' ? jsonResponse({ ok: true }) : success,
    { translations: true });
  panel.update({ ...connection, busy: true });
  let view = panel.render();
  typeIntoComposer(view, 'Queue me');
  view = panel.render();
  assert.ok(byAria(view, 'Send'));
  submitMessage(view);
  view = panel.render();
  assert.equal(panel.requests.includes('send'), false);
  assert.ok(byClass(view, 'dshcb-queue-chip'));
  assert.ok(containsText(view, 'Queued'));
  assert.equal(composerTextarea(view).props.value, '');

  // Finishing the turn sends the queued message exactly once.
  panel.update({ ...connection, busy: false });
  view = await settle(panel, 2);
  assert.equal(panel.calls.filter(call => call.action === 'send').length, 1);
  assert.equal(panel.calls.find(call => call.action === 'send').body.text, 'Queue me');
  assert.equal(byClass(view, 'dshcb-queue-chip'), undefined);

  // Cancel removes a staged follow-up before it can flush.
  panel.update({ ...connection, busy: true });
  view = panel.render();
  typeIntoComposer(view, 'Never mind');
  view = panel.render();
  submitMessage(view);
  view = panel.render();
  byAria(view, 'Remove queued message').props.onClick();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-queue-chip'), undefined);
  panel.update({ ...connection, busy: false });
  await settle(panel, 2);
  assert.equal(panel.calls.filter(call => call.action === 'send').length, 1);
});

test('steering adds the message to the running turn instead of stopping it', async () => {
  const panel = createPanel(action => (action === 'steer' || action === 'send')
    ? jsonResponse({ ok: true }) : success, { translations: true });
  panel.update({ ...connection, busy: true, capabilities: { steer: true } });
  let view = panel.render();
  assert.equal(byAria(view, 'Follow-up mode').props['aria-pressed'], 'false');
  byAria(view, 'Follow-up mode').props.onClick();
  view = panel.render();
  assert.equal(byAria(view, 'Follow-up mode').props['aria-pressed'], 'true');

  typeIntoComposer(view, 'Steer this');
  view = panel.render();
  submitMessage(view);
  view = await settle(panel, 2);
  const steer = panel.calls.find(call => call.action === 'steer');
  assert.ok(steer, 'the hand gesture calls the steer action');
  assert.deepEqual(steer.body, { text: 'Steer this' });
  // No stop-then-queue dance: the turn keeps running and nothing is queued or re-sent.
  assert.equal(panel.requests.includes('stop'), false);
  assert.equal(panel.requests.includes('send'), false);
  assert.equal(byClass(view, 'dshcb-queue-chip'), undefined);
  assert.equal(composerTextarea(view).props.value, '');

  panel.update({ ...connection, busy: false, capabilities: { steer: true } });
  view = await settle(panel, 2);
  assert.equal(panel.calls.filter(call => call.action === 'send').length, 0);
  // The gesture only lives while a turn is running, and resets to queue afterwards.
  assert.equal(byAria(view, 'Follow-up mode'), undefined);
});

test('@ mention suggestions load from the host and insert files, directories, and plugins', async () => {
  const entries = [
    { path: 'src/app.ts', kind: 'file' },
    { path: 'src/components', kind: 'dir' },
    { path: 'docs/My File.md', kind: 'file' },
  ];
  const panel = createPanel(action => action === 'mentions'
    ? jsonResponse({ ok: true, entries, plugins: [{ name: 'git', kind: 'plugin', detail: '12 tools' }] })
    : success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  typeIntoComposer(view, '@src');
  view = panel.render();
  // The popup opens immediately in its loading state; the host call is debounced.
  assert.equal(panel.calls.some(call => call.action === 'mentions'), false);
  assert.ok(byClass(view, 'dshcb-mention'));
  panel.flushTimers();
  view = await settle(panel, 2);
  assert.ok(panel.calls.some(call => call.action === 'mentions' && call.body.query === 'src'));
  assert.ok(byClass(view, 'dshcb-mention'));
  assert.ok(containsText(view, 'src/app.ts'));
  assert.ok(containsText(view, '12 tools'));
  assert.ok(containsText(view, 'Files and directories'));
  assert.ok(containsText(view, 'Plugins'));

  // Enter replaces the @query token with the selected relative path.
  pressComposerKey(view, { key: 'Enter' });
  view = panel.render();
  assert.equal(composerTextarea(view).props.value, '@src/app.ts ');
  assert.equal(byClass(view, 'dshcb-mention'), undefined);
  assert.equal(panel.requests.includes('send'), false);

  // Arrow keys move between sections: directories keep a trailing slash.
  typeIntoComposer(view, '@comp');
  view = panel.render();
  panel.flushTimers();
  view = await settle(panel, 2);
  pressComposerKey(view, { key: 'ArrowDown' });
  view = panel.render();
  pressComposerKey(view, { key: 'Enter' });
  view = panel.render();
  assert.equal(composerTextarea(view).props.value, '@src/components/ ');

  // Inserting a plugin writes @name.
  typeIntoComposer(view, '@git');
  view = panel.render();
  panel.flushTimers();
  view = await settle(panel, 2);
  const pluginOption = find(view, element => element.props?.role === 'option'
    && containsText(element, '12 tools'));
  assert.ok(pluginOption);
  pluginOption.props.onClick();
  view = panel.render();
  assert.equal(composerTextarea(view).props.value, '@git ');

  // Paths with spaces are quoted.
  typeIntoComposer(view, '@My');
  view = panel.render();
  panel.flushTimers();
  view = await settle(panel, 2);
  pressComposerKey(view, { key: 'ArrowDown' });
  view = panel.render();
  pressComposerKey(view, { key: 'ArrowDown' });
  view = panel.render();
  pressComposerKey(view, { key: 'Enter' });
  view = panel.render();
  assert.equal(composerTextarea(view).props.value, '@"docs/My File.md" ');

  // Escape dismisses the popup, and an empty result set has its own copy.
  typeIntoComposer(view, '@');
  view = panel.render();
  panel.flushTimers();
  view = await settle(panel, 2);
  assert.ok(byClass(view, 'dshcb-mention'));
  pressComposerKey(view, { key: 'Escape' });
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-mention'), undefined);

  const empty = createPanel(action => action === 'mentions'
    ? jsonResponse({ ok: true, entries: [], plugins: [] }) : success, { translations: true });
  empty.update(connection);
  let emptyView = empty.render();
  typeIntoComposer(emptyView, '@zzz');
  emptyView = empty.render();
  empty.flushTimers();
  emptyView = await settle(empty, 2);
  assert.ok(containsText(emptyView, 'No matching files or plugins.'));
});

test('mention load failures show an error without blocking the composer', async () => {
  const panel = createPanel(action => action === 'mentions'
    ? jsonResponse({ code: 'operation_failed', detail: 'nope' }, false) : success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  typeIntoComposer(view, '@src');
  view = panel.render();
  panel.flushTimers();
  view = await settle(panel, 2);
  assert.ok(containsText(view, 'Could not load suggestions. Keep typing or send anyway.'));
  assert.ok(byAria(view, 'Send'));
});

test('the composer model chip shows the active model and changes model and effort', async () => {
  const panel = createPanel(action => action === 'model' ? jsonResponse({ ok: true }) : success,
    { translations: true });
  const snapshot = {
    ...connection,
    binding: { ...connection.binding, model: 'gpt-6.1', effort: 'high' },
    models: [
      { id: 'gpt-6.1', displayName: '6.1 Sol', description: 'Balanced', defaultEffort: 'high',
        efforts: [{ id: 'low', description: 'Fast' }, { id: 'high', description: 'Deep' }] },
      { id: 'other', displayName: 'Other model', efforts: [{ id: 'low' }] },
    ],
  };
  panel.update(snapshot);
  let view = panel.render();
  const chip = byAria(view, 'Model and effort');
  assert.ok(containsText(chip, '6.1 Sol'));
  assert.ok(containsText(chip, 'High'));
  chip.props.onClick();
  view = panel.render();
  const other = find(view, element => element.props?.role === 'menuitemradio'
    && containsText(element, 'Other model'));
  assert.ok(other);
  other.props.onClick();
  view = await settle(panel, 1);
  let call = panel.calls.find(entry => entry.action === 'model');
  assert.deepEqual(call.body, { model: 'other', effort: 'low' });

  byAria(view, 'Model and effort').props.onClick();
  view = panel.render();
  const deep = find(view, element => element.props?.role === 'menuitemradio'
    && containsText(element, 'Deep'));
  deep.props.onClick();
  view = await settle(panel, 1);
  call = [...panel.calls].reverse().find(entry => entry.action === 'model');
  assert.deepEqual(call.body, { model: 'gpt-6.1', effort: 'high' });
});

test('the toolbar delegates model and effort to the composer chip', () => {
  const panel = createPanel(undefined, { translations: true });
  panel.update(connection);
  const view = panel.render();
  assert.equal(find(view, element => element.type === 'select'
    && element.props['aria-label'] === 'Model'), undefined);
  assert.equal(find(view, element => element.type === 'select'
    && element.props['aria-label'] === 'Reasoning'), undefined);
  assert.ok(find(view, element => element.type === 'select'
    && element.props['aria-label'] === 'Approval'));
  assert.ok(find(view, element => element.type === 'select'
    && element.props['aria-label'] === 'Sandbox'));
  assert.ok(byAria(view, 'Model and effort'));
});

test('composer drafts are stored per conversation and cleared after sending', async () => {
  const panel = createPanel(action => action === 'send' ? jsonResponse({ ok: true }) : success);
  panel.update(connection);
  let view = panel.render();
  typeIntoComposer(view, 'thread one draft');
  const stored = [...panel.storage.entries()].find(([key]) => key.includes('thread-1'));
  assert.ok(stored);
  assert.equal(stored[1], 'thread one draft');

  panel.update({ ...connection, binding: { ...connection.binding, threadId: 'thread-2' } });
  panel.render();
  view = panel.render();
  assert.equal(composerTextarea(view).props.value, '');
  panel.update(connection);
  panel.render();
  view = panel.render();
  assert.equal(composerTextarea(view).props.value, 'thread one draft');

  view = panel.render();
  submitMessage(view);
  view = await settle(panel, 2);
  assert.equal(composerTextarea(view).props.value, '');
  assert.equal([...panel.storage.keys()].some(key => key.includes('thread-1')), false);
});

test('a failed send restores the draft instead of losing it', async () => {
  const panel = createPanel(action => action === 'send'
    ? jsonResponse({ ok: false, code: 'operation_failed', detail: 'send exploded' }, false)
    : success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  typeIntoComposer(view, 'Do not lose me');
  view = panel.render();
  submitMessage(view);
  view = await settle(panel, 2);
  assert.equal(composerTextarea(view).props.value, 'Do not lose me');
  assert.ok(containsText(view, 'send exploded'));
});

test('a failed queued follow-up keeps its place and retries before the next item', async () => {
  let sendAttempts = 0;
  const panel = createPanel(action => {
    if (action !== 'send') return success;
    sendAttempts += 1;
    if (sendAttempts === 1) {
      return jsonResponse({ ok: false, code: 'turn_failed', detail: 'first attempt exploded' }, false);
    }
    return jsonResponse({ ok: true });
  }, { translations: true });
  panel.update({ ...connection, busy: true });
  let view = panel.render();
  typeIntoComposer(view, 'First');
  view = panel.render();
  submitMessage(view);
  view = panel.render();
  typeIntoComposer(view, 'Second');
  view = panel.render();
  submitMessage(view);
  view = panel.render();
  panel.update({ ...connection, busy: false });
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'send').map(call => call.body.text), ['First']);
  // The failed item is back at the head of the queue; the second item must not overtake it.
  const chips = findAll(view, element => element.props?.className === 'dshcb-queue-chip');
  assert.equal(chips.length, 2);
  assert.ok(containsText(chips[0], 'First'));
  assert.ok(containsText(chips[1], 'Second'));
  assert.equal(composerTextarea(view).props.value, '');
  // The retry pulse re-sends the same item first.
  panel.flushTimers();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'send').map(call => call.body.text),
    ['First', 'First']);
  // Once it succeeds the remaining queue drains in order.
  panel.flushTimers();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'send').map(call => call.body.text),
    ['First', 'First', 'Second']);
});

test('a queued follow-up that keeps failing returns to the composer after bounded retries', async () => {
  const panel = createPanel(action => action === 'send'
    ? jsonResponse({ ok: false, code: 'turn_failed', detail: 'always exploding' }, false)
    : success, { translations: true });
  panel.update({ ...connection, busy: true });
  let view = panel.render();
  typeIntoComposer(view, 'Doomed');
  view = panel.render();
  submitMessage(view);
  view = panel.render();
  panel.update({ ...connection, busy: false });
  view = await settle(panel, 2);
  assert.equal(panel.calls.filter(call => call.action === 'send').length, 1);
  // Two retries are attempted, then the text goes back to the composer.
  panel.flushTimers();
  view = await settle(panel, 2);
  panel.flushTimers();
  view = await settle(panel, 2);
  assert.equal(panel.calls.filter(call => call.action === 'send').length, 3);
  assert.equal(composerTextarea(view).props.value, 'Doomed');
  assert.ok(containsText(view, 'could not be sent'));
  assert.equal(byClass(view, 'dshcb-queue-chip'), undefined);
});


test('queued follow-ups drain one by one when no busy snapshot arrives in between', async () => {
  const panel = createPanel(action => action === 'send' ? jsonResponse({ ok: true }) : success);
  panel.update({ ...connection, busy: true });
  let view = panel.render();
  typeIntoComposer(view, 'First');
  view = panel.render();
  submitMessage(view);
  view = panel.render();
  typeIntoComposer(view, 'Second');
  view = panel.render();
  submitMessage(view);
  view = panel.render();
  assert.equal(panel.requests.includes('send'), false);
  panel.update({ ...connection, busy: false });
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'send').map(call => call.body.text), ['First']);
  // The fallback pulse drains the remaining queue when the host never reported busy.
  panel.flushTimers();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'send').map(call => call.body.text),
    ['First', 'Second']);
  assert.equal(byClass(view, 'dshcb-queue-chip'), undefined);
});


function workspaceSnapshot(overrides = {}) {
  return {
    ...connection,
    settings: {
      connections: [
        { alias: 'codex-vps', workspace: '/project', native: false, lastUsedAt: Date.now() - 60_000 },
        { alias: 'codex-build', workspace: '/srv/build', native: true, lastUsedAt: Date.now() - 3_600_000 },
      ],
      current: { alias: 'codex-vps', workspace: '/project', native: false },
      ...overrides,
    },
  };
}

function openWorkspaceManager(panel) {
  let view = panel.render();
  byAria(view, 'Workspaces').props.onClick();
  return panel.render();
}

test('the header workspace chip opens a manager that lists and switches workspaces', async () => {
  const panel = createPanel(action => ['disconnect', 'connect'].includes(action)
    ? jsonResponse({ ok: true }) : success, { translations: true });
  panel.update(workspaceSnapshot());
  let view = panel.render();
  const chip = byAria(view, 'Workspaces');
  assert.ok(chip);
  assert.ok(containsText(chip, 'project'));
  view = openWorkspaceManager(panel);
  assert.ok(byClass(view, 'dshcb-workspace-modal'));

  const rows = findAll(view, element => element.props?.className === 'dshcb-workspace-row');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].props['data-current'], 'true');
  assert.equal(rows[1].props['data-current'], 'false');
  assert.ok(containsText(rows[1], '/srv/build'));
  assert.ok(containsText(rows[1], 'Last used'));

  const main = findAll(view, element => element.props?.className === 'dshcb-workspace-main');
  assert.equal(main[0].props.disabled, true);
  assert.equal(main[1].props.disabled, false);
  main[1].props.onClick();
  view = await settle(panel, 4);
  assert.ok(panel.requests.includes('disconnect'));
  assert.ok(panel.requests.includes('connect'));
  const connectCall = panel.calls.find(call => call.action === 'connect');
  assert.equal(connectCall.body.alias, 'codex-build');
  assert.equal(connectCall.body.workspace, '/srv/build');
  assert.equal(connectCall.body.native, true);
  assert.equal(byClass(view, 'dshcb-workspace-modal'), undefined);
});

test('workspace switching is blocked while a turn is running', () => {
  const panel = createPanel(undefined, { translations: true });
  panel.update({ ...workspaceSnapshot(), busy: true });
  const view = openWorkspaceManager(panel);
  const main = findAll(view, element => element.props?.className === 'dshcb-workspace-main');
  assert.equal(main[1].props.disabled, true);
  assert.ok(containsText(view, 'Wait for the current turn to finish before switching workspaces.'));
  const remove = findAll(view, element => typeof element.props?.['aria-label'] === 'string'
    && element.props['aria-label'].startsWith('Remove workspace'));
  assert.equal(remove[0].props.disabled, true);
});

test('removing a workspace confirms first and disconnects the current one', async () => {
  const panel = createPanel(action => ['disconnect', 'forget'].includes(action)
    ? jsonResponse({ ok: true }) : success, { translations: true });
  panel.update(workspaceSnapshot());
  let view = openWorkspaceManager(panel);
  let remove = findAll(view, element => typeof element.props?.['aria-label'] === 'string'
    && element.props['aria-label'].startsWith('Remove workspace'));
  assert.equal(remove.length, 2);

  // Cancel must not remove anything.
  remove[1].props.onClick();
  view = panel.render();
  let confirmOverlay = byClass(view, 'dshcb-confirm-overlay');
  assert.ok(confirmOverlay);
  byText(confirmOverlay, 'Cancel').props.onClick();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-confirm-overlay'), undefined);
  assert.equal(panel.requests.includes('forget'), false);

  // Removing the current workspace disconnects before forgetting it.
  remove = findAll(view, element => typeof element.props?.['aria-label'] === 'string'
    && element.props['aria-label'].startsWith('Remove workspace'));
  remove[0].props.onClick();
  view = panel.render();
  confirmOverlay = byClass(view, 'dshcb-confirm-overlay');
  byText(confirmOverlay, 'Remove workspace').props.onClick();
  view = await settle(panel, 3);
  const order = panel.requests.filter(action => action === 'disconnect' || action === 'forget');
  assert.deepEqual(order, ['disconnect', 'forget']);
  const forget = panel.calls.find(call => call.action === 'forget');
  assert.deepEqual(forget.body, { alias: 'codex-vps', workspace: '/project' });
  assert.equal(byClass(view, 'dshcb-confirm-overlay'), undefined);
});

test('adding a workspace rejects relative paths and connects with a fresh native session', async () => {
  const panel = createPanel(action => action === 'connect' ? jsonResponse({ ok: true }) : success,
    { translations: true });
  panel.update(workspaceSnapshot());
  let view = openWorkspaceManager(panel);
  const aliasInput = find(view, element => element.type === 'input'
    && element.props.list === 'dshcb-workspace-aliases');
  assert.equal(aliasInput.props.value, 'codex-vps');

  let pathInput = find(view, element => element.type === 'input'
    && element.props.placeholder === '/path/to/project');
  pathInput.props.onChange({ target: { value: 'relative/dir' } });
  view = panel.render();
  find(view, element => element.type === 'form'
    && element.props?.className === 'dshcb-workspace-add').props.onSubmit({ preventDefault() {} });
  view = await settle(panel, 1);
  assert.ok(containsText(view, 'Enter an absolute workspace path.'));
  assert.equal(panel.requests.includes('connect'), false);

  pathInput = find(view, element => element.type === 'input'
    && element.props.placeholder === '/path/to/project');
  pathInput.props.onChange({ target: { value: '/new/project' } });
  view = panel.render();
  find(view, element => element.type === 'form'
    && element.props?.className === 'dshcb-workspace-add').props.onSubmit({ preventDefault() {} });
  view = await settle(panel, 4);
  assert.deepEqual(panel.requests.filter(action => action === 'connect' || action === 'disconnect'),
    ['disconnect', 'connect']);
  const connectCall = panel.calls.find(call => call.action === 'connect');
  assert.equal(connectCall.body.alias, 'codex-vps');
  assert.equal(connectCall.body.workspace, '/new/project');
  assert.equal(connectCall.body.native, true);
  assert.equal(connectCall.body.fresh, true);
  assert.equal(byClass(view, 'dshcb-workspace-modal'), undefined);
});

test('the folder browser navigates directories and fills the workspace path', async () => {
  const panel = createPanel((action, body) => {
    if (action !== 'directories') return success;
    const current = body?.path || '/project';
    if (current === '/project') {
      return jsonResponse({
        path: '/project', parent: '/',
        entries: [{ name: 'apps', path: '/project/apps' }, { name: 'docs', path: '/project/docs' }],
      });
    }
    return jsonResponse({ path: '/project/apps', parent: '/project', entries: [] });
  }, { translations: true });
  panel.update(workspaceSnapshot());
  let view = openWorkspaceManager(panel);
  byText(view, 'Browse…').props.onClick();
  view = await settle(panel, 2);
  assert.ok(byClass(view, 'dshcb-browse-modal'));
  const first = panel.calls.filter(call => call.action === 'directories');
  assert.equal(first.length, 1);
  assert.equal(first[0].body.path, '/project');
  assert.ok(containsText(view, 'apps'));

  const item = find(view, element => element.type === 'button'
    && element.props?.className === 'dshcb-browse-item' && containsText(element, 'apps'));
  item.props.onClick();
  view = await settle(panel, 2);
  assert.equal(panel.calls.filter(call => call.action === 'directories').at(-1).body.path, '/project/apps');
  assert.ok(containsText(view, 'Parent folder'));

  byText(view, 'Select this folder').props.onClick();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-browse-modal'), undefined);
  const pathInput = find(view, element => element.type === 'input'
    && element.props.placeholder === '/path/to/project');
  assert.equal(pathInput.props.value, '/project/apps');
});


test('adding a workspace aborts when the disconnect fails', async () => {
  const panel = createPanel(action => {
    if (action === 'disconnect') {
      return jsonResponse({ ok: false, code: 'disconnect_failed', detail: 'ssh stayed up' }, false);
    }
    if (action === 'connect') return jsonResponse({ ok: true });
    return success;
  }, { translations: true });
  panel.update(workspaceSnapshot());
  let view = openWorkspaceManager(panel);
  const pathInput = find(view, element => element.type === 'input'
    && element.props.placeholder === '/path/to/project');
  pathInput.props.onChange({ target: { value: '/new/project' } });
  view = panel.render();
  find(view, element => element.type === 'form'
    && element.props?.className === 'dshcb-workspace-add').props.onSubmit({ preventDefault() {} });
  view = await settle(panel, 3);
  assert.equal(panel.requests.includes('disconnect'), true);
  assert.equal(panel.requests.includes('connect'), false);
  assert.ok(byClass(view, 'dshcb-workspace-modal'));
  assert.ok(byClass(view, 'dshcb-workspace-error'));
});

test('switching saved workspaces keeps their saved policy and model', async () => {
  const panel = createPanel(action => ['disconnect', 'connect', 'model'].includes(action)
    ? jsonResponse({ ok: true }) : success, { translations: true });
  const snapshot = workspaceSnapshot();
  snapshot.settings.connections = [
    snapshot.settings.connections[0],
    {
      alias: 'codex-lab', workspace: '/lab', native: false,
      approvalPolicy: 'on-request', sandbox: 'read-only',
      model: 'gpt-6.1', effort: 'high', lastUsedAt: Date.now(),
    },
  ];
  panel.update(snapshot);
  let view = openWorkspaceManager(panel);
  const main = findAll(view, element => element.props?.className === 'dshcb-workspace-main');
  main[1].props.onClick();
  view = await settle(panel, 5);
  const connectCall = panel.calls.find(call => call.action === 'connect');
  assert.equal(connectCall.body.workspace, '/lab');
  assert.equal(connectCall.body.native, false);
  assert.equal(connectCall.body.approvalPolicy, 'on-request');
  assert.equal(connectCall.body.sandbox, 'read-only');
  const modelCall = panel.calls.find(call => call.action === 'model');
  assert.deepEqual(modelCall.body, { model: 'gpt-6.1', effort: 'high' });
});

test('removing the current workspace aborts when disconnect fails', async () => {
  const panel = createPanel(action => {
    if (action === 'disconnect') {
      return jsonResponse({ ok: false, code: 'disconnect_failed', detail: 'still connected' }, false);
    }
    return success;
  }, { translations: true });
  panel.update(workspaceSnapshot());
  let view = openWorkspaceManager(panel);
  const remove = findAll(view, element => typeof element.props?.['aria-label'] === 'string'
    && element.props['aria-label'].startsWith('Remove workspace'));
  remove[0].props.onClick();
  view = panel.render();
  const confirmOverlay = byClass(view, 'dshcb-confirm-overlay');
  byText(confirmOverlay, 'Remove workspace').props.onClick();
  view = await settle(panel, 3);
  assert.equal(panel.requests.includes('disconnect'), true);
  assert.equal(panel.requests.includes('forget'), false);
  assert.ok(byClass(view, 'dshcb-workspace-modal'));
  assert.ok(byClass(view, 'dshcb-workspace-error'));
});

test('late directory responses cannot revive or override the browser', async () => {
  let resolveSlow;
  const slow = new Promise(resolve => { resolveSlow = resolve; });
  let directoryCalls = 0;
  const panel = createPanel((action, body) => {
    if (action !== 'directories') return success;
    directoryCalls += 1;
    if (directoryCalls === 1) return slow;
    return jsonResponse({
      path: body?.path || '/project', parent: '/project',
      entries: [{ name: 'fresh', path: '/project/fresh' }],
    });
  }, { translations: true });
  panel.update(workspaceSnapshot());
  let view = openWorkspaceManager(panel);
  byText(view, 'Browse…').props.onClick();
  view = await settle(panel, 1);
  assert.ok(byClass(view, 'dshcb-browse-modal'));

  // Closing while the first request is in flight must discard its late response.
  const browseModal = byClass(view, 'dshcb-browse-modal');
  byAria(browseModal, 'Close').props.onClick();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-browse-modal'), undefined);
  resolveSlow(jsonResponse({ path: '/project', parent: null, entries: [{ name: 'stale', path: '/project/stale' }] }));
  view = await settle(panel, 2);
  assert.equal(byClass(view, 'dshcb-browse-modal'), undefined);

  // Reopening starts a new request that the old response must not overwrite.
  byText(view, 'Browse…').props.onClick();
  view = await settle(panel, 2);
  assert.ok(byClass(view, 'dshcb-browse-modal'));
  assert.ok(containsText(view, 'fresh'));
  resolveSlow(jsonResponse({ path: '/project', parent: null, entries: [{ name: 'stale', path: '/project/stale' }] }));
  view = await settle(panel, 2);
  assert.ok(containsText(view, 'fresh'));
  assert.equal(containsText(view, 'stale'), false);
});

test('a failed steer falls back to the queue and reports the host error', async () => {
  const panel = createPanel(action => {
    if (action === 'steer') {
      return jsonResponse({ code: 'not_running', detail: 'no active turn' }, false);
    }
    return success;
  }, { translations: true });
  panel.update({ ...connection, busy: true, capabilities: { steer: true } });
  let view = panel.render();
  byAria(view, 'Follow-up mode').props.onClick();
  view = panel.render();
  typeIntoComposer(view, 'Steer this');
  view = panel.render();
  submitMessage(view);
  view = await settle(panel, 2);
  assert.ok(panel.requests.includes('steer'));
  assert.equal(panel.requests.includes('stop'), false);
  // The text is kept as a queued follow-up instead of being lost.
  assert.ok(byClass(view, 'dshcb-queue-chip'));
  assert.ok(containsText(byClass(view, 'dshcb-queue-chip'), 'Steer this'));
  assert.ok(containsText(view, 'Codex is not working on a turn right now.'));

  // Draining the queue sends it normally once the turn ends.
  panel.update({ ...connection, busy: false, capabilities: { steer: true } });
  view = await settle(panel, 2);
  const sends = panel.calls.filter(call => call.action === 'send');
  assert.equal(sends.length, 1);
  assert.equal(sends[0].body.text, 'Steer this');
  assert.equal(byAria(view, 'Follow-up mode'), undefined);
});

test('mention requests ignore stale out-of-order responses', async () => {
  let resolveSlow;
  const slow = new Promise(resolve => { resolveSlow = resolve; });
  const panel = createPanel((action, body) => {
    if (action !== 'mentions') return success;
    if (body.query === 's') return slow;
    return jsonResponse({
      ok: true, entries: [{ path: 'from-sr.ts', kind: 'file' }], plugins: [],
    });
  }, { translations: true });
  panel.update(connection);
  let view = panel.render();
  typeIntoComposer(view, '@s');
  view = panel.render();
  panel.flushTimers();
  view = await settle(panel, 1);
  typeIntoComposer(view, '@sr');
  view = panel.render();
  panel.flushTimers();
  view = await settle(panel, 2);
  assert.ok(containsText(view, 'from-sr.ts'));
  resolveSlow(jsonResponse({ ok: true, entries: [{ path: 'from-s.ts', kind: 'file' }], plugins: [] }));
  view = await settle(panel, 2);
  assert.ok(containsText(view, 'from-sr.ts'));
  assert.equal(containsText(view, 'from-s.ts'), false);
});

test('draft typed while the first send creates the thread is kept under the new thread', () => {
  const panel = createPanel(undefined, { translations: true });
  panel.update({
    status: 'connected', connectionId: 'connection-1', items: [],
    binding: { alias: 'codex-vps', workspace: '/project' },
  });
  let view = panel.render();
  const oldKey = [...panel.storage.keys()].find(key => key.includes('codex-vps@/project'));
  typeIntoComposer(view, 'typed during first send');
  view = panel.render();
  panel.update({
    status: 'connected', connectionId: 'connection-1', items: [],
    binding: { alias: 'codex-vps', workspace: '/project', threadId: 'thread-new' },
  });
  panel.render();
  view = panel.render();
  assert.equal(composerTextarea(view).props.value, 'typed during first send');
  const newKey = [...panel.storage.keys()].find(key => key.includes('thread-new'));
  assert.ok(newKey);
  assert.equal(panel.storage.get(newKey), 'typed during first send');
  if (oldKey) assert.equal(panel.storage.has(oldKey), false);
});

test('Escape closes only the topmost surface', () => {
  const panel = createPanel(undefined, { translations: true });
  panel.update(workspaceSnapshot());
  let view = panel.render();
  byAria(view, 'Workspaces').props.onClick();
  view = panel.render();
  assert.ok(byClass(view, 'dshcb-workspace-modal'));

  // A remove confirmation sits above the manager; Escape closes just the confirmation.
  const remove = findAll(view, element => typeof element.props?.['aria-label'] === 'string'
    && element.props['aria-label'].startsWith('Remove workspace'));
  remove[0].props.onClick();
  view = panel.render();
  assert.ok(byClass(view, 'dshcb-confirm-overlay'));
  panel.escape();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-confirm-overlay'), undefined);
  assert.ok(byClass(view, 'dshcb-workspace-modal'));

  panel.escape();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-workspace-modal'), undefined);

  // With no overlay open, Escape dismisses the model menu instead.
  byAria(view, 'Model and effort').props.onClick();
  view = panel.render();
  assert.ok(byClass(view, 'dshcb-model-menu'));
  panel.escape();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-model-menu'), undefined);
});

test('clicking outside the model menu closes it', () => {
  const panel = createPanel(undefined, { translations: true });
  panel.update(connection);
  let view = panel.render();
  byAria(view, 'Model and effort').props.onClick();
  view = panel.render();
  assert.ok(byClass(view, 'dshcb-model-menu'));
  panel.mouseDown({ closest: selector => (selector === '.dshcb-model-wrap' ? {} : null) });
  view = panel.render();
  assert.ok(byClass(view, 'dshcb-model-menu'));
  panel.mouseDown({ closest: () => null });
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-model-menu'), undefined);
});

test('mention only triggers at a word start', () => {
  const panel = createPanel(action => action === 'mentions'
    ? jsonResponse({ ok: true, entries: [{ path: 'file.ts', kind: 'file' }], plugins: [] })
    : success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  typeIntoComposer(view, 'mail a@b.com');
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-mention'), undefined);
  assert.equal(panel.calls.some(call => call.action === 'mentions'), false);
  typeIntoComposer(view, 'x =@y');
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-mention'), undefined);
  typeIntoComposer(view, 'hello @fi');
  view = panel.render();
  panel.flushTimers();
  view = settle(panel, 2);
  return view.then(resolved => {
    assert.ok(byClass(resolved, 'dshcb-mention'));
  });
});


test('the folder browser shows an empty state for folders without subdirectories', async () => {
  const panel = createPanel(action => action === 'directories'
    ? jsonResponse({ path: '/project', parent: null, entries: [] }) : success, { translations: true });
  panel.update(workspaceSnapshot());
  let view = openWorkspaceManager(panel);
  byText(view, 'Browse…').props.onClick();
  view = await settle(panel, 2);
  assert.ok(byClass(view, 'dshcb-browse-modal'));
  assert.ok(containsText(view, 'No subfolders here.'));
});

function renderReview(view) {
  const element = find(view, candidate => candidate.props?.review);
  return element ? element.type(element.props) : undefined;
}

function historyFlags(view) {
  return findAll(view, element => element.props?.className === 'dshcb-feed-item')
    .map(row => row.props['data-history']);
}

test('history replay shows a loading row and never animates the replayed items', () => {
  const panel = createPanel(() => success, { translations: true });
  const items = [
    { id: 'h1', kind: 'user', text: 'First question' },
    { id: 'h2', kind: 'assistant', text: 'First answer', status: 'complete' },
  ];
  panel.update({ ...connection, history: { loaded: false }, items });
  let view = panel.render();
  const loading = byClass(view, 'dshcb-history-loading');
  assert.ok(loading);
  assert.ok(containsText(loading, 'Loading conversation history…'));
  assert.deepEqual(historyFlags(view), ['true', 'true']);

  panel.update({ ...connection, history: { loaded: true }, items });
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-history-loading'), undefined);
  assert.deepEqual(historyFlags(view), ['true', 'true']);

  panel.update({
    ...connection,
    history: { loaded: true },
    items: [...items, { id: 'live1', kind: 'user', text: 'Live message' }],
  });
  view = panel.render();
  assert.deepEqual(historyFlags(view), ['true', 'true', 'false']);
});

test('review snapshots render a running banner and a findings card', () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({ ...connection, review: { state: 'running', target: 'HEAD' } });
  let view = panel.render();
  let banner = renderReview(view);
  assert.equal(banner.props['data-state'], 'running');
  assert.ok(containsText(banner, 'Codex is reviewing…'));

  panel.update({
    ...connection,
    review: {
      state: 'complete',
      target: 'HEAD',
      summary: 'Two issues found.',
      findings: [
        {
          title: 'Unchecked error',
          body: 'The promise is not awaited.',
          path: 'src/app.ts',
          line: 42,
          priority: 'high',
        },
        { title: 'Muted failure', path: 'src/db.ts', priority: 'p1' },
      ],
    },
  });
  view = panel.render();
  banner = renderReview(view);
  assert.equal(banner.props['data-state'], 'complete');
  assert.ok(containsText(banner, 'Code review complete'));
  assert.ok(containsText(banner, '2 findings'));
  assert.ok(containsText(banner, 'Two issues found.'));
  const findings = findAll(banner, element => element.props?.className === 'dshcb-finding');
  assert.equal(findings.length, 2);
  assert.ok(containsText(findings[0], 'Unchecked error'));
  assert.ok(containsText(findings[0], 'The promise is not awaited.'));
  assert.ok(containsText(findings[0], 'src/app.ts:42'));
  const priorities = findAll(banner, element => element.props?.className === 'dshcb-badge dshcb-finding-priority');
  assert.deepEqual(priorities.map(badge => badge.props['data-priority']), ['high', 'p1']);

  // A Markdown review report without structured findings renders the report instead of
  // contradicting it with a "No issues found." line.
  panel.update({
    ...connection,
    review: { state: 'complete', target: 'HEAD', summary: '## Report\n\nAll checks passed.', findings: [] },
  });
  view = panel.render();
  banner = renderReview(view);
  assert.ok(containsText(banner, 'Report'));
  assert.ok(containsText(banner, 'All checks passed.'));
  assert.equal(containsText(banner, 'No issues found.'), false);
});

test('/review asks the host for a review', async () => {
  const panel = createPanel();
  panel.update({ ...connection, capabilities: { slash: ['review'] } });
  let view = panel.render();
  typeIntoComposer(view, '/review');
  view = panel.render();
  assert.ok(byClass(view, 'dshcb-palette'));
  submitMessage(view);
  view = await settle(panel, 2);
  const call = panel.calls.find(entry => entry.action === 'review');
  assert.ok(call);
  assert.deepEqual(call.body, {});
});

test('settings persist the send shortcut and follow-up default and control Enter', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  assert.equal(byClass(view, 'dshcb-settings-overlay'), undefined);
  byAria(view, 'Settings').props.onClick();
  view = panel.render();
  const overlay = byClass(view, 'dshcb-settings-overlay');
  assert.ok(overlay);
  assert.equal(overlay.props.role, 'dialog');
  assert.equal(overlay.props['aria-modal'], 'true');

  const shortcut = byAria(overlay, 'Send shortcut');
  assert.equal(shortcut.props.value, 'enter');
  shortcut.props.onChange({ target: { value: 'cmdEnter' } });
  view = panel.render();
  assert.equal(JSON.parse(panel.storage.get('dshcb:settings:v1')).sendShortcut, 'cmdEnter');

  typeIntoComposer(view, 'Hello');
  view = panel.render();
  pressComposerKey(view, { key: 'Enter' });
  assert.equal(panel.requests.includes('send'), false);
  pressComposerKey(view, { key: 'Enter', metaKey: true });
  view = await settle(panel, 1);
  const sent = panel.calls.find(call => call.action === 'send');
  assert.ok(sent);
  assert.deepEqual(sent.body, { text: 'Hello' });

  const followUp = byAria(view, 'Follow-up default');
  assert.equal(followUp.props.value, 'queue');
  assert.equal(byAria(view, 'Follow-up mode'), undefined);
  followUp.props.onChange({ target: { value: 'steer' } });
  view = await settle(panel, 1);
  assert.equal(JSON.parse(panel.storage.get('dshcb:settings:v1')).followUpDefault, 'steer');
  assert.equal(byAria(view, 'Follow-up mode'), undefined);

  panel.escape();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-settings-overlay'), undefined);

  // While a turn is running the gesture reflects the saved steer default.
  panel.update({ ...connection, busy: true, capabilities: { steer: true } });
  view = await settle(panel, 2);
  assert.equal(byAria(view, 'Follow-up mode').props['aria-pressed'], 'true');
});

test('desktop notifications fire only after enabling them, while hidden, when a turn ends', async () => {
  const panel = createPanel(() => success, {
    translations: true,
    hidden: true,
    notification: { permission: 'default', requestResult: 'granted' },
  });
  const items = [{ id: 'a1', kind: 'assistant', text: 'y'.repeat(200), status: 'complete' }];
  panel.update({ ...connection, busy: true, items });
  let view = panel.render();

  byAria(view, 'Settings').props.onClick();
  view = panel.render();
  const toggle = byAria(view, 'Desktop notifications');
  assert.ok(toggle);
  assert.equal(toggle.props['aria-checked'], 'false');
  assert.equal(toggle.props.disabled, false);
  toggle.props.onClick();
  view = await settle(panel, 2);
  assert.equal(JSON.parse(panel.storage.get('dshcb:settings:v1')).notifications, true);
  assert.equal(byAria(view, 'Desktop notifications').props['aria-checked'], 'true');

  panel.update({ ...connection, busy: false, items });
  view = panel.render();
  assert.equal(panel.notifications.length, 1);
  assert.equal(panel.notifications[0].title, 'Codex finished');
  assert.equal(panel.notifications[0].body, 'y'.repeat(120));
});

test('notifications stay silent for visible panels and report blocked or unsupported settings', () => {
  const visible = createPanel(() => success, {
    translations: true,
    settings: { notifications: true },
    notification: { permission: 'granted' },
  });
  const items = [{ id: 'a1', kind: 'assistant', text: 'done', status: 'complete' }];
  visible.update({ ...connection, busy: true, items });
  visible.render();
  visible.update({ ...connection, busy: false, items });
  visible.render();
  assert.equal(visible.notifications.length, 0);

  const denied = createPanel(() => success, { translations: true, notification: { permission: 'denied' } });
  denied.update(connection);
  let view = denied.render();
  byAria(view, 'Settings').props.onClick();
  view = denied.render();
  assert.equal(byAria(view, 'Desktop notifications').props.disabled, true);
  assert.ok(containsText(view, 'Notifications are blocked.'));

  const unsupported = createPanel(() => success, { translations: true });
  unsupported.update(connection);
  view = unsupported.render();
  byAria(view, 'Settings').props.onClick();
  view = unsupported.render();
  assert.equal(byAria(view, 'Desktop notifications').props.disabled, true);
  assert.ok(containsText(view, 'Desktop notifications are not available here.'));
});

test('mention suggestions are grouped by kind and insert the right tokens', async () => {
  const entries = [
    { kind: 'file', name: 'app.ts', path: 'src/app.ts', insert: 'src/app.ts' },
    { kind: 'dir', name: 'components', path: 'src/components' },
    { kind: 'skill', name: 'review', insert: '$review' },
    { kind: 'app', name: 'github', insert: 'github' },
    { kind: 'plugin', name: 'github', path: 'github@0.1.0' },
    { kind: 'branch', name: 'main', insert: 'main' },
  ];
  const panel = createPanel(action => (action === 'mentions'
    ? jsonResponse({ entries }) : success), { translations: true });
  panel.update(connection);
  let view = panel.render();
  typeIntoComposer(view, '@');
  view = panel.render();
  const mention = byClass(view, 'dshcb-mention');
  assert.ok(mention);
  assert.ok(containsText(mention, 'No matching files or plugins.'));
  assert.equal(panel.requests.filter(action => action === 'mentions').length, 0);

  typeIntoComposer(view, '@s');
  view = panel.render();
  assert.ok(containsText(view, 'Searching workspace…'));
  panel.flushTimers();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.find(call => call.action === 'mentions').body, { query: 's' });
  const titles = findAll(view, element => element.props?.className === 'dshcb-mention-head')
    .map(head => head.children[0]);
  assert.deepEqual(titles, ['Files and directories', 'Skills', 'Apps', 'Plugins', 'Branches']);
  const rows = findAll(view, element => typeof element.props?.className === 'string'
    && element.props.className.split(/\s+/).includes('dshcb-mention-item'));
  assert.equal(rows.length, 6);
  const prefixes = findAll(view, element => element.props?.className === 'dshcb-mention-prefix')
    .map(span => span.children[0]);
  assert.deepEqual(prefixes, ['$', '@', '@', '@']);

  const clickRow = async kind => {
    const row = find(view, element => element.props?.['data-kind'] === kind
      && typeof element.props?.className === 'string'
      && element.props.className.split(/\s+/).includes('dshcb-mention-item'));
    assert.ok(row, 'missing ' + kind + ' row');
    row.props.onClick();
    view = panel.render();
  };
  await clickRow('file');
  assert.equal(composerTextarea(view).props.value, '@src/app.ts ');

  typeIntoComposer(view, '@c');
  view = panel.render();
  panel.flushTimers();
  view = await settle(panel, 2);
  await clickRow('dir');
  assert.equal(composerTextarea(view).props.value, '@src/components/ ');

  typeIntoComposer(view, '@r');
  view = panel.render();
  panel.flushTimers();
  view = await settle(panel, 2);
  await clickRow('skill');
  assert.equal(composerTextarea(view).props.value, '$review ');

  typeIntoComposer(view, '@g');
  view = panel.render();
  panel.flushTimers();
  view = await settle(panel, 2);
  await clickRow('app');
  assert.equal(composerTextarea(view).props.value, '@github ');

  typeIntoComposer(view, '@m');
  view = panel.render();
  panel.flushTimers();
  view = await settle(panel, 2);
  await clickRow('branch');
  assert.equal(composerTextarea(view).props.value, '@main ');
});

test('text attachments are read, chipped with their size, and sent as files', async () => {
  const panel = createPanel();
  panel.update(connection);
  let view = panel.render();
  const picker = current => find(current, element => element.type === 'input' && element.props.type === 'file');
  picker(view).props.onChange({ target: { files: [textFile('notes.md', '# Notes\nhello')] } });
  view = await settle(panel, 2);
  const chip = byClass(view, 'dshcb-attachment');
  assert.ok(chip);
  assert.equal(chip.props['data-kind'], 'file');
  assert.ok(containsText(chip, 'notes.md'));
  assert.ok(byClass(chip, 'dshcb-attachment-icon'));
  assert.equal(byClass(chip, 'dshcb-attachment-thumb'), undefined);

  typeIntoComposer(view, 'Read this');
  view = panel.render();
  submitMessage(view);
  view = await settle(panel, 1);
  const sent = panel.calls.find(call => call.action === 'send');
  assert.ok(sent);
  assert.deepEqual(sent.body, { text: 'Read this', files: [{ name: 'notes.md', text: '# Notes\nhello' }] });
  assert.equal(byClass(view, 'dshcb-attachment'), undefined);
});

test('text attachment limits surface a readable error and keep what fits', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  const picker = current => find(current, element => element.type === 'input' && element.props.type === 'file');

  picker(view).props.onChange({
    target: { files: [textFile('huge.md', 'x'.repeat(256 * 1024 + 1), 'text/markdown')] },
  });
  view = await settle(panel, 2);
  assert.ok(containsText(byClass(view, 'dshcb-attach-error'), 'Each text file must be 256 KB or smaller.'));
  assert.equal(byClass(view, 'dshcb-attachment'), undefined);

  const six = Array.from({ length: 6 }, (_, index) => textFile('note-' + index + '.txt', 'ok'));
  picker(view).props.onChange({ target: { files: six } });
  view = await settle(panel, 2);
  assert.ok(containsText(byClass(view, 'dshcb-attach-error'), 'You can attach up to 5 text files.'));
  assert.equal(findAll(view, element => element.props?.className === 'dshcb-attachment').length, 5);

  const totalPanel = createPanel(() => success, { translations: true });
  totalPanel.update(connection);
  let totalView = totalPanel.render();
  const big = Array.from({ length: 5 }, (_, index) => textFile('big-' + index + '.md', 'z'.repeat(256 * 1024), 'text/markdown'));
  find(totalView, element => element.type === 'input' && element.props.type === 'file')
    .props.onChange({ target: { files: big } });
  totalView = await settle(totalPanel, 2);
  assert.ok(containsText(byClass(totalView, 'dshcb-attach-error'), 'Text attachments must total 1 MB or smaller.'));
  assert.equal(findAll(totalView, element => element.props?.className === 'dshcb-attachment').length, 4);
});

test('binary attachments are rejected with a clear message', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  find(view, element => element.type === 'input' && element.props.type === 'file')
    .props.onChange({ target: { files: [binaryFile('data.bin')] } });
  view = await settle(panel, 2);
  assert.ok(containsText(byClass(view, 'dshcb-attach-error'), 'Binary files are not supported yet.'));
  assert.equal(byClass(view, 'dshcb-attachment'), undefined);
});

test('generated images, subagent tools, notice dividers, and plan statuses render defensively', () => {
  const items = [
    { id: 'n1', kind: 'notice', notice: 'compaction', text: 'Compacting context' },
    { id: 'n2', kind: 'notice', notice: 'compacted' },
    { id: 'n3', kind: 'notice', notice: 'review', text: 'Review finished' },
    { id: 'g1', kind: 'image', name: 'generated image', generated: true, path: '/codex/chart.png', status: 'done' },
    { id: 'i1', kind: 'image', name: 'photo.png', path: '/codex/photo.png' },
    {
      id: 's1',
      kind: 'tool',
      name: 'subagent:explore',
      status: 'completed',
      subagent: { tool: 'spawn', agentsStates: { a: { status: 'completed' }, b: { status: 'completed' } } },
    },
  ];
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    items,
    plan: { steps: [{ step: 'One', status: 'completed' }, { step: 'Two', status: 'inProgress' }, { step: 'Three' }] },
  });
  let view = panel.render();
  const renderItem = id => {
    const element = find(view, candidate => candidate.props?.item?.id === id);
    assert.ok(element, 'missing item ' + id);
    return element.type(element.props);
  };
  const dividers = ['n1', 'n2', 'n3'].map(renderItem);
  assert.equal(dividers.every(divider => divider.props.className === 'dshcb-divider'), true);
  assert.ok(containsText(dividers[0], 'Compacting context'));
  assert.ok(containsText(dividers[1], 'Context compacted'));
  assert.ok(containsText(dividers[2], 'Review'));

  const generated = renderItem('g1');
  assert.ok(containsText(generated, 'Generated image'));
  assert.ok(containsText(generated, '/codex/chart.png'));
  assert.equal(find(generated, element => element.type === 'img'), undefined);
  const viewed = renderItem('i1');
  assert.ok(containsText(viewed, 'photo.png'));
  assert.ok(containsText(viewed, '/codex/photo.png'));
  assert.equal(find(viewed, element => element.type === 'img'), undefined);

  const tool = renderItem('s1');
  assert.ok(containsText(tool, 'subagent:explore'));
  assert.ok(containsText(tool, '2 agents'));
  assert.ok(containsText(tool, 'Completed'));

  let planElement = find(view, element => element.props?.plan);
  let planStatuses = findAll(planElement.type(planElement.props), element => element.props?.['data-status'])
    .map(element => element.props['data-status']);
  assert.deepEqual(planStatuses, ['completed', 'inProgress', 'pending']);

  panel.update({
    ...connection,
    items,
    plan: { steps: [{ step: 'One', status: 'completed' }, { step: 'Two', status: 'completed' }, { step: 'Three' }] },
  });
  view = panel.render();
  planElement = find(view, element => element.props?.plan);
  planStatuses = findAll(planElement.type(planElement.props), element => element.props?.['data-status'])
    .map(element => element.props['data-status']);
  assert.deepEqual(planStatuses, ['completed', 'completed', 'pending']);
});

test('the goal chip opens a popover with tokens and clears the goal', async () => {
  const panel = createPanel(action => (action === 'goal' ? jsonResponse({ ok: true }) : success), { translations: true });
  panel.update({
    ...connection,
    goal: { objective: 'Ship wave 3', status: 'active', tokensUsed: 1200, tokenBudget: 4000 },
  });
  let view = panel.render();
  const chip = byClass(view, 'dshcb-goal-chip');
  assert.ok(chip);
  assert.ok(containsText(chip, 'Ship wave 3'));
  chip.props.onClick();
  view = panel.render();
  const popover = byClass(view, 'dshcb-goal-popover');
  assert.ok(popover);
  const objective = find(popover, element => element.type === 'textarea');
  assert.equal(objective.props.value, 'Ship wave 3');
  assert.ok(containsText(popover, 'Active'));
  assert.ok(containsText(popover, '1.2k / 4k'));
  byText(popover, 'Clear goal').props.onClick();
  view = await settle(panel, 2);
  const call = panel.calls.find(entry => entry.action === 'goal');
  assert.ok(call);
  assert.deepEqual(call.body, { action: 'clear' });
  assert.equal(byClass(view, 'dshcb-goal-popover'), undefined);
  assert.ok(containsText(view, 'Goal cleared.'));

  panel.update({ ...connection, goal: { objective: 'Ship wave 3', status: 'complete' } });
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-goal-chip'), undefined);
});

test('the changes drawer groups files, renders the diff, and runs git actions', async () => {
  const status = {
    branch: 'main',
    ahead: 2,
    behind: 1,
    staged: [{ path: 'src/staged.ts', status: 'M' }],
    unstaged: [{ path: 'src/unstaged.ts', status: 'M' }],
    untracked: [{ path: 'src/new.ts' }],
  };
  const panel = createPanel((action, body) => {
    if (action !== 'changes') return success;
    if (body.op === 'status') return jsonResponse({ status });
    if (body.op === 'diff') {
      return jsonResponse({
        diff: { path: body.path, patch: '--- a/' + body.path + '\n+++ b/' + body.path + '\n@@ -1 +1 @@\n-old\n+new', truncated: false },
      });
    }
    return jsonResponse({ ok: true });
  }, { translations: true });
  panel.update({ ...connection, capabilities: { changes: true, slash: ['status'] } });
  let view = await settle(panel, 2);
  const changesButton = byClass(view, 'dshcb-changes-btn');
  assert.ok(changesButton);
  assert.ok(containsText(changesButton, 'main'));
  assert.ok(containsText(changesButton, '3'));

  changesButton.props.onClick();
  view = await settle(panel, 2);
  const drawer = byClass(view, 'dshcb-drawer');
  assert.ok(drawer);
  assert.ok(containsText(drawer, 'main'));
  assert.ok(containsText(drawer, '2 ahead'));
  assert.ok(containsText(drawer, '1 behind'));
  assert.ok(containsText(drawer, 'Staged (1)'));
  assert.ok(containsText(drawer, 'Unstaged (1)'));
  assert.ok(containsText(drawer, 'Untracked (1)'));
  assert.ok(containsText(drawer, 'src/staged.ts'));
  assert.ok(containsText(drawer, 'src/unstaged.ts'));
  assert.ok(containsText(drawer, 'src/new.ts'));

  const stagedRow = findAll(drawer, element => typeof element.props?.className === 'string'
    && element.props.className.includes('dshcb-change-row'))
    .find(row => containsText(row, 'src/staged.ts'));
  stagedRow.props.onClick();
  view = await settle(panel, 2);
  const diffCall = panel.calls.filter(call => call.action === 'changes').at(-1);
  assert.deepEqual(diffCall.body, { op: 'diff', path: 'src/staged.ts', staged: true });
  assert.ok(containsText(byClass(view, 'dshcb-patch'), '@@ -1 +1 @@'));

  const unstage = byText(byClass(view, 'dshcb-drawer'), 'Unstage');
  unstage.props.onClick();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'changes' && call.body.op === 'unstage').at(-1).body,
    { op: 'unstage', path: 'src/staged.ts' });

  byText(byClass(view, 'dshcb-drawer'), 'Stage all').props.onClick();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'changes' && call.body.op === 'stageAll').at(-1).body,
    { op: 'stageAll' });

  const unstagedRow = findAll(byClass(view, 'dshcb-drawer'), element => typeof element.props?.className === 'string'
    && element.props.className.includes('dshcb-change-row'))
    .find(row => containsText(row, 'src/unstaged.ts'));
  unstagedRow.props.onClick();
  view = await settle(panel, 2);
  byText(byClass(view, 'dshcb-drawer'), 'Revert').props.onClick();
  view = panel.render();
  assert.ok(byClass(view, 'dshcb-confirm-overlay'));
  assert.ok(containsText(view, 'Revert this file?'));
  byText(view, 'Revert file').props.onClick();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'changes' && call.body.op === 'revert').at(-1).body,
    { op: 'revert', path: 'src/unstaged.ts' });

  const untrackedRow = findAll(byClass(view, 'dshcb-drawer'), element => typeof element.props?.className === 'string'
    && element.props.className.includes('dshcb-change-row')).find(row => containsText(row, 'src/new.ts'));
  untrackedRow.props.onClick();
  view = await settle(panel, 2);
  byText(byClass(view, 'dshcb-drawer'), 'Stage').props.onClick();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'changes' && call.body.op === 'stage').at(-1).body,
    { op: 'stage', path: 'src/new.ts' });

  panel.escape();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-drawer'), undefined);
});

test('change failures map git error codes to localized copy', async () => {
  const panel = createPanel((action, body) => {
    if (action !== 'changes') return success;
    if (body.op === 'status') {
      return jsonResponse({
        status: { branch: 'main', ahead: 0, behind: 0, staged: [], unstaged: [{ path: 'src/a.ts', status: 'M' }], untracked: [] },
      });
    }
    if (body.op === 'diff') return jsonResponse({ diff: { path: body.path, patch: '', truncated: false } });
    if (body.op === 'stage') return jsonResponse({ code: 'not_tracked' }, false);
    return jsonResponse({ ok: true });
  }, { translations: true });
  panel.update({ ...connection, capabilities: { changes: true, slash: ['status'] } });
  let view = await settle(panel, 2);
  byClass(view, 'dshcb-changes-btn').props.onClick();
  view = await settle(panel, 2);
  const row = findAll(byClass(view, 'dshcb-drawer'), element => typeof element.props?.className === 'string'
    && element.props.className.includes('dshcb-change-row')).find(entry => containsText(entry, 'src/a.ts'));
  row.props.onClick();
  view = await settle(panel, 2);
  byText(byClass(view, 'dshcb-drawer'), 'Stage').props.onClick();
  view = await settle(panel, 2);
  assert.ok(containsText(view, 'This file is not tracked by git.'));
});

test('tool input requests collect typed answers and can be canceled', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    capabilities: { slash: ['status'] },
    inputRequest: {
      id: 'req-1', type: 'toolInput',
      questions: [
        {
          id: 'q-mode', header: 'Mode', question: 'Pick a mode',
          options: [{ label: 'Fast', description: 'Quick' }, { label: 'Careful' }], isOther: true,
        },
        { id: 'q-secret', header: 'Secret', question: 'Token', isSecret: true },
      ],
    },
  });
  let view = panel.render();
  const dialog = byAria(view, 'Codex needs input');
  assert.ok(dialog);
  assert.ok(containsText(dialog, 'Pick a mode'));

  const other = findAll(dialog, element => element.type === 'input' && element.props.type === 'radio'
    && element.props.value === '__dshcb_other__')[0];
  other.props.onChange();
  view = panel.render();
  const otherText = findAll(view, element => element.type === 'input' && element.props.type === 'text')[0];
  otherText.props.onChange({ target: { value: 'custom mode' } });
  const secret = findAll(view, element => element.type === 'input' && element.props.type === 'password')[0];
  secret.props.onChange({ target: { value: 's3cret' } });
  view = panel.render();
  byText(byAria(view, 'Codex needs input'), 'Submit answers').props.onClick();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'answer').at(-1).body, {
    id: 'req-1', answers: { 'q-mode': 'custom mode', 'q-secret': 's3cret' },
  });

  panel.update({
    ...connection,
    capabilities: { slash: ['status'] },
    inputRequest: { id: 'req-2', type: 'toolInput', questions: [{ id: 'q', question: 'Continue?' , options: [{ label: 'Yes' }] }] },
  });
  view = panel.render();
  byText(byAria(view, 'Codex needs input'), 'Cancel').props.onClick();
  await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'answer').at(-1).body, { id: 'req-2', answers: {} });

  panel.update({ ...connection, capabilities: { slash: ['status'] } });
  view = panel.render();
  assert.equal(byAria(view, 'Codex needs input'), undefined);
});

test('MCP elicitation requests answer with accept, decline, or cancel', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    inputRequest: { id: 'mcp-1', type: 'mcpElicitation', serverName: 'github' },
  });
  let view = panel.render();
  const dialog = byAria(view, 'MCP server request');
  assert.ok(dialog);
  assert.ok(containsText(dialog, 'github is requesting input.'));
  byText(dialog, 'Accept').props.onClick();
  await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'answer').at(-1).body,
    { id: 'mcp-1', action: 'accept' });

  panel.update({ ...connection, inputRequest: { id: 'mcp-2', type: 'mcpElicitation', serverName: 'github' } });
  view = panel.render();
  byText(byAria(view, 'MCP server request'), 'Decline').props.onClick();
  await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'answer').at(-1).body,
    { id: 'mcp-2', action: 'decline' });

  panel.update({ ...connection, inputRequest: { id: 'mcp-3', type: 'mcpElicitation', serverName: 'github' } });
  view = panel.render();
  byText(byAria(view, 'MCP server request'), 'Cancel').props.onClick();
  await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'answer').at(-1).body,
    { id: 'mcp-3', action: 'cancel' });
});

test('the goal editor refreshes, saves, and clears the thread goal', async () => {
  const panel = createPanel((action, body) => {
    if (action !== 'goal') return success;
    if (body.action === 'get') {
      return jsonResponse({ goal: { objective: 'Old goal', status: 'active', tokensUsed: 900, tokenBudget: 3000, timeUsedSeconds: 125 } });
    }
    if (body.action === 'set') {
      return jsonResponse({ goal: { objective: body.objective, status: body.status, tokenBudget: body.tokenBudget, tokensUsed: 0 } });
    }
    return jsonResponse({ goal: null });
  }, { translations: true });
  panel.update({
    ...connection,
    capabilities: { slash: ['goal'] },
    goal: { objective: 'Old goal', status: 'active', tokensUsed: 900, tokenBudget: 3000, timeUsedSeconds: 125 },
  });
  let view = await settle(panel, 2);
  const autoGet = panel.calls.find(call => call.action === 'goal' && call.body.action === 'get');
  assert.ok(autoGet);
  assert.ok(byClass(view, 'dshcb-goal-chip'));

  byClass(view, 'dshcb-goal-chip').props.onClick();
  view = panel.render();
  const editor = byClass(view, 'dshcb-goal-popover');
  assert.ok(editor);
  assert.equal(find(editor, element => element.type === 'textarea').props.value, 'Old goal');
  assert.equal(find(editor, element => element.type === 'select').props.value, 'active');
  assert.ok(containsText(editor, '900 / 3k'));
  assert.ok(containsText(editor, '2m 5s'));

  find(editor, element => element.type === 'textarea').props.onChange({ target: { value: 'New goal' } });
  find(editor, element => element.type === 'select').props.onChange({ target: { value: 'paused' } });
  find(editor, element => element.type === 'input' && element.props.type === 'number')
    .props.onChange({ target: { value: '5000' } });
  view = panel.render();
  byText(byClass(view, 'dshcb-goal-popover'), 'Save goal').props.onClick();
  await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'goal' && call.body.action === 'set').at(-1).body,
    { action: 'set', objective: 'New goal', status: 'paused', tokenBudget: 5000 });
  view = await settle(panel, 1);
  assert.ok(containsText(byClass(view, 'dshcb-goal-chip'), 'New goal'));

  byClass(view, 'dshcb-goal-chip').props.onClick();
  view = panel.render();
  byAria(byClass(view, 'dshcb-goal-popover'), 'Refresh goal').props.onClick();
  await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'goal' && call.body.action === 'get').at(-1).body,
    { action: 'get' });

  view = panel.render();
  byText(byClass(view, 'dshcb-goal-popover'), 'Clear goal').props.onClick();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'goal' && call.body.action === 'clear').at(-1).body,
    { action: 'clear' });
  assert.equal(byClass(view, 'dshcb-goal-chip'), undefined);
});

test('/goal opens the editor even without a current goal', async () => {
  const panel = createPanel(action => (action === 'goal' ? jsonResponse({ goal: null }) : success), { translations: true });
  panel.update({ ...connection, capabilities: { slash: ['goal'] } });
  let view = panel.render();
  assert.equal(byClass(view, 'dshcb-goal-chip'), undefined);
  typeIntoComposer(view, '/goal');
  view = panel.render();
  assert.ok(byClass(view, 'dshcb-palette'));
  submitMessage(view);
  view = await settle(panel, 2);
  const editor = byClass(view, 'dshcb-goal-popover');
  assert.ok(editor);
  assert.ok(containsText(editor, 'No goal set for this conversation yet.'));
  assert.equal(find(editor, element => element.type === 'textarea').props.value, '');
});

test('worktrees list, create, connect, and remove through the header menu', async () => {
  let worktrees = [{ path: '/project/.codex/worktrees/feat', branch: 'codex/feat', head: 'abcdef1234', current: false, bare: false }];
  const panel = createPanel((action, body) => {
    if (action === 'worktrees') {
      if (body.op === 'list') return jsonResponse({ worktrees });
      if (body.op === 'create') return jsonResponse({ path: '/project/.codex/worktrees/fix', branch: 'codex/fix' });
      if (body.op === 'remove') {
        worktrees = [];
        return jsonResponse({ ok: true });
      }
    }
    if (action === 'branches') {
      return jsonResponse({ branches: [{ name: 'main', current: true }, { name: 'codex/feat', current: false }] });
    }
    return success;
  }, { translations: true });
  panel.update(connection);
  let view = panel.render();
  byAria(view, 'Panel menu').props.onClick();
  view = panel.render();
  byText(view, 'Worktrees').props.onClick();
  view = await settle(panel, 2);
  assert.ok(byClass(view, 'dshcb-worktrees-modal'));
  assert.ok(containsText(view, '/project/.codex/worktrees/feat'));
  assert.ok(containsText(view, 'codex/feat'));
  assert.ok(containsText(view, 'main'));
  assert.ok(containsText(view, 'current'));
  assert.deepEqual(panel.calls.filter(call => call.action === 'worktrees' && call.body.op === 'list').at(-1).body,
    { op: 'list' });

  const nameInput = byAria(view, 'Worktree name');
  nameInput.props.onChange({ target: { value: 'Bad Name' } });
  view = panel.render();
  assert.equal(byText(byClass(view, 'dshcb-worktrees-modal'), 'Create worktree').props.disabled, true);
  byAria(view, 'Worktree name').props.onChange({ target: { value: 'fix' } });
  view = panel.render();
  byText(byClass(view, 'dshcb-worktrees-modal'), 'Create worktree').props.onClick();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'worktrees' && call.body.op === 'create').at(-1).body,
    { op: 'create', name: 'fix' });
  assert.ok(byClass(view, 'dshcb-confirm-overlay'));
  assert.ok(containsText(view, 'Created /project/.codex/worktrees/fix.'));
  byText(view, 'Connect there').props.onClick();
  view = await settle(panel, 3);
  const connectCall = panel.calls.filter(call => call.action === 'connect').at(-1);
  assert.equal(connectCall.body.alias, 'codex-vps');
  assert.equal(connectCall.body.workspace, '/project/.codex/worktrees/fix');
  assert.equal(connectCall.body.native, false, 'worktree connect keeps the current execution mode');
  assert.ok(panel.calls.some(call => call.action === 'disconnect'));
  assert.equal(byClass(view, 'dshcb-worktrees-modal'), undefined);

  byAria(panel.render(), 'Panel menu').props.onClick();
  view = panel.render();
  byText(view, 'Worktrees').props.onClick();
  view = await settle(panel, 2);
  byText(view, 'Remove').props.onClick();
  view = panel.render();
  assert.ok(containsText(view, 'Remove this worktree?'));
  byText(view, 'Remove worktree').props.onClick();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.filter(call => call.action === 'worktrees' && call.body.op === 'remove').at(-1).body,
    { op: 'remove', path: '/project/.codex/worktrees/feat' });

  panel.escape();
  view = panel.render();
  assert.equal(byClass(view, 'dshcb-worktrees-modal'), undefined);
});

test('the header menu forks the current conversation', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  byAria(view, 'Panel menu').props.onClick();
  view = panel.render();
  const fork = byText(view, 'Fork conversation');
  assert.ok(fork);
  assert.equal(fork.props.disabled, false);
  fork.props.onClick();
  view = await settle(panel, 2);
  assert.deepEqual(panel.calls.find(call => call.action === 'fork').body, { threadId: 'thread-1' });
  assert.ok(containsText(view, 'Forked this conversation.'));
});

test('a failed steer keeps text typed while the request was in flight', async () => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const panel = createPanel(action => action === 'steer' ? pending : success, { translations: true });
  panel.update({ ...connection, busy: true, capabilities: { steer: true } });
  let view = panel.render();
  byAria(view, 'Follow-up mode').props.onClick();
  view = panel.render();
  typeIntoComposer(view, 'Steer this');
  view = panel.render();
  submitMessage(view);
  view = await settle(panel, 1);
  // The user starts a new message while the steer request is still in flight.
  typeIntoComposer(view, 'Newer draft');
  release(jsonResponse({ code: 'not_running', detail: 'no active turn' }, false));
  view = await settle(panel, 3);
  assert.equal(composerTextarea(view).props.value, 'Newer draft');
  assert.ok(byClass(view, 'dshcb-queue-chip'));
  assert.ok(containsText(byClass(view, 'dshcb-queue-chip'), 'Steer this'));
});

test('overlapping attachment drops cannot exceed the limits', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update(connection);
  let view = panel.render();
  const paste = files => composerTextarea(view).props.onPaste({
    preventDefault() {},
    clipboardData: { items: files.map(file => ({ kind: 'file', type: file.type, getAsFile: () => file })) },
  });
  paste([1, 2, 3].map(index => imageFile('first-' + index + '.png')));
  paste([1, 2, 3].map(index => imageFile('second-' + index + '.png')));
  view = await settle(panel, 2);
  assert.equal(findAll(view, element => element.props?.className === 'dshcb-attachment').length, 4);
});
