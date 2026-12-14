import manifest from '../package.json' with { type: 'json' };
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BridgeError } from './errors.js';
import { resolveWorkspace } from './local-tools.js';
import { BridgeStore } from './store.js';

const digest = value => createHash('sha256').update(value).digest('hex');
const unavailable = () => new BridgeError('session_unbound', '请通过 ORAC 在工作区中新建 Codex 会话。');

function sanitizeModels(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const m of raw) {
    if (!m || typeof m.id !== 'string' || !m.id || m.hidden || seen.has(m.id)) continue;
    seen.add(m.id);
    const efforts = Array.isArray(m.efforts)
      ? m.efforts
        .map(e => (typeof e === 'string'
          ? { id: e, label: e }
          : (e && typeof e.id === 'string' ? { id: e.id, label: typeof e.label === 'string' ? e.label : e.id } : null)))
        .filter(Boolean)
      : [];
    out.push({
      id: m.id,
      displayName: typeof m.displayName === 'string' && m.displayName ? m.displayName : m.id,
      ...(typeof m.description === 'string' && m.description ? { description: m.description } : {}),
      ...(m.isDefault === true ? { isDefault: true } : {}),
      ...(efforts.length ? { efforts } : {}),
      ...(typeof m.defaultEffort === 'string' && m.defaultEffort ? { defaultEffort: m.defaultEffort } : {}),
    });
  }
  return out;
}

function resetTime(msOrSeconds) {
  return msOrSeconds > 1e12 ? msOrSeconds : msOrSeconds * 1000;
}

// Match the Codex panel. Only the latest request belongs to the current
// context window. The cumulative counter can span many windows.
function contextUsage(usage) {
  const usedTokens = usage?.last?.totalTokens;
  const contextWindow = usage?.contextWindow;
  if (!Number.isSafeInteger(usedTokens) || usedTokens <= 0
    || !Number.isSafeInteger(contextWindow) || contextWindow <= 0) return null;
  return { usedTokens, contextWindow };
}

function sanitizeRateWindow(entry) {
  if (!Number.isFinite(entry?.usedPercent)) return null;
  const usedPercent = Math.min(100, Math.max(0, entry.usedPercent));
  const windowDurationMins = Number.isFinite(entry.windowDurationMins) ? entry.windowDurationMins : null;
  const resetsAt = Number.isFinite(entry.resetsAt) && entry.resetsAt > 0 ? entry.resetsAt : null;
  if (resetsAt && resetTime(resetsAt) <= Date.now()) return null;
  return { usedPercent, windowDurationMins, resetsAt };
}

function sanitizeRateLimits(raw) {
  if (!raw || typeof raw !== 'object' || (raw.limitId && raw.limitId !== 'codex')) return null;
  const primary = sanitizeRateWindow(raw.primary);
  const secondary = sanitizeRateWindow(raw.secondary);
  const credits = raw.credits && typeof raw.credits === 'object'
    ? {
      hasCredits: raw.credits.hasCredits === true,
      unlimited: raw.credits.unlimited === true,
      balance: typeof raw.credits.balance === 'string' ? raw.credits.balance.slice(0, 40) : null,
    }
    : null;
  if (!primary && !secondary && !credits) return null;
  return {
    limitId: typeof raw.limitId === 'string' ? raw.limitId.slice(0, 60) : null,
    planType: typeof raw.planType === 'string' ? raw.planType.slice(0, 40) : null,
    primary,
    secondary,
    credits,
  };
}

async function saveJsonAtomic(file, value) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temp, JSON.stringify(value), { mode: 0o600, flag: 'wx' });
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true }).catch(() => {});
  }
}

// Only reuse connection preferences. The panel's thread, history, approvals
// and any full-access setting must never travel into another DSH session.
function connections(snapshot) {
  const profiles = new Map();
  const active = snapshot.connectionId ? snapshot.binding : null;
  for (const entry of [active, ...snapshot.settings.connections]) {
    if (!entry?.alias) continue;
    const native = entry.native === true;
    const settings = {
      alias: entry.alias, native, model: entry.model, effort: entry.effort,
      sandbox: native ? 'workspace-write' : 'read-only',
      approvalPolicy: native ? 'never' : 'on-request',
    };
    profiles.set(digest(JSON.stringify(settings)), settings);
  }
  return profiles;
}

