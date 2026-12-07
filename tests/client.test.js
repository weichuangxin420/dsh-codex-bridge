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

function createPanel(reply = () => success) {
  const hooks = [];
  const requests = [];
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
    locale: { register() {}, bind: () => key => key },
    slots: {
      inject(_slot, callback) { callback(); },
      register(config, render) {
        if (config.name === 'main') panel = render();
      },
    },
  };
  runInNewContext(script, {
    window: { __ModuleLoader__: { load: module => module.factory(() => React).apply(context) } },
    EventSource: class {
      constructor() { stream = this; }
      close() {}
    },
    fetch: async (route, options) => {
      const action = route.split('/').at(-1);
      requests.push(action);
      return reply(action, JSON.parse(options.body));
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
  return {
    requests, render,
    update: state => stream.onmessage({ data: JSON.stringify(state) }),
  };
}

function find(tree, predicate) {
  if (Array.isArray(tree)) return tree.map(item => find(item, predicate)).find(Boolean);
  if (!tree || typeof tree !== 'object') return undefined;
  return predicate(tree) ? tree : find(tree.children, predicate);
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
