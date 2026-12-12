import assert from 'node:assert/strict';
import test from 'node:test';
import { BridgeError } from '../host/errors.js';
import { historyItems, readThreadHistory, reasoningText } from '../host/thread-history.js';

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
  assert.equal(requestCount, 20);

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
  assert.equal(recent.length, 160);
  assert.equal(recent[0].id, '159');
  assert.equal(recent.at(-1).id, '0');
  assert.equal(requestCount, 20);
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

const agentsStates = { child: { status: 'running', message: 'Working' } };

test('maps extended App Server item types for history replay', () => {
  const { items, truncated } = historyItems([{
    id: 'turn-1', startedAt: 10, items: [
      { type: 'userMessage', id: 'image-prompt', content: [{ type: 'localImage', path: '/work/a.png' }] },
      { type: 'userMessage', id: 'mixed-prompt', content: [
        { type: 'text', text: 'Look: ' }, { type: 'image' },
      ] },
      { type: 'fileChange', id: 'patch', status: 'completed', changes: [
        { path: 'src/a.js', kind: { type: 'update' }, diff: '' },
        { path: 'src/b.js', kind: { type: 'add' }, diff: '' },
      ] },
      { type: 'mcpToolCall', id: 'mcp-ok', server: 'docs', tool: 'read', status: 'completed',
        result: { content: [{ type: 'text', text: 'ok' }] } },
      { type: 'mcpToolCall', id: 'mcp-fail', server: 'docs', tool: 'read', status: 'failed',
        error: { message: 'boom' } },
      { type: 'imageView', id: 'view', path: '/work/shot.png' },
      { type: 'imageGeneration', id: 'generated', status: 'generated', savedPath: '/work/out.png' },
      { type: 'contextCompaction', id: 'compact' },
      { type: 'collabAgentToolCall', id: 'collab', tool: 'spawnAgent', status: 'completed',
        prompt: 'Investigate', agentsStates },
      { type: 'subAgentActivity', id: 'activity', kind: 'completed', agentPath: 'root/child',
        agentThreadId: 'thread-2' },
      { type: 'webSearch', id: 'search', query: 'app-server protocol' },
      { type: 'plan', id: 'plan', text: 'Review the migration' },
      { type: 'hookPrompt', id: 'hook', fragments: [] },
      { type: 'functionCallOutput', id: 'call', name: 'local_read_file', output: 'ignored' },
      { type: 'sleep', id: 'sleep', durationMs: 100 },
      { type: 'enteredReviewMode', id: 'enter', review: 'ignored' },
      { type: 'exitedReviewMode', id: 'exit', review: 'ignored' },
    ],
  }]);
  assert.equal(truncated, false);
  assert.deepEqual(items.map(item => item.kind), [
    'user', 'user', 'tool', 'tool', 'tool', 'image', 'image', 'notice', 'tool', 'tool', 'tool', 'assistant',
  ]);
  assert.deepEqual(items.at(-1), { id: 'plan', kind: 'assistant', text: 'Review the migration', proposedPlan: true });
  const [imagePrompt, mixedPrompt, patch, mcpOk, mcpFail, view, generated, compact, collab, activity, search] = items;
  assert.equal(imagePrompt.text, '[image]');
  assert.equal(mixedPrompt.text, 'Look: ');
  assert.equal(patch.name, 'apply_patch');
  assert.equal(patch.change, 'M src/a.js\nA src/b.js');
  assert.equal(patch.status, 'completed');
  assert.equal(mcpOk.name, 'mcp:docs.read');
  assert.equal(mcpOk.status, 'completed');
  assert.deepEqual(JSON.parse(mcpOk.output), { content: [{ type: 'text', text: 'ok' }] });
  assert.equal(mcpFail.status, 'failed');
  assert.deepEqual(JSON.parse(mcpFail.output), { message: 'boom' });
  assert.deepEqual(
    { kind: view.kind, name: view.name, mime: view.mime, size: view.size, path: view.path },
    { kind: 'image', name: 'shot.png', mime: '', size: 0, path: '/work/shot.png' },
  );
  assert.deepEqual(
    { kind: generated.kind, name: generated.name, mime: generated.mime, status: generated.status,
      path: generated.path, generated: generated.generated },
    { kind: 'image', name: 'generated image', mime: 'image/png', status: 'generated',
      path: '/work/out.png', generated: true },
  );
  assert.deepEqual(compact, { id: 'compact', kind: 'notice', notice: 'compaction', text: '' });
  assert.equal(collab.name, 'subagent:spawnAgent');
  assert.equal(collab.status, 'completed');
  assert.deepEqual(collab.subagent, { tool: 'spawnAgent', prompt: 'Investigate', agentsStates });
  assert.deepEqual(JSON.parse(collab.output), agentsStates);
  assert.equal(activity.name, 'subagent:completed');
  assert.equal(activity.status, 'completed');
  assert.equal(search.name, 'web_search');
  assert.equal(search.command, 'app-server protocol');
  assert.equal(search.status, 'completed');
});

