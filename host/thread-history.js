import path from 'node:path';
import { isRecord } from './errors.js';

const MAX_HISTORY_ITEMS = 160;
const MAX_HISTORY_PAGES = 20;
const PAGE_SIZE = 8;
const MAX_MESSAGE = 36_000;
const MAX_REASONING = 24_000;
const MAX_COMMAND = 4_096;
const MAX_TOOL_NAME = 120;
const MAX_FILE_SUMMARY = 2_000;
const MAX_ITEM_ID = 256;
const MAX_ITEM_LIMIT = 2_000;
const DEFAULT_MAX_ITEMS = 240;
const DEFAULT_MAX_TEXT = 20_000;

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
  if (status === 'inProgress' || status === 'interrupted') return 'stopped';
  return 'completed';
}

function limited(value, limit) {
  return typeof value === 'string' ? value.slice(0, limit) : '';
}

function jsonOutput(value, limit) {
  if (value === undefined) return '';
  try {
    const serialized = JSON.stringify(value);
    return typeof serialized === 'string' ? serialized.slice(0, limit) : '';
  } catch {
    return '';
  }
}

const FILE_CHANGE_LABELS = { add: 'A', delete: 'D', update: 'M' };

/** A compact one-line-per-file summary of a patch's changes for history replay. */
function fileChangeSummary(changes) {
  if (!Array.isArray(changes)) return '';
  const lines = [];
  let size = 0;
  for (const change of changes) {
    if (!isRecord(change) || typeof change.path !== 'string' || !change.path) continue;
    const kind = isRecord(change.kind) && typeof change.kind.type === 'string'
      ? change.kind.type
      : typeof change.kind === 'string' ? change.kind : '';
    const label = FILE_CHANGE_LABELS[kind] ?? kind;
    let line = label ? label + ' ' + change.path : change.path;
    if (kind === 'update' && isRecord(change.kind)
      && typeof change.kind.move_path === 'string' && change.kind.move_path) {
      line += ' -> ' + change.kind.move_path;
    }
    if (size + line.length + 1 > MAX_FILE_SUMMARY) break;
    lines.push(line);
    size += line.length + 1;
  }
  return lines.join('\n');
}

/**
 * Map one App Server ThreadItem to the plugin's item shape.
 * Unknown or malformed items return null so a bad payload never breaks history replay.
 */
