import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { BridgeError, isRecord } from './errors.js';

export const MAX_CONNECTIONS = 12;
export const MAX_SAVED_THREADS = 96;
export const APPROVAL_POLICIES = ['untrusted', 'on-request', 'never'];
export const SANDBOXES = ['read-only', 'workspace-write', 'danger-full-access'];
export const NATIVE_SANDBOXES = ['workspace-write', 'danger-full-access'];

export const emptyState = () => ({ version: 4, binding: null, items: [], calls: [], settings: { connections: [], threads: [], autoApprove: false }, meta: null });

function validBinding(binding) {
  return binding === null || isRecord(binding)
    && typeof binding.alias === 'string' && typeof binding.workspace === 'string' && typeof binding.threadId === 'string'
    && (binding.commandToolEnabled === undefined || typeof binding.commandToolEnabled === 'boolean')
    && (binding.model === undefined || typeof binding.model === 'string')
    && (binding.effort === undefined || typeof binding.effort === 'string')
    && (binding.native === undefined || typeof binding.native === 'boolean')
    && (binding.approvalPolicy === undefined || APPROVAL_POLICIES.includes(binding.approvalPolicy))
    && (binding.sandbox === undefined || SANDBOXES.includes(binding.sandbox));
}

function validConnection(entry) {
  return isRecord(entry) && typeof entry.alias === 'string' && entry.alias.length > 0 && entry.alias.length <= 200
    && typeof entry.workspace === 'string' && entry.workspace.length > 0
    && (entry.native === undefined || typeof entry.native === 'boolean')
    && (entry.model === undefined || typeof entry.model === 'string')
    && (entry.effort === undefined || typeof entry.effort === 'string')
    && (entry.approvalPolicy === undefined || APPROVAL_POLICIES.includes(entry.approvalPolicy))
    && (entry.sandbox === undefined || SANDBOXES.includes(entry.sandbox))
    && (entry.lastUsedAt === undefined || typeof entry.lastUsedAt === 'number');
}

function validSettings(settings) {
  return isRecord(settings) && (settings.connections === undefined || Array.isArray(settings.connections)
    && settings.connections.every(validConnection))
    && (settings.autoApprove === undefined || typeof settings.autoApprove === 'boolean');
}

function validThread(entry) {
  return isRecord(entry) && validBinding(entry) && typeof entry.scope === 'string'
    && Number.isFinite(entry.lastUsedAt) && (entry.name === undefined || typeof entry.name === 'string')
    && (entry.preview === undefined || typeof entry.preview === 'string');
}

function currentThread(binding, items, meta) {
  if (!binding) return [];
  const name = typeof meta?.thread?.name === 'string' ? meta.thread.name.slice(0, 200) : undefined;
  const message = items.find(item => item.kind === 'user' && typeof item.text === 'string');
  return [{ ...binding, lastUsedAt: Date.now(), ...(name ? { name } : {}), ...(message ? { preview: message.text.slice(0, 240) } : {}) }];
}

function validMeta(meta) {
  return meta === null || isRecord(meta);
}

export class BridgeStore {
  #writes = Promise.resolve();

  constructor(directory) {
    this.directory = directory;
    this.file = path.join(directory, 'state.json');
  }

  async load() {
    let content;
    try {
      content = await readFile(this.file, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') return emptyState();
      throw error;
    }
    let state;
    try {
      state = JSON.parse(content);
    } catch {
      throw new BridgeError('state_invalid', 'The saved bridge state is not valid JSON.');
    }
    if (!isRecord(state) || ![1, 2, 3, 4].includes(state.version) || !validBinding(state.binding)
      || (state.version >= 2 && state.binding && typeof state.binding.scope !== 'string')
      || !Array.isArray(state.items) || !state.items.every(item => isRecord(item) && typeof item.id === 'string')
      || !Array.isArray(state.calls) || !state.calls.every(entry => Array.isArray(entry) && entry.length === 2
        && typeof entry[0] === 'string' && isRecord(entry[1])
        && (entry[1].status === 'started' || (entry[1].status === 'done' && isRecord(entry[1].result))))
      || (state.version >= 3 && (!validSettings(state.settings) || !validMeta(state.meta)))
      || (state.version === 4 && (!Array.isArray(state.settings.threads) || !state.settings.threads.every(validThread)))) {
      throw new BridgeError('state_invalid', 'The saved bridge state has an unsupported format.');
    }
    if (state.version === 1) {
      const calls = [];
      const binding = state.binding ? { ...state.binding, scope: randomUUID() } : null;
      if (binding) {
        const { alias, workspace, scope, threadId } = binding;
        for (const [key] of state.calls) {
          let ids;
          try { ids = JSON.parse(key); } catch { continue; }
          if (!Array.isArray(ids) || ids.length !== 3 || ids[0] !== threadId
            || !ids.every(id => typeof id === 'string')) continue;
          // Older receipts didn't identify the workspace. Retain their execution markers without replaying data.
          calls.push([JSON.stringify([alias, workspace, scope, ...ids]), { status: 'started' }]);
        }
      }
      return {
        version: 4, binding, items: state.items, calls,
        settings: { connections: [], threads: currentThread(binding, state.items, null), autoApprove: false }, meta: null,
      };
    }
    if (state.version === 2) {
      const connections = [];
      if (state.binding) {
        const { alias, workspace, native, model, effort } = state.binding;
        connections.push({ alias, workspace, native: native === true, model, effort, lastUsedAt: Date.now() });
      }
      return {
        version: 4, binding: state.binding, items: state.items, calls: state.calls,
        settings: { connections, threads: currentThread(state.binding, state.items, null), autoApprove: false }, meta: null,
      };
    }
    const settings = state.settings ?? { connections: [] };
    return {
      version: 4,
      binding: state.binding,
      items: state.items,
      calls: state.calls,
      settings: {
        connections: settings.connections ?? [],
        threads: state.version === 4 ? settings.threads : currentThread(state.binding, state.items, state.meta),
        autoApprove: settings.autoApprove === true,
      },
      meta: state.meta ?? null,
    };
  }

  save(state) {
    const content = JSON.stringify(state) + '\n';
    const commit = async () => {
      await mkdir(this.directory, { recursive: true, mode: 0o700 });
      const temporary = this.file + '.' + randomUUID() + '.tmp';
      try {
        await writeFile(temporary, content, { flag: 'wx', mode: 0o600 });
        await rename(temporary, this.file);
      } catch (error) {
        await unlink(temporary).catch(cleanupError => {
          if (cleanupError.code !== 'ENOENT') throw new AggregateError([error, cleanupError], 'Could not commit bridge state.');
        });
        throw error;
      }
    };
    const written = this.#writes.then(commit);
    this.#writes = written.catch(() => {
      // The calling operation receives the failure. A later update may retry the write.
    });
    return written;
  }

  async settled() {
    await this.#writes;
  }
}
