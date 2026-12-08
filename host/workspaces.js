import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { BridgeError } from './errors.js';

const MAX_DIRECTORIES = 300;

/** Resolve an absolute directory path and list its immediate subdirectories for the folder picker. */
export async function listDirectories(candidate, { limit = MAX_DIRECTORIES } = {}) {
  if (typeof candidate !== 'string' || !candidate.trim()) {
    throw new BridgeError('invalid_directory', 'Enter an absolute directory path.');
  }
  const value = candidate.trim();
  if (!path.isAbsolute(value)) {
    throw new BridgeError('invalid_directory', 'Use an absolute directory path.');
  }
  const absolute = path.normalize(value);
  let details;
  try {
    details = await stat(absolute);
  } catch {
    throw new BridgeError('invalid_directory', 'This directory does not exist.');
  }
  if (!details.isDirectory()) throw new BridgeError('invalid_directory', 'This path is not a directory.');
  const parent = path.dirname(absolute) === absolute ? null : path.dirname(absolute);
  let children;
  try {
    children = await readdir(absolute, { withFileTypes: true });
  } catch {
    throw new BridgeError('directory_unreadable', 'This directory cannot be read.');
  }
  const entries = children
    .filter(child => child.isDirectory() && !child.isSymbolicLink() && !child.name.startsWith('.'))
    .map(child => ({ name: child.name, path: path.join(absolute, child.name) }))
    .sort((left, right) => left.name.localeCompare(right.name))
    .slice(0, Math.min(Math.max(limit, 1), MAX_DIRECTORIES));
  return { path: absolute, parent, entries };
}
