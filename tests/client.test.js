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
  let cursor = 0;
  let effects = [];
  let stream;
  let panel;

  const React = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState(initial) {
      const index = cursor++;
      hooks[index] ??= { value: initial };
      const state = hooks[index];
      return [state.value, next => { state.value = typeof next === 'function' ? next(state.value) : next; }];
    },
    useRef: initial => hooks[cursor++] ??= { current: initial },
    useEffect(callback, dependencies) {
      const index = cursor++;
      const previous = hooks[index];
      if (!previous || dependencies.some((value, key) => !Object.is(value, previous[key]))) {
        hooks[index] = dependencies;
        effects.push(callback);
      }
    },
    useLayoutEffect() {},
  };
  const context = {
    effect: callback => callback(),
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
  }
  runInNewContext(script, {
    window: { __ModuleLoader__: { load: module => module.factory(() => React).apply(context) } },
    EventSource: class {
      constructor() { stream = this; }
      close() {}
    },
    FileReader: FakeFileReader,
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
    effects.forEach(effect => effect());
    return result;
  };
  render();
  return { requests, calls, locales, render, update: state => stream.onmessage({ data: JSON.stringify(state) }) };
}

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

function imageFile(name, size = 2048, type = 'image/png') {
  return { name, type, size };
}

test('a connected panel supports missing usage, limits alone, and current-context usage', () => {
  const panel = createPanel();
  panel.update(connection);
  assert.doesNotThrow(panel.render);

  const rateLimits = { primary: { usedPercent: 12 } };
  panel.update({ ...connection, rateLimits });
  const limitsOnly = panel.render();
  assert.ok(find(limitsOnly, element => element.props.className === 'dshcb-meter'));
  assert.ok(find(limitsOnly, element => element.children.includes('12%')));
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
  assert.equal(find(view, element => element.type === 'button' && element.children.includes('send')).props.disabled, true);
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

  find(view, element => element.type === 'form' && element.props.className === 'dshcb-composer')
    .props.onSubmit({ preventDefault() {} });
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
  assert.equal(picker.props.accept, 'image/*');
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
    preventDefault() {}, dataTransfer: { files: [{ name: 'notes.txt', type: 'text/plain', size: 10 }] },
  });
  view = await settle(panel, 1);
  assert.ok(containsText(byClass(view, 'dshcb-attach-error'), 'Only image files can be attached.'));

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
  assert.ok(containsText(view, 'Allow full disk writes?'));
  byText(view, 'Allow').props.onClick();
  view = await settle(panel, 1);
  assert.deepEqual(panel.calls.filter(call => call.action === 'prefs').at(-1).body, { sandbox: 'danger-full-access' });
  assert.equal(find(view, element => element.props?.['aria-label'] === 'Allow full disk writes?'), undefined);
});

test('native connections lock approval to never and hide full-access sandboxing', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    ...connection,
    binding: { ...connection.binding, native: true },
    capabilities: { native: true, approvalPolicies: ['never'], sandboxes: ['workspace-write'], slash: ['compact', 'status', 'help', 'new'] },
  });
  const view = await settle(panel, 1);
  const approval = find(view, element => element.type === 'select' && element.props['aria-label'] === 'Approval');
  assert.equal(approval.props.value, 'never');
  assert.equal(approval.props.disabled, true);
  assert.equal(approval.props.title, 'Native mode delegates tool approvals to DSH.');
  const options = findAll(approval, element => element.type === 'option').map(option => option.props.value);
  assert.deepEqual(options, ['never']);
  const sandbox = find(view, element => element.type === 'select' && element.props['aria-label'] === 'Sandbox');
  assert.deepEqual(findAll(sandbox, element => element.type === 'option').map(option => option.props.value), ['workspace-write']);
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
  // The subtitle keeps the saved target while a connection is in flight.
  assert.ok(containsText(byClass(view, 'dshcb-sub'), 'codex-vps \u00b7 /project'));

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
  assert.ok(containsText(byClass(view, 'dshcb-sub'), 'Connect to Codex'));
});

