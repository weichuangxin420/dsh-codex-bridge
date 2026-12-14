import { readdir } from 'node:fs/promises';
import path from 'node:path';

/** Directories that never produce useful prompt mentions and can be large to walk. */
const SKIP_DIRECTORIES = new Set([
  '.git', '.hg', '.svn', '.DS_Store', 'node_modules', 'bower_components',
  '.pnpm-store', '.yarn', 'dist', 'build', 'out', 'coverage', '.next', '.nuxt',
  '.turbo', '.cache', '.parcel-cache', 'target', 'vendor', '.venv', 'venv',
  '__pycache__', '.idea', '.vscode', 'Pods', 'DerivedData', '.build',
]);

const DEFAULT_MAX_ENTRIES = 60_000;
const DEFAULT_MAX_DEPTH = 9;

const READDIR_BATCH = 8;

/**
 * Collect bounded, read-only workspace entries for the composer @ mention popup.
 * Symbolic links are skipped so a mention list can never leave the workspace root.
 */
export async function collectWorkspaceEntries(root, {
  maxEntries = DEFAULT_MAX_ENTRIES,
  maxDepth = DEFAULT_MAX_DEPTH,
} = {}) {
  const entries = [];
  const queue = [{ directory: root, depth: 0 }];
  let head = 0;
  while (head < queue.length && entries.length < maxEntries) {
    const batch = queue.slice(head, head + READDIR_BATCH);
    head += batch.length;
    const listings = await Promise.all(batch.map(async item => {
      try {
        return { ...item, children: await readdir(item.directory, { withFileTypes: true }) };
      } catch {
        return { ...item, children: null };
      }
    }));
    for (const { directory, depth, children } of listings) {
      if (!children || entries.length >= maxEntries) continue;
      children.sort((left, right) => left.name.localeCompare(right.name));
      for (const child of children) {
        if (entries.length >= maxEntries) break;
        const name = child.name;
        const absolute = path.join(directory, name);
        const relative = path.relative(root, absolute).split(path.sep).join('/');
        if (child.isSymbolicLink()) continue;
        if (child.isDirectory()) {
          if (SKIP_DIRECTORIES.has(name)) continue;
          entries.push({ path: relative, kind: 'dir' });
          if (depth + 1 < maxDepth) queue.push({ directory: absolute, depth: depth + 1 });
          continue;
        }
        if (!child.isFile()) continue;
        entries.push({ path: relative, kind: 'file' });
      }
    }
  }
  return entries;
}

// Quick Open ranks direct path and filename matches ahead of abbreviations. The
// ordinary @ picker continues to use literal matching across all mention sources.
export function searchProjectEntries(entries, query, limit) {
  const needle = query.trim().toLowerCase();
  if (!needle) return entries.slice(0, limit); // Collected breadth-first.
  function rank(value) {
    const name = value.slice(value.lastIndexOf('/') + 1);
    if (value === needle || name === needle) return 0;
    if (name.startsWith(needle)) return 1;
    if (name.includes(needle)) return 2;
    if (value.includes(needle)) return 3;
    // Ordered subsequence matching, preferring fewer skipped characters.
    let next = 0;
    let gaps = 0;
    for (const ch of needle) {
      const index = value.indexOf(ch, next);
      if (index < 0) return -1;
      if (next) gaps += index - next;
      next = index + ch.length;
    }
    return 4 + gaps;
  }
  const hits = [];
  for (const entry of entries) {
    const score = rank(entry.path.toLowerCase());
    if (score >= 0) hits.push({ entry, score });
  }
  return hits.sort((a, b) => a.score - b.score || a.entry.path.length - b.entry.path.length
    || a.entry.path.localeCompare(b.entry.path)).slice(0, limit).map(hit => hit.entry);
}

/** Return entries matching a case-insensitive path query, keeping files and directories together. */
export function filterWorkspaceEntries(entries, query, limit) {
  const needle = String(query ?? '').trim().toLowerCase();
  if (!needle) return entries.slice(0, limit);
  return entries
    .filter(entry => entry.path.toLowerCase().includes(needle))
    .sort((left, right) => left.path.split('/').length - right.path.split('/').length
      || left.path.localeCompare(right.path))
    .slice(0, limit);
}
