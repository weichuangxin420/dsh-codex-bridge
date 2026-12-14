import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { link, lstat, mkdir, open, opendir, realpath, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isRecord } from './errors.js';
import { exposedName } from './local-tools.js';

const FILE_BYTES = 512 * 1024;
const DIRECTORY_ENTRIES = 256;
const TEMP_PREFIX = '.dsh-codex-bridge-';
const TEXT_CONTROLS = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;
const WINDOWS_DEVICE = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)(?:[ .]|$)/iu;
const METHODS = new Set([
  'fs/canonicalize', 'fs/getMetadata', 'fs/readDirectory', 'fs/readFile',
  'fs/writeFile', 'fs/remove', 'fs/createDirectory',
]);

function rpcError(rpcCode, message) {
  return Object.assign(new Error(message), { rpcCode });
}

function denied() {
  return rpcError(-32600, 'Choose a regular file or directory inside the permitted desktop workspace.');
}

function missing() {
  return rpcError(-32004, 'The requested workspace entry does not exist.');
}

function allowedName(name) {
  return exposedName(name) && !name.toLowerCase().startsWith(TEMP_PREFIX)
    && !TEXT_CONTROLS.test(name) && !/[\r\n\t]/.test(name)
    && (process.platform !== 'win32' || (!/[<>:"|?*]|[. ]$/.test(name) && !WINDOWS_DEVICE.test(name)));
}

function pathParts(root, target) {
  const relative = path.relative(root, target);
  const parts = relative ? relative.split(path.sep) : [];
  if (path.isAbsolute(relative) || parts.some(part => part === '..' || !allowedName(part))) throw denied();
  return parts;
}

function decodePath(uri) {
  if (typeof uri !== 'string' || uri.length > 8192 || !uri.startsWith('file:///') || uri.startsWith('file:////')
    || /[%](?:2f|5c|00)|[\\\u0000-\u0020]/i.test(uri)) {
    throw rpcError(-32602, 'Use an absolute local file URI.');
  }
  try {
    const parsed = new URL(uri);
    // URL normalizes dot segments, so reject them against the original spelling first.
    if (parsed.host || parsed.search || parsed.hash || uri.includes('?') || uri.includes('#')
      || /(?:^|\/)\.{1,2}(?:\/|$)/.test(decodeURIComponent(uri))) {
      throw denied();
    }
    return fileURLToPath(parsed);
  } catch (error) {
    if (error.rpcCode) throw error;
    throw rpcError(-32602, 'Use an absolute local file URI.');
  }
}

function sameEntry(left, right) {
  return left.dev === right.dev && left.ino === right.ino;
}

async function inspectPath(root, uri, signal) {
  signal?.throwIfAborted();
  const parts = pathParts(root, decodePath(uri));
  const target = path.join(root, ...parts);
  const rootEntry = await lstat(root, { bigint: true });
  if (!rootEntry.isDirectory() || path.relative(root, await realpath(root))) throw denied();
  const ancestors = [rootEntry];
  let current = root;
  let canonical = root;
  for (const [index, part] of parts.entries()) {
    current = path.join(current, part);
    let entry;
    try {
      entry = await lstat(current, { bigint: true });
    } catch (error) {
      if (error.code === 'ENOENT') return { target, relative: parts.join('/'), ancestors, remaining: parts.slice(index) };
      throw error;
    }
    if (!entry.isDirectory() && !(entry.isFile() && entry.nlink === 1n)) throw denied();
    if (index < parts.length - 1 && !entry.isDirectory()) throw denied();
    // Check the OS spelling too, including Windows short-name aliases.
    canonical = await realpath(current);
    pathParts(root, canonical);
    ancestors.push(entry);
  }
  signal?.throwIfAborted();
  return { target, canonical, relative: parts.join('/') || '.', entry: ancestors.at(-1), ancestors, remaining: [] };
}

export async function resolveNativePath(root, uri, { directory = false, signal } = {}) {
  try {
    const state = await inspectPath(root, uri, signal);
    if (!state.entry) throw missing();
    if (directory && !state.entry.isDirectory()) throw denied();
    return state.canonical;
  } catch (error) {
    throw safeError(error);
  }
}

function assertSamePath(previous, current) {
  if (previous.ancestors.length !== current.ancestors.length
    || previous.ancestors.some((entry, i) => !sameEntry(entry, current.ancestors[i]))) {
    throw rpcError(-32600, 'The workspace path changed. Request a fresh approval.');
  }
}

async function readFile(state, signal) {
  if (!state.entry) throw missing();
  if (!state.entry.isFile() || state.entry.size > FILE_BYTES) {
    throw rpcError(-32600, 'Choose a UTF-8 file no larger than 512 KiB.');
  }
  const handle = await open(state.target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const entry = await handle.stat({ bigint: true });
    if (!entry.isFile() || entry.nlink !== 1n || !sameEntry(entry, state.entry)) throw denied();
    const bytes = Buffer.alloc(FILE_BYTES + 1);
    let length = 0;
    while (length < bytes.length) {
      signal.throwIfAborted();
      const { bytesRead } = await handle.read(bytes, length, bytes.length - length, length);
      if (!bytesRead) break;
      length += bytesRead;
    }
    if (length > FILE_BYTES) throw rpcError(-32600, 'Choose a UTF-8 file no larger than 512 KiB.');
    const after = await handle.stat({ bigint: true });
    if (after.mtimeNs !== entry.mtimeNs || after.ctimeNs !== entry.ctimeNs || after.size !== entry.size || after.nlink !== 1n) {
      throw rpcError(-32600, 'The file changed while being read.');
    }
    return bytes.subarray(0, length);
  } finally {
    await handle.close();
  }
}

function decodeText(bytes) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw rpcError(-32600, 'Choose UTF-8 text without hidden control characters.');
  }
  if (TEXT_CONTROLS.test(text)) throw rpcError(-32600, 'Choose UTF-8 text without hidden control characters.');
  return text;
}

function decodeData(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(FILE_BYTES / 3) * 4) {
    throw rpcError(-32602, 'Provide base64 text no larger than 512 KiB.');
  }
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length > FILE_BYTES || bytes.toString('base64') !== value) {
    throw rpcError(-32602, 'Provide base64 text no larger than 512 KiB.');
  }
  return bytes;
}