test('connecting with a saved binding shows the alias and workspace in the subtitle', async () => {
  const panel = createPanel(() => success, { translations: true });
  panel.update({
    status: 'connecting', connectionId: null, items: [],
    binding: { alias: 'codex-vps', workspace: '/project', native: false },
  });
  const view = await settle(panel, 1);
  const subtitle = byClass(view, 'dshcb-sub');
  assert.equal(subtitle.props.title, '/project');
  assert.ok(containsText(subtitle, 'codex-vps \u00b7 /project'));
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
  assert.ok(containsText(overlay, '5h limit 12%'));
  assert.ok(containsText(overlay, 'Weekly limit 34%'));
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
  find(view, element => element.type === 'form' && element.props.className === 'dshcb-composer')
    .props.onSubmit({ preventDefault() {} });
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
  find(view, element => element.type === 'form' && element.props.className === 'dshcb-composer')
    .props.onSubmit({ preventDefault() {} });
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

test('reasoning starts expanded and auto-collapses with a duration once completed', async () => {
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
  assert.equal(tree.props.open, undefined);
  assert.ok(containsText(tree, 'Thought for 1s'));

  // Clicking the summary expands the completed reasoning block again.
  find(tree, element => element.type === 'summary').props.onClick({ preventDefault() {} });
  view = panel.render();
  row = find(view, element => element.props?.item?.id === 'r1');
  tree = row.type(row.props);
  assert.equal(tree.props.open, true);
  assert.ok(containsText(tree, 'Reading the project first.'));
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

test('auto-approve asks for confirmation, persists through prefs, and rolls back on failure', async () => {
  const panel = createPanel((action, body) => action === 'prefs' && body.autoApprove !== undefined
    ? jsonResponse({ ok: true, approvalPolicy: null, sandbox: null, autoApprove: body.autoApprove })
    : success, { translations: true });
  panel.update({
    status: 'disconnected', connectionId: null, binding: null, items: [],
    settings: { connections: [], autoApprove: false },
  });
  let view = await settle(panel, 1);
  const toggle = byAria(view, 'Auto-approve local commands');
  assert.ok(toggle);
  assert.equal(toggle.props['aria-checked'], 'false');
  toggle.props.onClick();
  view = panel.render();
  assert.ok(containsText(view, 'Auto-approve every local command?'));
  assert.ok(containsText(view, 'including writing or deleting files and network operations'));

  byText(view, 'Cancel').props.onClick();
  view = panel.render();
  assert.equal(panel.calls.filter(call => call.action === 'prefs').length, 0);

  byAria(view, 'Auto-approve local commands').props.onClick();
  view = panel.render();
  byText(view, 'Enable auto-approve').props.onClick();
  view = await settle(panel, 1);
  assert.deepEqual(panel.calls.find(call => call.action === 'prefs').body, { autoApprove: true });
  assert.equal(byAria(view, 'Auto-approve local commands').props['aria-checked'], 'true');
  assert.ok(containsText(view, 'Auto-approve enabled'));

  // Turning it off is immediate and skips the danger confirmation.
  byAria(view, 'Auto-approve local commands').props.onClick();
  view = await settle(panel, 1);
  assert.deepEqual(panel.calls.filter(call => call.action === 'prefs').at(-1).body, { autoApprove: false });
  assert.equal(byAria(view, 'Auto-approve local commands').props['aria-checked'], 'false');

  // Connected panels expose the same switch, and the host allows changing it mid-turn.
  panel.update({ ...connection, busy: false, settings: { connections: [], autoApprove: true } });
  view = await settle(panel, 1);
  assert.equal(byAria(view, 'Auto-approve local commands').props.disabled, false);
  assert.equal(byAria(view, 'Auto-approve local commands').props['aria-checked'], 'true');
  panel.update({ ...connection, busy: true, items: [], settings: { connections: [], autoApprove: true } });
  view = await settle(panel, 1);
  assert.equal(byAria(view, 'Auto-approve local commands').props.disabled, false);
  byAria(view, 'Auto-approve local commands').props.onClick();
  view = await settle(panel, 1);
  assert.deepEqual(panel.calls.filter(call => call.action === 'prefs').at(-1).body, { autoApprove: false });
  assert.equal(byAria(view, 'Auto-approve local commands').props['aria-checked'], 'false');
  // Restore the disconnected panel so the rollback scenario below can enable the switch.
  panel.update({
    status: 'disconnected', connectionId: null, binding: null, items: [],
    settings: { connections: [], autoApprove: false },
  });
  await settle(panel, 1);

  // A host rejection rolls the optimistic switch back and surfaces the error.
  const failing = createPanel(() => jsonResponse({ code: 'storage_failed' }, false), { translations: true });
  failing.update({
    status: 'disconnected', connectionId: null, binding: null, items: [],
    settings: { connections: [], autoApprove: false },
  });
  view = await settle(failing, 1);
  byAria(view, 'Auto-approve local commands').props.onClick();
  view = failing.render();
  byText(view, 'Enable auto-approve').props.onClick();
  view = await settle(failing, 1);
  assert.equal(byAria(view, 'Auto-approve local commands').props['aria-checked'], 'false');
  assert.ok(containsText(view, 'The connection state could not be saved.'));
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
