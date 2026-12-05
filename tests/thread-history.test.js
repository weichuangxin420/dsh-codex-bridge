import assert from 'node:assert/strict';
import test from 'node:test';
import { BridgeError } from '../host/errors.js';
import { readThreadHistory, reasoningText } from '../host/thread-history.js';

const itemEntry = item => ({ turnId: 'selected-turn', item });

test('reads newest App Server item pages and displays them oldest first', async () => {
  const calls = [];
  const rpc = {
    async request(method, params, timeout, options) {
      calls.push({ method, params, timeout, options });
      if (!params.cursor) return {
        data: [
          itemEntry({ type: 'agentMessage', id: 'answer', text: 'Done.' }),
          itemEntry({ type: 'reasoning', id: 'reason', content: [], summary: ['Read the project.', 'Checked the result.'] }),
          itemEntry({ type: 'commandExecution', id: 'shell', status: 'declined', command: 'git status' }),
          itemEntry({ type: 'mcpToolCall', id: 'mcp', status: 'failed', server: 'docs', tool: 'read' }),
        ],
        nextCursor: 'previous-page',
      };
      return {
        data: [
          itemEntry({ type: 'mcpToolCall', id: 'mcp', status: 'failed', server: 'docs', tool: 'read' }),
          itemEntry({ type: 'fileChange', id: 'patch', status: 'inProgress' }),
          itemEntry({ type: 'dynamicToolCall', id: 'local-command', status: 'completed', tool: 'local_run_command' }),
          itemEntry({ type: 'userMessage', id: 'prompt', content: [{ type: 'text', text: 'Check this.' }] }),
        ],
        nextCursor: null,
      };
    },
  };
  const items = await readThreadHistory(rpc, 'selected-thread');
  assert.deepEqual(items.map(item => [item.id, item.kind, item.status]), [
    ['prompt', 'user', undefined],
    ['local-command', 'tool', 'completed'],
    ['patch', 'tool', 'stopped'],
    ['mcp', 'tool', 'failed'],
    ['shell', 'tool', 'declined'],
    ['reason', 'reasoning', 'completed'],
    ['answer', 'assistant', undefined],
  ]);
  assert.equal(items.at(-2).text, 'Read the project.\n\nChecked the result.');
  assert.deepEqual(calls, [
    { method: 'thread/items/list', params: { threadId: 'selected-thread', limit: 8, sortDirection: 'desc' },
      timeout: 15_000, options: { fatalTimeout: false } },
    { method: 'thread/items/list', params: { threadId: 'selected-thread', limit: 8, sortDirection: 'desc', cursor: 'previous-page' },
      timeout: 15_000, options: { fatalTimeout: false } },
  ]);
  assert.equal(reasoningText([{ text: 'Legacy format.' }]), 'Legacy format.');
});

test('bounds history pages including pages lacking displayable items', async () => {
  let requestCount = 0;
  const items = await readThreadHistory({
    async request() {
      requestCount++;
      return { data: [{ turnId: 'legacy-turn', item: { id: 'unknown', type: 'unsupported' } }], nextCursor: 'page-' + requestCount };
    },
  }, 'large-thread');
  assert.deepEqual(items, []);
  assert.equal(requestCount, 12);

  requestCount = 0;
  const recent = await readThreadHistory({
    async request(_method, { limit }) {
      const start = requestCount++ * limit;
      return {
        data: Array.from({ length: limit }, (_, index) => itemEntry({
          type: 'agentMessage', id: String(start + index), text: 'Message',
        })),
        nextCursor: 'page-' + requestCount,
      };
    },
  }, 'large-thread');
  assert.equal(recent.length, 80);
  assert.equal(recent[0].id, '79');
  assert.equal(recent.at(-1).id, '0');
  assert.equal(requestCount, 10);
});

test('stops on a repeating cursor and never falls back to unbounded history', async () => {
  let requestCount = 0;
  await readThreadHistory({
    async request() {
      requestCount++;
      return { data: [], nextCursor: 'same-repeated-cursor' };
    },
  }, 'thread');
  assert.equal(requestCount, 2);

  requestCount = 0;
  const items = await readThreadHistory({
    async request(method) {
      requestCount++;
      assert.equal(method, 'thread/items/list');
      throw Object.assign(new BridgeError('codex_error', 'Unknown RPC request'), { rpcCode: -32601 });
    },
  }, 'old-server-thread');
  assert.deepEqual(items, []);
  assert.equal(requestCount, 1);

  await assert.rejects(readThreadHistory({
    async request() { throw new BridgeError('rpc_timeout', 'History timed out'); },
  }, 'thread'), { code: 'rpc_timeout' });
});
