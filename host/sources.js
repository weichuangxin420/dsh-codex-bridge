import path from 'node:path';
import { isRecord } from './errors.js';

const DEFAULT_LIMIT = 60;
const MAX_LIMIT = 200;
const MAX_FILE_ENTRIES = 30;
const MAX_NAME = 200;
const MAX_DESCRIPTION = 400;
const SOURCE_TIMEOUT = 8_000;
const FUZZY_TIMEOUT = 5_000;
// Optional lookups must never tear down a healthy SSH/App Server connection.
const OPTIONAL_REQUEST = { fatalTimeout: false };
const KIND_ORDER = { file: 0, dir: 1, skill: 2, plugin: 3, app: 4, branch: 5 };

function limited(value, limit) {
  return typeof value === 'string' ? value.slice(0, limit) : '';
}

function entryName(value) {
  return limited(value, MAX_NAME);
}

function description(value) {
  return limited(value, MAX_DESCRIPTION);
}

/**
 * Convert an App Server fuzzy-search path to a workspace-relative POSIX path.
 * Absolute paths outside the workspace, the workspace root itself, and empty
 * values are rejected so a mention can never point outside the project.
 */
function workspaceRelative(workspace, candidate) {
  if (typeof candidate !== 'string' || !candidate) return '';
  if (!path.isAbsolute(candidate)) {
    const normalized = path.posix.normalize(candidate.replace(/\\/g, '/')).replace(/^\.\//, '');
    if (!normalized || normalized === '.' || normalized === '..'
      || normalized.startsWith('../') || normalized.startsWith('/')) return '';
    return normalized.replace(/\/+$/, '');
  }
  const relative = path.relative(path.resolve(workspace), path.resolve(candidate)).split(path.sep).join('/');
  if (!relative || relative === '.' || relative === '..' || relative.startsWith('../')) return '';
  return relative;
}

function fuzzyEntries(response, workspace) {
  const files = Array.isArray(response?.files) ? response.files : [];
  const entries = [];
  for (const file of files) {
    if (entries.length >= MAX_FILE_ENTRIES) break;
    if (!isRecord(file)) continue;
    const candidate = typeof file.path === 'string' && file.path
      ? file.path
      : typeof file.file_name === 'string' ? file.file_name : '';
    const relative = workspaceRelative(workspace, candidate);
    if (!relative) continue;
    const kind = file.match_type === 'directory' || /[\\/]$/.test(candidate) ? 'dir' : 'file';
    const name = entryName(
      (typeof file.file_name === 'string' && file.file_name.replace(/[\\/]+$/, ''))
      || path.posix.basename(relative),
    );
    if (!name) continue;
    const entry = { kind, name, path: relative, insert: kind === 'dir' ? relative + '/' : relative };
    if (Number.isFinite(file.score)) entry.score = file.score;
    entries.push(entry);
  }
  return entries;
}

function skillEntries(response) {
  const data = Array.isArray(response?.data) ? response.data : [];
  const entries = [];
  for (const group of data) {
    if (!isRecord(group) || !Array.isArray(group.skills)) continue;
    for (const skill of group.skills) {
      if (!isRecord(skill)) continue;
      const name = entryName(skill.name);
      if (!name) continue;
      const entry = { kind: 'skill', name, insert: '$' + name };
      const summary = typeof skill.shortDescription === 'string' && skill.shortDescription
        ? skill.shortDescription
        : skill.description;
      if (typeof summary === 'string' && summary) entry.description = description(summary);
      entries.push(entry);
    }
  }
  return entries;
}

function appEntries(response) {
  const data = Array.isArray(response?.apps) ? response.apps : Array.isArray(response?.data) ? response.data : [];
  const entries = [];
  for (const app of data) {
    if (!isRecord(app)) continue;
    const name = entryName(app.runtimeName ?? app.name ?? app.id);
    if (!name) continue;
    const entry = { kind: 'app', name, insert: '@' + name };
    if (typeof app.description === 'string' && app.description) entry.description = description(app.description);
    entries.push(entry);
  }
  return entries;
}

function pluginEntries(response) {
  const marketplaces = Array.isArray(response?.marketplaces) ? response.marketplaces : [];
  const entries = [];
  for (const marketplace of marketplaces) {
    if (!isRecord(marketplace) || !Array.isArray(marketplace.plugins)) continue;
    for (const plugin of marketplace.plugins) {
      if (!isRecord(plugin)) continue;
      const name = entryName(plugin.name || plugin.id);
      if (!name) continue;
      const entry = { kind: 'plugin', name, insert: '@' + name };
      const summary = isRecord(plugin.interface)
        ? plugin.interface.shortDescription ?? plugin.interface.description
        : undefined;
      if (typeof summary === 'string' && summary) entry.description = description(summary);
      entries.push(entry);
    }
  }
  return entries;
}

function compareEntries(left, right) {
  const order = (KIND_ORDER[left.kind] ?? 99) - (KIND_ORDER[right.kind] ?? 99);
  if (order !== 0) return order;
  if (Number.isFinite(left.score) && Number.isFinite(right.score) && left.score !== right.score) {
    return right.score - left.score;
  }
  const byName = left.name.localeCompare(right.name);
  return byName !== 0 ? byName : left.insert.localeCompare(right.insert);
}

const STATIC_CACHE_TTL_MS = 60_000;

/**
 * Aggregate prompt mention sources for the composer palette.
 * Every lookup is optional: a failing source is skipped and recorded via `partial`
 * instead of failing the request, because the bridge can fall back to local traversal.
 */
export async function mentionSources(rpc, { workspace, query, signal, limit = DEFAULT_LIMIT, staticCache } = {}) {
  const needle = typeof query === 'string' ? query.trim() : '';
  // An empty query must not hit the network or the App Server.
  if (!needle) return { entries: [], partial: false };
  if (!isRecord(rpc) || typeof rpc.request !== 'function'
    || typeof workspace !== 'string' || !workspace) {
    return { entries: [], partial: false };
  }
  if (signal?.aborted) return { entries: [], partial: false };
  const size = Number.isInteger(limit) && limit > 0 ? Math.min(limit, MAX_LIMIT) : DEFAULT_LIMIT;
  const request = (method, params, timeout) => rpc.request(method, params, timeout, OPTIONAL_REQUEST);
  const now = Date.now();
  const cachedStatic = staticCache && staticCache.workspace === workspace
    && now - staticCache.at < STATIC_CACHE_TTL_MS ? staticCache : null;
  let files;
  let staticEntries;
  let staticPartial = false;
  if (cachedStatic) {
    [files] = await Promise.allSettled([
      request('fuzzyFileSearch', { roots: [workspace], query: needle }, FUZZY_TIMEOUT),
    ]);
    staticEntries = cachedStatic.entries;
    staticPartial = cachedStatic.partial;
  } else {
    let skills, apps, plugins;
    [files, skills, apps, plugins] = await Promise.allSettled([
      request('fuzzyFileSearch', { roots: [workspace], query: needle }, FUZZY_TIMEOUT),
      request('skills/list', { cwds: [workspace] }, SOURCE_TIMEOUT),
      request('app/installed', {}, SOURCE_TIMEOUT),
      request('plugin/installed', { cwds: [workspace] }, SOURCE_TIMEOUT),
    ]);
    staticEntries = [];
    if (skills.status === 'fulfilled') staticEntries.push(...skillEntries(skills.value));
    else staticPartial = true;
    if (apps.status === 'fulfilled') staticEntries.push(...appEntries(apps.value));
    else staticPartial = true;
    if (plugins.status === 'fulfilled') staticEntries.push(...pluginEntries(plugins.value));
    else staticPartial = true;
    if (staticCache && !signal?.aborted) {
      staticCache.workspace = workspace;
      staticCache.at = Date.now();
      staticCache.entries = staticEntries;
      staticCache.partial = staticPartial;
    }
  }
  if (signal?.aborted) return { entries: [], partial: false };
  let partial = staticPartial;
  const entries = [...staticEntries];
  if (files.status === 'fulfilled') entries.push(...fuzzyEntries(files.value, workspace));
  else partial = true;
  // Duplicate sources (and duplicate fuzzy hits) are common; keep the first occurrence.
  // Files and directories are keyed by relative path so distinct paths with the same basename stay visible.
  const seen = new Set();
  const unique = [];
  for (const entry of entries) {
    const key = entry.kind + '\u0000' + (entry.path ?? entry.name);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(entry);
  }
  unique.sort(compareEntries);
  return { entries: unique.slice(0, size), partial };
}