/** Optional host service. Opening the ORAC picker or binding a session never starts SSH. */
export function createSessionService({ directory, snapshot, subscribe, refreshPanelLimits, createBridge, idleMs = 300_000 }) {
  const live = new Map();
  const busy = new Set();
  const lifetime = new AbortController();
  const catalogFile = path.join(directory, 'models.json');
  const catalogByAlias = new Map();
  const rateLimitsByAlias = new Map();
  const lastReads = new Map();
  const resetTimers = new Map();
  const catalogListeners = new Set();
  const metaListeners = new Set();
  let lastSavedCatalog = '';

  try {
    const saved = JSON.parse(readFileSync(catalogFile, 'utf8'));
    if (saved?.byAlias && typeof saved.byAlias === 'object') {
      for (const [alias, list] of Object.entries(saved.byAlias)) {
        const clean = sanitizeModels(list);
        if (alias && clean.length) catalogByAlias.set(alias, clean);
      }
    }
    if (saved?.rateLimitsByAlias && typeof saved.rateLimitsByAlias === 'object') {
      for (const [alias, limits] of Object.entries(saved.rateLimitsByAlias)) {
        const clean = sanitizeRateLimits(limits);
        if (alias && clean) {
          rateLimitsByAlias.set(alias, clean);
          if (Number.isFinite(limits.readAt)) lastReads.set(alias, limits.readAt);
        }
      }
    }
    if (catalogByAlias.size > 0 || rateLimitsByAlias.size > 0) {
      lastSavedCatalog = JSON.stringify(catalogData());
    }
  } catch {
    // No cached Codex model catalog yet.
  }

  let catalogSaving = Promise.resolve();
  function catalogData() {
    return {
      byAlias: Object.fromEntries(catalogByAlias),
      rateLimitsByAlias: Object.fromEntries(Array.from(rateLimitsByAlias, ([alias, limits]) =>
        [alias, { ...limits, readAt: lastReads.get(alias) }])),
    };
  }

  function persistCatalog() {
    if (lifetime.signal.aborted) return;
    const data = catalogData();
    const fp = JSON.stringify(data);
    if (fp === lastSavedCatalog) return;
    lastSavedCatalog = fp;
    const payload = { ...data, updatedAt: Date.now() };
    catalogSaving = catalogSaving.then(() => saveJsonAtomic(catalogFile, payload)).catch(() => {});
  }

  function notifyCatalog() {
    for (const fn of catalogListeners) {
      try { fn(); } catch { /* isolate listener */ }
    }
  }

  function notifyMeta(detail) {
    for (const fn of metaListeners) {
      try { fn(detail); } catch { /* isolate listener */ }
    }
  }

  function recordModels(alias, rawModels) {
    if (typeof alias !== 'string' || !alias) return false;
    const clean = sanitizeModels(rawModels);
    if (!clean.length) return false;
    const prev = catalogByAlias.get(alias);
    if (prev && JSON.stringify(prev) === JSON.stringify(clean)) return false;
    catalogByAlias.set(alias, clean);
    persistCatalog();
    notifyCatalog();
    return true;
  }

  function publishLimits(alias, clean) {
    if (!clean && !rateLimitsByAlias.has(alias)) return;
    if (clean) rateLimitsByAlias.set(alias, clean);
    else rateLimitsByAlias.delete(alias);
    scheduleReset(alias);
    persistCatalog();
    notifyMeta({ alias });
  }

  // A regular tool or model event contains the previous quota snapshot too.
  // Track actual reads across connections and deduplicate unversioned sources.
  function rateObserver() {
    let previous;
    return (alias, state) => {
      if (!alias || !state || lifetime.signal.aborted) return;
      let readAt = state.rateLimitsReadAt;
      if (!Number.isFinite(readAt)) {
        if (!state.rateLimits) return;
        const key = JSON.stringify([alias, state.rateLimits]);
        if (previous === key) return;
        previous = key;
        readAt = Math.max(Date.now(), (lastReads.get(alias) ?? 0) + 1);
      }
      if (readAt <= (lastReads.get(alias) ?? 0)) return;
      lastReads.set(alias, readAt);
      publishLimits(alias, sanitizeRateLimits(state.rateLimits));
    };
  }

  async function refreshConnected(alias) {
    for (const entry of live.values()) {
      const state = entry.bridge.snapshot();
      if (state.connectionId && (state.binding?.alias ?? entry.profile.alias) === alias
        && typeof entry.bridge.refreshRateLimits === 'function') {
        await entry.bridge.refreshRateLimits();
        return true;
      }
    }
    const panel = snapshot();
    if (panel?.connectionId && panel.binding?.alias === alias && refreshPanelLimits) {
      await refreshPanelLimits();
      return true;
    }
    return false;
  }

  function scheduleReset(alias) {
    clearTimeout(resetTimers.get(alias));
    resetTimers.delete(alias);
    const limits = rateLimitsByAlias.get(alias);
    const times = [limits?.primary, limits?.secondary].filter(w => w?.resetsAt).map(w => resetTime(w.resetsAt));
    if (!times.length) return;
    const next = Math.min(...times);
    const timer = setTimeout(() => {
      if (lifetime.signal.aborted) return;
      if (next > Date.now()) return scheduleReset(alias);
      // Drop only expired windows, even if offline. Never open SSH for a reset.
      publishLimits(alias, sanitizeRateLimits(limits));
      void refreshConnected(alias).catch(() => {});
    }, Math.min(2_147_483_647, Math.max(0, next - Date.now())));
    timer.unref?.();
    resetTimers.set(alias, timer);
  }

  for (const alias of rateLimitsByAlias.keys()) scheduleReset(alias);
  const observePanel = rateObserver();
  const syncPanelMeta = () => {
    try {
      const snap = snapshot();
      const alias = snap?.binding?.alias;
      if (alias && Array.isArray(snap.models) && snap.models.length) {
        recordModels(alias, snap.models);
      }
      observePanel(alias, snap);
    } catch { /* ignore snapshot errors */ }
  };
  syncPanelMeta();
  const unsubscribePanel = typeof subscribe === 'function' ? subscribe(syncPanelMeta) : () => {};

  function quota(alias) {
    const rateLimits = sanitizeRateLimits(rateLimitsByAlias.get(alias));
    return rateLimits ? { rateLimits, rateLimitsReadAt: lastReads.get(alias) } : {};
  }

  function profiles() {
    return Array.from(connections(snapshot()), ([id, { alias, native, model, effort }]) =>
      ({ id, alias, native, model, effort, ...quota(alias) }));
  }

  async function exclusive(sessionId, operation) {
    lifetime.signal.throwIfAborted();
    if (typeof sessionId !== 'string' || !sessionId) throw unavailable();
    if (busy.has(sessionId)) throw new BridgeError('turn_busy', '当前 Codex 会话仍在执行，请稍后重试。');
    busy.add(sessionId);
    try {
      return await operation(new BridgeStore(path.join(directory, digest(sessionId))));
    } finally {
      busy.delete(sessionId);
    }
  }

  function bind({ sessionId, workspace, profileId }) {
    return exclusive(sessionId, async store => {
      const profile = connections(snapshot()).get(profileId);
      if (!profile) throw new BridgeError('profile_missing', '桥接连接已变更，请重新选择 Codex 主机。');
      const saved = await store.load();
      if (saved.binding || saved.settings.connections.length) {
        throw new BridgeError('session_bound', '该会话已绑定 Codex 主机。');
      }
      saved.settings.connections = [{ ...profile, workspace: await resolveWorkspace(workspace) }];
      await store.save(saved);
    });
  }

  async function release(id, entry) {
    clearTimeout(entry.timer);
    entry.unsubModels?.();
    if (live.get(id) === entry) {
      live.delete(id);
      notifyMeta({ sessionId: id });
    }
    await entry.bridge.dispose();
  }

  function models(alias) {
    const seen = new Map();
    const add = list => {
      for (const m of sanitizeModels(list)) {
        if (!seen.has(m.id)) seen.set(m.id, m);
      }
    };
    for (const entry of live.values()) {
      const state = entry.bridge.snapshot();
      const entryAlias = state.binding?.alias ?? entry.profile?.alias;
      if (alias && entryAlias !== alias) continue;
      add(state.models);
    }
    const panelSnap = snapshot();
    if (!alias || panelSnap?.binding?.alias === alias) add(panelSnap?.models);
    if (alias) {
      add(catalogByAlias.get(alias));
    } else {
      for (const list of catalogByAlias.values()) add(list);
    }
    return Array.from(seen.values());
  }

  function onCatalogChange(listener) {
    if (typeof listener !== 'function') return () => {};
    catalogListeners.add(listener);
    return () => { catalogListeners.delete(listener); };
  }

  function onMetaChange(listener) {
    if (typeof listener !== 'function') return () => {};
    metaListeners.add(listener);
    return () => { metaListeners.delete(listener); };
  }

  async function info(sessionId, { skipModels = false } = {}) {
    if (typeof sessionId !== 'string' || !sessionId) return null;
    const entry = live.get(sessionId);
    if (entry) {
      const state = entry.bridge.snapshot();
      const b = state.binding ?? entry.profile;
      const alias = b?.alias ?? entry.profile?.alias;
      const availableModels = skipModels ? [] : models(alias).map(m => m.id);
      return {
        alias,
        model: b?.model ?? entry.profile?.model,
        effort: b?.effort ?? entry.profile?.effort,
        native: entry.profile?.native === true,
        connected: Boolean(state.connectionId),
        connectionStatus: state.status ?? (state.connectionId ? 'connected' : 'disconnected'),
        contextUsage: contextUsage(state.usage),
        ...(availableModels.length ? { availableModels } : {}),
        ...quota(alias),
      };
    }
    try {
      const saved = await new BridgeStore(path.join(directory, digest(sessionId))).load();
      const profile = saved.binding ?? saved.settings.connections[0];
      if (!profile) return null;
      const availableModels = skipModels ? [] : models(profile.alias).map(m => m.id);
      return {
        alias: profile.alias,
        model: profile.model,
        effort: profile.effort,
        native: profile.native === true,
        connected: false,
        connectionStatus: 'disconnected',
        contextUsage: contextUsage(saved.meta?.usage),
        ...(availableModels.length ? { availableModels } : {}),
        ...quota(profile.alias),
      };
    } catch {
      return null;
    }
  }

  function run({ sessionId, workspace, text, images, files, model, effort, signal }, hooks) {
    return exclusive(sessionId, async store => {
      const stop = AbortSignal.any([lifetime.signal, signal]);
      stop.throwIfAborted();
      let entry = live.get(sessionId);
      if (entry) clearTimeout(entry.timer);
      let reuse = false;
      try {
        const root = await resolveWorkspace(workspace);
        if (!entry) {
          const saved = await store.load();
          const profile = saved.binding ?? saved.settings.connections[0];
          if (!profile) throw unavailable();
          stop.throwIfAborted();
          saved.settings.autoApprove = false;
          const sessionBridge = createBridge({
            store, saved, strictResume: true, reconnectMax: 0, persistItems: false,
            onAssistant: (...args) => entry.message?.(...args),
          });
          const observeSession = rateObserver();
          let connectionStatus;
          let lastContext;
          const syncSessionMeta = () => {
            const st = sessionBridge.snapshot();
            const current = contextUsage(st.usage);
            const statusChanged = st.status !== connectionStatus;
            if (statusChanged || current?.usedTokens !== lastContext?.usedTokens
              || current?.contextWindow !== lastContext?.contextWindow) {
              connectionStatus = st.status;
              lastContext = current;
              notifyMeta(statusChanged ? { sessionId } : { sessionId, contextOnly: true });
            }
            const alias = st.binding?.alias ?? profile.alias;
            if (alias && Array.isArray(st.models) && st.models.length) recordModels(alias, st.models);
            observeSession(alias, st);
          };
          entry = {
            profile,
            bridge: sessionBridge,
            unsubModels: typeof sessionBridge.subscribe === 'function' ? sessionBridge.subscribe(syncSessionMeta) : undefined,
          };
          live.set(sessionId, entry);
          syncSessionMeta();
        }
        const { bridge, profile } = entry;
        if (profile.workspace !== root) {
          throw new BridgeError('workspace_changed', '工作区路径已变更，请新建 Codex 会话。');
        }
        stop.throwIfAborted();
        if (!bridge.snapshot().connectionId) {
          const cancel = () => { void bridge.disconnect().catch(() => {}); };
          stop.addEventListener('abort', cancel, { once: true });
          try {
            await bridge.connect(profile);
          } finally {
            stop.removeEventListener('abort', cancel);
          }
          if (typeof bridge.refreshMeta === 'function') {
            void bridge.refreshMeta().catch(() => {});
          }
        }
        stop.throwIfAborted();
        if (typeof bridge.setModel === 'function' && (model || effort)) {
          const snap = bridge.snapshot();
          const current = snap.binding;
          const targetModel = model || current?.model;
          const catalogEntry = Array.isArray(snap.models) ? snap.models.find(m => m.id === targetModel) : undefined;
          let targetEffort = effort ?? current?.effort;
          if (catalogEntry && Array.isArray(catalogEntry.efforts) && catalogEntry.efforts.length
            && targetEffort && !catalogEntry.efforts.some(e => e.id === targetEffort)) {
            targetEffort = catalogEntry.defaultEffort ?? catalogEntry.efforts[0]?.id;
          }
          if (targetModel && (targetModel !== current?.model || targetEffort !== current?.effort)) {
            await bridge.setModel({ model: targetModel, ...(targetEffort ? { effort: targetEffort } : {}) });
          }
        }
        stop.throwIfAborted();
        await runTurn(entry, { text, images, files, signal: stop }, hooks);
        reuse = !stop.aborted && !!bridge.snapshot().connectionId;
      } finally {
        if (entry) {
          if (!reuse) await release(sessionId, entry);
          else {
            entry.timer = setTimeout(() => { void release(sessionId, entry).catch(() => {}); }, idleMs);
            entry.timer.unref?.();
          }
        }
      }
    });
  }

  // ORAC injects new user input into a Codex turn that is still running. This
  // deliberately bypasses `exclusive`: the run that owns the session is already
  // the only writer, and it keeps the busy lock for the whole remote turn.
  async function steer(sessionId, texts) {
    lifetime.signal.throwIfAborted();
    if (typeof sessionId !== 'string' || !sessionId) throw unavailable();
    if (!busy.has(sessionId)) throw new BridgeError('not_running', '当前 Codex 会话没有运行中的回合。');
    const entry = live.get(sessionId);
    if (!entry) throw new BridgeError('not_running', '当前 Codex 会话没有运行中的回合。');
    const current = entry.bridge.snapshot();
    const connectionId = current?.connectionId;
    const threadId = current?.binding?.threadId;
    if (!connectionId || !threadId) throw new BridgeError('not_running', '当前 Codex 会话没有运行中的回合。');
    return entry.bridge.steer(Array.isArray(texts) ? texts : [texts], { connectionId, threadId });
  }

  function state(sessionId) {
    if (typeof sessionId !== 'string' || !sessionId) return null;
    const entry = live.get(sessionId);
    if (!entry) return null;
    const current = entry.bridge.snapshot();
    return {
      running: busy.has(sessionId),
      connectionId: current?.connectionId ?? null,
      threadId: current?.binding?.threadId ?? null,
      model: current?.binding?.model ?? null,
      effort: current?.binding?.effort ?? null,
    };
  }

  async function dispose() {
    lifetime.abort();
    for (const timer of resetTimers.values()) clearTimeout(timer);
    resetTimers.clear();
    unsubscribePanel?.();
    catalogListeners.clear();
    metaListeners.clear();
    await Promise.allSettled(Array.from(live, ([id, entry]) => release(id, entry)));
    await catalogSaving;
  }

  async function refreshQuota(sessionId) {
    const binding = await info(sessionId, { skipModels: true });
    if (!binding) throw new Error('未绑定 VPS Codex 会话。');
    return refreshConnected(binding.alias);
  }

  function diagnostics() {
    const states = [snapshot(), ...Array.from(live.values(), entry => entry.bridge.snapshot())];
    return {
      online: states.filter(state => state?.connectionId).length,
      catalogBytes: Buffer.byteLength(JSON.stringify(catalogData())),
      error: states.find(state => state?.error?.code)?.error.code ?? null,
    };
  }

  async function prune(validSessionIds) {
    if (!directory || !validSessionIds) return 0;
    const keep = new Set(Array.from(validSessionIds, id => digest(id)));
    for (const id of live.keys()) keep.add(digest(id));
    for (const id of busy) keep.add(digest(id));
    let removed = 0;
    try {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        if (!entry.isDirectory() || !/^[0-9a-f]{64}$/u.test(entry.name) || keep.has(entry.name)) continue;
        await rm(path.join(directory, entry.name), { recursive: true, force: true }).catch(() => {});
        removed += 1;
      }
    } catch {
      // Directory may not exist yet.
    }
    return removed;
  }

  return { version: manifest.version, apiVersion: 2, diagnostics, supportsFiles: true, refreshQuota, profiles, models, onCatalogChange, onMetaChange, info, bind, run, steer, state, prune, dispose };
}