async function replaceFile(state, bytes, verify, signal) {
  const temp = path.join(path.dirname(state.target), TEMP_PREFIX + randomUUID());
  const handle = await open(temp, 'wx', state.entry ? Number(state.entry.mode & 0o777n) : 0o666);
  try {
    try {
      await handle.writeFile(bytes);
      if (state.entry && process.platform !== 'win32') await handle.chmod(Number(state.entry.mode & 0o777n));
    } finally {
      await handle.close();
    }
    await verify();
    signal.throwIfAborted();
    // Creating a new file must fail rather than overwrite a newly appeared entry.
    if (state.entry) await rename(temp, state.target);
    else await link(temp, state.target);
  } finally {
    await unlink(temp).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}

function safeError(error) {
  if (Number.isInteger(error?.rpcCode) || error?.name === 'AbortError') return error;
  if (error?.code === 'ENOENT') return missing();
  if (['EACCES', 'EEXIST', 'EISDIR', 'ELOOP', 'ENOTDIR', 'EPERM'].includes(error?.code)) return denied();
  return rpcError(-32603, 'The local filesystem operation could not be completed.');
}

async function directoryEntries(state, signal) {
  if (!state.entry.isDirectory()) throw denied();
  const entries = [];
  let walked = 0;
  for await (const entry of await opendir(state.target)) {
    signal.throwIfAborted();
    if (++walked > DIRECTORY_ENTRIES * 8) {
      throw rpcError(-32600, 'Choose a smaller directory to list.');
    }
    if (allowedName(entry.name) && (entry.isFile() || entry.isDirectory())) {
      if (entries.length >= DIRECTORY_ENTRIES) throw rpcError(-32600, 'Choose a smaller directory to list.');
      entries.push({ fileName: entry.name, isDirectory: entry.isDirectory(), isFile: entry.isFile() });
    }
  }
  return entries.sort((a, b) => a.fileName.localeCompare(b.fileName));
}

export function createNativeFileSystem({ root, approve }) {
  return async function nativeFileSystem(method, params, signal) {
    try {
      if (!METHODS.has(method)) throw rpcError(-32601, 'This native filesystem method is not supported.');
      if (!isRecord(params)) throw rpcError(-32602, 'Provide filesystem parameters.');
      const inspect = (uri, operationSignal = signal) => inspectPath(root, uri, operationSignal);
      const state = await inspect(params.path);
      const verify = async (operationSignal = signal) => {
        assertSamePath(state, await inspect(params.path, operationSignal));
        operationSignal.throwIfAborted();
      };
      switch (method) {
        case 'fs/canonicalize':
          if (!state.entry) throw missing();
          return { path: pathToFileURL(state.canonical).href };
        case 'fs/getMetadata': {
          if (!state.entry) throw missing();
          const { size, birthtimeMs, mtimeMs } = state.entry;
          return {
            isDirectory: state.entry.isDirectory(), isFile: state.entry.isFile(), isSymlink: false,
            size: Number(size), createdAtMs: Number(birthtimeMs), modifiedAtMs: Number(mtimeMs),
          };
        }
        case 'fs/readDirectory': {
          if (!state.entry) throw missing();
          const entries = await directoryEntries(state, signal);
          await verify();
          return { entries };
        }
        case 'fs/readFile': {
          const bytes = await readFile(state, signal);
          await verify();
          decodeText(bytes);
          return { dataBase64: bytes.toString('base64') };
        }
        case 'fs/writeFile':
        case 'fs/remove': {
          const writing = method === 'fs/writeFile';
          if (params.recursive === true || state.relative === '.' || state.entry?.isDirectory()) throw denied();
          if (!state.entry && (!writing || state.remaining.length !== 1)) throw missing();
          const bytes = writing ? decodeData(params.dataBase64) : undefined;
          const old = state.entry ? await readFile(state, signal) : undefined;
          const change = {
            action: writing ? 'write' : 'remove',
            ...(old ? { before: decodeText(old) } : {}),
            ...(bytes ? { after: decodeText(bytes) } : {}),
          };
          async function verifyContents(operationSignal) {
            await verify(operationSignal);
            if (old && !old.equals(await readFile(state, operationSignal))) {
              throw rpcError(-32600, 'The file changed after approval was requested.');
            }
            await verify(operationSignal);
          }
          return await approve({
            name: 'native_file_change', path: state.relative, change,
            execute: async (operationSignal = signal) => {
              await verifyContents(operationSignal);
              operationSignal.throwIfAborted();
              if (writing) await replaceFile(state, bytes, () => verifyContents(operationSignal), operationSignal);
              else await unlink(state.target);
              return {};
            },
          }, signal);
        }
        case 'fs/createDirectory': {
          if (state.entry && state.entry.isDirectory() && params.recursive !== false) return {};
          if (state.entry) throw denied();
          if (state.remaining.length > 1 && params.recursive === false) throw missing();
          return await approve({
            name: 'native_file_change', path: state.relative, change: { action: 'mkdir' },
            execute: async (operationSignal = signal) => {
              await verify(operationSignal);
              const parts = state.relative.split('/');
              const known = state.ancestors.slice();
              for (let i = known.length; i <= parts.length; i++) {
                const dir = path.join(root, ...parts.slice(0, i));
                const uri = pathToFileURL(dir).href;
                assertSamePath({ ancestors: known }, await inspect(uri, operationSignal));
                operationSignal.throwIfAborted();
                await mkdir(dir);
                known.push(await lstat(dir, { bigint: true }));
              }
              return {};
            },
          }, signal);
        }
      }
    } catch (error) {
      throw safeError(error);
    }
  };
}
