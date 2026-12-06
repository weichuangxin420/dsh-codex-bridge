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

function terminalRow(view, id) {
  const row = find(view, element => element.props.terminal?.id === id);
  assert.ok(row, 'The snapshot’s terminal should render');
  return row.type(row.props);
}

test('a connected panel supports missing usage, limits alone, and current-context usage', () => {
  const panel = createPanel();
  panel.update(connection);
  assert.doesNotThrow(panel.render);

  const rateLimits = { primary: { usedPercent: 12 } };
  panel.update({ ...connection, rateLimits });
  const limitsOnly = panel.render();
  assert.ok(find(limitsOnly, element => element.children.includes('limitPrimary 12%')));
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

test('terminal output and status stay visible while SSH is disconnected', () => {
  const panel = createPanel();
  const terminals = [{
    id: 'job-1', command: 'npm run dev', workdir: '/project', status: 'running', inputOpen: true, tty: true,
    output: '\u001b[32mserver ready\u001b[0m\r\n\u001b]8;;https://example.test\u0007link\u001b]8;;\u001b\\\r<img>',
    truncated: true,
  }, {
    id: 'job-2', command: 'npm test', workdir: '/project', status: 'completed', exitCode: 0, inputOpen: false,
  }, {
    id: 'job-3', command: 'npm run build', workdir: '/project', status: 'unknown', inputOpen: false,
  }];
  panel.update({ ...connection, status: 'disconnected', terminals });
  const view = panel.render();
  assert.ok(find(view, element => element.props['aria-label'] === 'terminals'));
  const running = terminalRow(view, 'job-1');
  assert.equal(running.props.open, true);
  const log = find(running, element => element.props.label === 'terminalLog');
  assert.equal(log.props.output.text, 'server ready\nlink\n<img>');
  assert.equal(log.props.output.truncated, true);
  const stop = find(running, element => element.type === 'button' && element.children.includes('terminalStop'));
  assert.equal(stop.props.disabled, false);
  stop.props.onClick();
  assert.deepEqual(panel.requests, ['terminal_stop']);
  const completed = terminalRow(view, 'job-2');
  assert.ok(find(completed, element => element.props.role === 'status' && element.children.includes(' · exit 0')));
  assert.equal(find(completed, element => element.type === 'form'), undefined);
  assert.equal(find(completed, element => element.type === 'button'), undefined);
  const unknown = terminalRow(view, 'job-3');
  assert.ok(find(unknown, element => element.props.role === 'status' && element.children.includes('terminalUnknown')));
});

test('input and stop requests target only their terminal, independent of a busy Codex turn', async () => {
  const terminalRequests = [];
  const pending = Promise.withResolvers();
  const panel = createPanel((action, body) => {
    if (action === 'refresh') return success;
    terminalRequests.push([action, body]);
    return action === 'terminal_input' && body.id === 'pty' ? pending.promise : success;
  });
  panel.update({
    ...connection, busy: true, terminals: [
      { id: 'pty', command: 'repl', status: 'running', inputOpen: true, tty: true },
      { id: 'pipe', command: 'reader', status: 'running', inputOpen: true, tty: false },
    ],
  });
  const formOf = (view, id) => find(terminalRow(view, id), element => element.type === 'form');
  const inputEvent = input => ({ currentTarget: { elements: { terminalInput: input } }, preventDefault() {} });
  const typed = { value: '  preserve spaces  ' };
  const first = formOf(panel.render(), 'pty').props.onSubmit(inputEvent(typed));

  const busyView = panel.render();
  assert.equal(find(formOf(busyView, 'pty'), element => element.type === 'input').props.disabled, true);
  assert.equal(find(formOf(busyView, 'pipe'), element => element.type === 'input').props.disabled, false);
  const pipeInput = { value: 'pipe input' };
  await formOf(busyView, 'pipe').props.onSubmit(inputEvent(pipeInput));
  assert.equal(pipeInput.value, '');
  find(terminalRow(busyView, 'pipe'), element => element.children.includes('terminalStop')).props.onClick();

  typed.value = 'next line';
  pending.resolve(success);
  await first;
  assert.equal(typed.value, 'next line', 'An earlier response should not delete newly typed input');
  assert.deepEqual(terminalRequests, [
    ['terminal_input', { id: 'pty', text: '  preserve spaces  \r' }],
    ['terminal_input', { id: 'pipe', text: 'pipe input\n' }],
    ['terminal_stop', { id: 'pipe' }],
  ]);
});

test('an approval card describes terminal input access before it runs', () => {
  const panel = createPanel();
  const item = { kind: 'tool', id: 'call', name: 'native_command', status: 'approval', terminal: true, interactive: true };
  panel.update({ ...connection, items: [item] });
  const tool = find(panel.render(), element => element.props.item?.id === item.id);
  const renderedTool = tool.type(tool.props);
  assert.ok(find(renderedTool, element => element.children.includes('terminalInteractiveApproval')));
});