// send() acknowledges turn/start. Keep listening until completion or disconnect.
// Only terminal text and tool progress go to DSH. No executable DSH tool calls.
async function runTurn(entry, { text, images, files, signal }, { emit, approve, ask }) {
  const { bridge } = entry;
  const initial = bridge.snapshot();
  let lastDiff = initial.diff;
  const seen = new WeakMap(initial.items.map(item => [item, item.status]));
  const seenOutput = new WeakMap(initial.items.map(item => [item, item.liveOutput?.text ?? '']));
  const seenReasoning = new WeakMap(initial.items.map(item => [
    item,
    (typeof item.text === 'string' && item.text ? item.text : (typeof item.summary === 'string' ? item.summary : '')).length,
  ]));
  const pending = new Map();
  const replies = new Set();
  const done = Promise.withResolvers();
  let started = false;
  let stopping;
  const interrupt = () => {
    stopping = bridge.stop().catch(() => {});
    done.resolve();
  };
  const interact = (item, request, fallback, reply) => {
    const controller = new AbortController();
    pending.set(item, controller);
    const active = AbortSignal.any([controller.signal, signal]);
    const replyTask = Promise.resolve().then(() => request(item, active)).catch(() => fallback).then(value => {
      if (!active.aborted) reply(value);
    }).catch(error => {
      if (!['approval_expired', 'question_expired'].includes(error.code)) done.resolve(error);
    });
    replies.add(replyTask);
    void replyTask.then(() => replies.delete(replyTask));
  };
  const syncItems = state => {
    for (const item of state.items) {
      if (item.kind === 'reasoning') {
        const content = (typeof item.text === 'string' && item.text) ? item.text : (typeof item.summary === 'string' ? item.summary : '');
        const prevLen = seenReasoning.get(item) ?? 0;
        if (content.length > prevLen) {
          seenReasoning.set(item, content.length);
          emit({ type: 'reasoning', text: content.slice(prevLen) });
        }
        continue;
      }
      if (item.kind !== 'tool') continue;
      const statusChanged = seen.get(item) !== item.status;
      const liveText = item.status === 'running' && typeof item.liveOutput?.text === 'string' ? item.liveOutput.text : '';
      const outputChanged = !statusChanged && liveText.length > 0 && seenOutput.get(item) !== liveText;
      if (!statusChanged && !outputChanged) continue;
      seen.set(item, item.status);
      if (liveText) seenOutput.set(item, liveText);
      const { id, name, status, command, path: targetPath, output, change } = item;
      const effectiveOutput = status === 'running' && liveText ? liveText : output;
      emit({
        type: 'tool',
        id,
        name,
        status,
        ...(statusChanged ? {} : { statusChanged: false }),
        ...(command ? { command } : {}),
        ...(targetPath ? { path: targetPath } : {}),
        ...(effectiveOutput ? { output: effectiveOutput } : {}),
        ...(change ? { diff: { path: targetPath || '', before: change.before, after: change.after } } : {}),
      });
      if (statusChanged && status === 'approval' && state.busy) {
        interact(item, approve, false, allow => bridge.decide(id, allow === true));
      }
    }
  };

  entry.message = (id, text, complete) => emit({ type: 'text', id, text, complete });
  const unsubscribe = bridge.subscribe(() => {
    const state = bridge.snapshot();
    if (state.diff && state.diff !== lastDiff && !state.diff.truncated && typeof state.diff.patch === 'string') {
      lastDiff = state.diff;
      emit({ type: 'turn-diff', patch: state.diff.patch });
    }
    for (const [item, controller] of pending) {
      if (item === state.inputRequest || (item.status === 'approval' && state.busy)) continue;
      pending.delete(item);
      controller.abort();
    }
    if (started || state.busy) syncItems(state);
    if (!state.busy) {
      if (started) done.resolve(state.error
        ? new BridgeError(state.error.code, state.error.detail)
        : !state.connectionId ? new BridgeError('disconnected', 'Codex 连接已断开。') : undefined);
      return;
    }
    started = true;
    const input = state.inputRequest;
    if (input && !pending.has(input)) {
      interact(input, ask, {}, answers => bridge.answer({ id: input.id, answers, action: 'decline' }));
    }
  });
  signal.addEventListener('abort', interrupt, { once: true });
  try {
    await bridge.send(text, images, files, undefined, {
      connectionId: initial.connectionId, threadId: initial.binding.threadId,
    });
    const failure = await done.promise;
    signal.throwIfAborted();
    if (failure) throw failure;
    const usage = bridge.snapshot().usage;
    if (usage?.last && usage !== initial.usage) emit({ type: 'usage', usage: usage.last });
  } finally {
    unsubscribe();
    entry.message = undefined;
    signal.removeEventListener('abort', interrupt);
    for (const controller of pending.values()) controller.abort();
    // Let DSH record the outcome of a cancelled approval inside the open turn.
    await Promise.allSettled([stopping, ...replies]);
  }
}