function historyItem(item, { maxText } = {}) {
  if (!isRecord(item) || typeof item.id !== 'string' || !item.id || item.id.length > MAX_ITEM_ID) return null;
  const { id } = item;
  const textLimit = Number.isInteger(maxText) && maxText > 0 ? maxText : null;
  const messageLimit = textLimit ?? MAX_MESSAGE;
  const reasoningLimit = textLimit ?? MAX_REASONING;
  const outputLimit = textLimit ?? MAX_MESSAGE;
  switch (item.type) {
    case 'userMessage': {
      const content = Array.isArray(item.content) ? item.content : [];
      let text = '';
      let image = false;
      for (const part of content) {
        if (!isRecord(part)) continue;
        if (part.type === 'text' && typeof part.text === 'string') text += part.text;
        else if (part.type === 'image' || part.type === 'localImage') image = true;
      }
      // An attachment-only prompt still deserves a line in the feed instead of vanishing.
      if (!text && image) text = '[image]';
      return text ? { id, kind: 'user', text: text.slice(0, messageLimit) } : null;
    }
    case 'plan':
    case 'agentMessage': {
      if (typeof item.text !== 'string' || !item.text) return null;
      return { id, kind: 'assistant', text: item.text.slice(0, messageLimit),
        ...(item.type === 'plan' ? { proposedPlan: true } : {}) };
    }
    case 'reasoning': {
      const content = reasoningText(item.content);
      const summary = reasoningText(item.summary);
      const text = content || summary;
      if (!text) return null;
      return {
        id, kind: 'reasoning', status: 'completed',
        text: text.slice(0, reasoningLimit), summary: summary.slice(0, reasoningLimit),
      };
    }
    case 'commandExecution':
      return {
        id, kind: 'tool', name: 'native_command', status: historyStatus(item.status),
        command: limited(item.command, MAX_COMMAND),
        output: limited(item.aggregatedOutput, outputLimit),
      };
    case 'fileChange':
      return {
        id, kind: 'tool', name: 'apply_patch',
        change: fileChangeSummary(item.changes), status: historyStatus(item.status),
      };
    case 'mcpToolCall': {
      const entry = {
        id, kind: 'tool',
        name: ('mcp:' + String(item.server ?? '') + '.' + String(item.tool ?? '')).slice(0, MAX_TOOL_NAME),
        status: item.error ? 'failed' : historyStatus(item.status),
      };
      const payload = item.error ?? item.result;
      if (payload !== null && payload !== undefined) entry.output = jsonOutput(payload, outputLimit);
      return entry;
    }
    case 'dynamicToolCall': {
      if (typeof item.tool !== 'string' || !item.tool) return null;
      const status = item.success === true ? 'completed' : item.success === false ? 'failed' : historyStatus(item.status);
      const entry = { id, kind: 'tool', name: item.tool.slice(0, MAX_TOOL_NAME), status };
      if (Array.isArray(item.contentItems) && item.contentItems.length > 0) {
        entry.output = jsonOutput(item.contentItems, outputLimit);
      }
      return entry;
    }
    case 'webSearch':
      return {
        id, kind: 'tool', name: 'web_search', status: 'completed',
        command: limited(item.query, 2000),
      };
    case 'imageView': {
      if (typeof item.path !== 'string' || !item.path) return null;
      return {
        id, kind: 'image', name: path.basename(item.path) || 'image',
        mime: '', size: 0, path: item.path.slice(0, MAX_COMMAND),
      };
    }
    case 'imageGeneration':
      return {
        id, kind: 'image', name: 'generated image', mime: 'image/png', size: 0,
        status: typeof item.status === 'string' && item.status ? item.status : 'completed',
        path: typeof item.savedPath === 'string' && item.savedPath ? item.savedPath : null,
        generated: true,
      };
    case 'contextCompaction':
      return { id, kind: 'notice', notice: 'compaction', text: '' };
    case 'collabAgentToolCall': {
      const tool = typeof item.tool === 'string' ? item.tool : '';
      const prompt = limited(item.prompt, 2000);
      const agentsStates = isRecord(item.agentsStates) ? item.agentsStates : {};
      return {
        id, kind: 'tool', name: ('subagent:' + tool).slice(0, MAX_TOOL_NAME),
        output: jsonOutput(agentsStates, outputLimit), status: historyStatus(item.status),
        subagent: { tool, prompt, agentsStates },
      };
    }
    case 'subAgentActivity': {
      const kind = typeof item.kind === 'string' ? item.kind : '';
      return { id, kind: 'tool', name: ('subagent:' + kind).slice(0, MAX_TOOL_NAME), status: 'completed' };
    }
    default:
      // hookPrompt, functionCallOutput, sleep, enteredReviewMode, exitedReviewMode, ...
      return null;
  }
}

function turnTimestamp(turn) {
  if (Number.isFinite(turn.startedAt)) return turn.startedAt;
  if (Number.isFinite(turn.completedAt)) return turn.completedAt;
  return null;
}

/**
 * Flatten server turns into the newest `maxItems` plugin items in ascending order.
 * Turns may arrive shuffled as long as every turn carries a usable timestamp.
 * Item text/output is capped at `maxText`; duplicate ids collapse to their latest value.
 */
export function historyItems(turns, { maxItems = DEFAULT_MAX_ITEMS, maxText = DEFAULT_MAX_TEXT } = {}) {
  const itemLimit = Number.isInteger(maxItems) && maxItems > 0
    ? Math.min(maxItems, MAX_ITEM_LIMIT) : DEFAULT_MAX_ITEMS;
  const textLimit = Number.isInteger(maxText) && maxText > 0 ? maxText : DEFAULT_MAX_TEXT;
  const ordered = [];
  const source = Array.isArray(turns) ? turns : [];
  for (let index = 0; index < source.length; index++) {
    const turn = source[index];
    if (!isRecord(turn) || !Array.isArray(turn.items)) continue;
    ordered.push({ turn, index, at: turnTimestamp(turn) });
  }
  if (ordered.length > 1 && ordered.every(entry => entry.at !== null)) {
    ordered.sort((left, right) => left.at - right.at || left.index - right.index);
  }
  // A Map keeps the first position of a repeated id while retaining its latest payload.
  const items = new Map();
  for (const { turn } of ordered) {
    for (const raw of turn.items) {
      const mapped = historyItem(raw, { maxText: textLimit });
      if (mapped) items.set(mapped.id, mapped);
    }
  }
  const all = [...items.values()];
  const truncated = all.length > itemLimit;
  return { items: truncated ? all.slice(-itemLimit) : all, truncated };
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
