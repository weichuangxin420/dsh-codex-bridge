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
  while (queue.length > 0 && entries.length < maxEntries) {
    const { directory, depth } = queue.shift();
    let children;
    try {
      children = await readdir(directory, { withFileTypes: true });
    } catch {
      continue;
    }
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
  return entries;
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
