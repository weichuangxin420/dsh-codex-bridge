import { isRecord } from './errors.js';

const MAX_HISTORY_ITEMS = 80;
const MAX_HISTORY_PAGES = 12;
const PAGE_SIZE = 8;
const MAX_MESSAGE = 36_000;
const MAX_REASONING = 24_000;

export function reasoningText(parts) {
  if (!Array.isArray(parts)) return '';
  return parts.map(part => {
    if (typeof part === 'string') return part;
    if (!isRecord(part)) return '';
    if (typeof part.text === 'string') return part.text;
    return typeof part.content === 'string' ? part.content : '';
  }).filter(Boolean).join('\n\n').trim();
}

function historyStatus(status) {
  if (status === 'declined' || status === 'failed') return status;
  return status === 'inProgress' ? 'stopped' : 'completed';
}

function historyItem(item) {
  if (!isRecord(item) || typeof item.id !== 'string' || !item.id || item.id.length > 256) return null;
  const { id } = item;
  if (item.type === 'userMessage') {
    const text = Array.isArray(item.content)
      ? item.content.map(part => isRecord(part) && typeof part.text === 'string' ? part.text : '').join('')
      : '';
    return text ? { id, kind: 'user', text: text.slice(0, MAX_MESSAGE) } : null;
  }
  if (item.type === 'agentMessage' && typeof item.text === 'string' && item.text) {
    return { id, kind: 'assistant', text: item.text.slice(0, MAX_MESSAGE) };
  }
  if (item.type === 'reasoning') {
    const text = reasoningText(item.content) || reasoningText(item.summary);
    return text ? { id, kind: 'reasoning', status: 'completed', text: text.slice(0, MAX_REASONING) } : null;
  }
  if (item.type === 'commandExecution') {
    return {
      id, kind: 'tool', name: 'native_command', status: historyStatus(item.status),
      command: typeof item.command === 'string' ? item.command.slice(0, 4096) : '',
      output: typeof item.aggregatedOutput === 'string' ? item.aggregatedOutput.slice(0, MAX_MESSAGE) : '',
    };
  }
  if (item.type === 'fileChange') {
    return { id, kind: 'tool', name: 'apply_patch', status: historyStatus(item.status) };
  }
  if (item.type === 'mcpToolCall') {
    const name = ('mcp:' + String(item.server ?? '') + '.' + String(item.tool ?? '')).slice(0, 120);
    return { id, kind: 'tool', name, status: historyStatus(item.status) };
  }
  if (item.type === 'dynamicToolCall' && typeof item.tool === 'string') {
    return { id, kind: 'tool', name: item.tool.slice(0, 120), status: historyStatus(item.status) };
  }
  if (item.type === 'webSearch') {
    return {
      id, kind: 'tool', name: 'web_search', status: 'completed',
      command: typeof item.query === 'string' ? item.query.slice(0, 2000) : '',
    };
  }
  return null;
}

export async function readThreadHistory(rpc, threadId) {
  const items = new Map();
  const cursors = new Set();
  let cursor;
  for (let page = 0; page < MAX_HISTORY_PAGES && items.size < MAX_HISTORY_ITEMS; page++) {
    let response;
    try {
      // The App Server sorts across the thread when turnId is omitted.
      response = await rpc.request('thread/items/list', {
        threadId, limit: PAGE_SIZE, sortDirection: 'desc', ...(cursor ? { cursor } : {}),
      }, 15_000, { fatalTimeout: false });
    } catch (error) {
      if (page === 0 && (error?.rpcCode === -32601 || (error?.code === 'codex_error'
        && /method not found|unknown method|unknown variant `thread\/items\/list`/iu.test(error.message)))) {
        return [];
      }
      throw error;
    }
    if (!Array.isArray(response?.data)) break;
    for (const entry of response.data.slice(0, PAGE_SIZE)) {
      const item = historyItem(entry?.item);
      if (item && !items.has(item.id)) items.set(item.id, item);
      if (items.size === MAX_HISTORY_ITEMS) break;
    }
    cursor = response.nextCursor;
    if (typeof cursor !== 'string' || !cursor || cursors.has(cursor)) break;
    cursors.add(cursor);
  }
  return [...items.values()].reverse();
}