test('orders shuffled turns by timestamp and keeps the latest duplicate item payload', () => {
  const { items } = historyItems([
    { id: 'turn-b', startedAt: 20, items: [
      { type: 'agentMessage', id: 'answer', text: 'newer' },
      { type: 'agentMessage', id: 'closing', text: 'done' },
    ] },
    { id: 'turn-a', startedAt: 10, items: [
      { type: 'userMessage', id: 'prompt', content: [{ type: 'text', text: 'go' }] },
      { type: 'agentMessage', id: 'answer', text: 'older' },
    ] },
  ]);
  assert.deepEqual(items.map(item => item.id), ['prompt', 'answer', 'closing']);
  assert.equal(items[1].text, 'newer');
});

test('skips malformed turns and items instead of failing the replay', () => {
  assert.deepEqual(historyItems(undefined), { items: [], truncated: false });
  assert.deepEqual(historyItems([{ id: 'no-items' }]), { items: [], truncated: false });
  const { items } = historyItems([
    null,
    'not-a-turn',
    { id: 'turn', items: [
      null,
      'nope',
      { type: 'agentMessage', id: '', text: 'empty id' },
      { type: 'agentMessage', id: 'x'.repeat(300), text: 'long id' },
      { type: 'agentMessage', id: 'no-text' },
      { type: 'agentMessage', id: 'kept', text: 'fine' },
      { type: 'unsupported', id: 'unknown' },
    ] },
  ]);
  assert.deepEqual(items.map(item => [item.id, item.text]), [['kept', 'fine']]);
});

test('keeps only the newest items and clips per-item text and output', () => {
  const turns = Array.from({ length: 5 }, (_, index) => ({
    id: 'turn-' + index, startedAt: index, items: [
      { type: 'agentMessage', id: 'message-' + index, text: 'message ' + index },
    ],
  }));
  const capped = historyItems(turns, { maxItems: 2 });
  assert.equal(capped.truncated, true);
  assert.deepEqual(capped.items.map(item => item.id), ['message-3', 'message-4']);

  const clipped = historyItems([{
    id: 'turn', startedAt: 1, items: [
      { type: 'agentMessage', id: 'text', text: 'abcdefghij' },
      { type: 'commandExecution', id: 'command', command: 'ls', status: 'completed',
        aggregatedOutput: '0123456789' },
    ],
  }], { maxText: 4 });
  assert.equal(clipped.truncated, false);
  assert.equal(clipped.items[0].text, 'abcd');
  assert.equal(clipped.items[1].output, '0123');
});

test('paginated replay prefers the newest duplicate and maps extended types', async () => {
  let page = 0;
  const rpc = {
    async request() {
      page++;
      if (page === 1) {
        return {
          data: [
            { turnId: 'turn-2', item: { type: 'imageView', id: 'view', path: '/work/shot.png' } },
            { turnId: 'turn-2', item: { type: 'agentMessage', id: 'answer', text: 'newest' } },
          ],
          nextCursor: 'older-page',
        };
      }
      return {
        data: [
          { turnId: 'turn-1', item: { type: 'agentMessage', id: 'answer', text: 'older' } },
          { turnId: 'turn-1', item: { type: 'contextCompaction', id: 'compact' } },
        ],
        nextCursor: null,
      };
    },
  };
  const items = await readThreadHistory(rpc, 'thread');
  assert.deepEqual(items.map(item => item.id), ['compact', 'answer', 'view']);
  assert.deepEqual(items.map(item => item.kind), ['notice', 'assistant', 'image']);
  assert.equal(items[1].text, 'newest');
});
