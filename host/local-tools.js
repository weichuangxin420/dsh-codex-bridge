import { constants } from 'node:fs';
import { open, opendir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { BridgeError, isRecord } from './errors.js';

const FILE_BYTES = 24 * 1024;
const PREVIEW_BYTES = 1024 * 1024;
const LIST_LIMIT = 150;
const OUTPUT_CHARS = 12 * 1024;
const COMMAND_BYTES = 8 * 1024;
const COMMAND_TIMEOUT = 180;
const MAX_COMMAND_TIMEOUT = 600;
const COMMAND_DISPLAY_CONTROLS = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\p{Cf}\u2028\u2029]|\r(?!\n)/u;
const BLOCKED = new Set(['.git', '.ssh', '.aws', '.codex', '.dsh', '.npmrc', '.netrc', 'node_modules']);

export function exposedName(name) {
  const lower = name.toLowerCase();
  return !BLOCKED.has(lower)
    && !(lower === '.env' || (lower.startsWith('.env.') && !/\.(example|sample|template)$/.test(lower)))
    && !/\.(pem|p12|pfx|key)$/.test(lower);
}

function within(root, value) {
  const rel = path.relative(root, value);
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
}

function segments(value) {
  if (typeof value !== 'string' || !value || value.length > 1024 || /[\x00-\x1f:]/.test(value)
    || path.posix.isAbsolute(value) || path.win32.isAbsolute(value)) {
    throw new BridgeError('invalid_path', 'Use a relative workspace path.');
  }
  const parts = value.split(/[\\/]/).filter(part => part !== '' && part !== '.');
  if (parts.some(part => part === '..' || !exposedName(part) || (process.platform === 'win32' && /[. ]$/.test(part)))) {
    throw new BridgeError('invalid_path', 'The path is outside the permitted workspace files.');
  }
  return parts;
}

export async function resolveWorkspace(workspace) {
  if (typeof workspace !== 'string' || workspace.length > 2048 || !path.isAbsolute(workspace) || /[\x00-\x1f]/.test(workspace)) {
    throw new BridgeError('invalid_workspace', 'Choose an absolute directory on this computer.');
  }
  const canonical = await realpath(workspace);
  if (!(await stat(canonical)).isDirectory()) {
    throw new BridgeError('invalid_workspace', 'The workspace must be a directory.');
  }
  return canonical;
}

async function resolveEntry(root, relative) {
  const canonical = await realpath(path.join(root, ...segments(relative)));
  if (!within(root, canonical) || path.relative(root, canonical).split(path.sep).some(part => !exposedName(part))) {
    throw new BridgeError('invalid_path', 'The path resolves outside the permitted workspace files.');
  }
  return canonical;
}

function declaredTool(name, description, properties = {}, required = []) {
  return { name, description, deferLoading: false, inputSchema: { type: 'object', properties, required, additionalProperties: false } };
}

const relativePath = { type: 'string', description: 'A relative path inside the desktop workspace. Use "." for the root.' };
export const toolDefinitions = [
  declaredTool('local_git_status', 'Get the Git status of the workspace on the desktop.'),
  declaredTool('local_list_files', 'List a directory on the desktop. The default is the workspace root.', { path: relativePath }),
  declaredTool('local_read_file', 'Read a UTF-8 file in the desktop workspace. Contents may be truncated.', { path: relativePath }, ['path']),
  declaredTool('local_run_tests', 'Run a standard project test command on the desktop. This requires the user to approve the exact command.', {
    preset: { type: 'string', enum: ['npm-test', 'maven-test'] },
    path: relativePath,
  }, ['preset']),
  declaredTool('local_run_command', 'Run a command in the local DSH shell, in the selected desktop workspace. Use syntax for the desktop operating system. The user approves each exact command and directory. Interactive commands are unsupported.', {
    command: { type: 'string', minLength: 1, maxLength: COMMAND_BYTES, description: 'Exact command to run in the local shell.' },
    path: relativePath,
    timeoutSeconds: { type: 'integer', minimum: 1, maximum: MAX_COMMAND_TIMEOUT, description: 'Execution timeout in seconds. Defaults to 180.' },
  }, ['command']),
];

function argumentsOf(name, args) {
  const schema = toolDefinitions.find(tool => tool.name === name)?.inputSchema;
  if (!schema) throw new BridgeError('unknown_tool', 'This desktop tool is not registered.');
  if (!isRecord(args) || schema.required.some(key => !Object.hasOwn(args, key))
    || Object.keys(args).some(key => !Object.hasOwn(schema.properties, key))) {
    throw new BridgeError('invalid_arguments', 'The tool arguments do not match its schema.');
  }
  return args;
}

async function verifyEntry(root, relative, expected, signal) {
  signal.throwIfAborted();
  if (await resolveEntry(root, relative) !== expected) {
    throw new BridgeError('invalid_path', 'The workspace entry changed before execution.');
  }
  signal.throwIfAborted();
}

async function listDirectory(directory, signal, offset = 0) {
  const entries = [];
  let truncated = false;
  for await (const entry of await opendir(directory)) {
    signal.throwIfAborted();
    if (!exposedName(entry.name) || !(entry.isFile() || entry.isDirectory())) continue;
    if (offset > 0) { offset--; continue; }
    if (entries.length === LIST_LIMIT) {
      truncated = true;
      break;
    }
    entries.push({ name: entry.name, type: entry.isDirectory() ? 'directory' : 'file' });
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  return { entries, truncated };
}

async function readText(file, root, relative, signal, limit = FILE_BYTES) {
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = await handle.stat({ bigint: true });
    if (!opened.isFile()) throw new BridgeError('invalid_path', 'Choose a regular file.');
    await verifyEntry(root, relative, file, signal);
    const current = await stat(file, { bigint: true });
    if (opened.dev !== current.dev || opened.ino !== current.ino) {
      throw new BridgeError('invalid_path', 'The opened file no longer matches the workspace entry.');
    }
    const bytes = Buffer.alloc(limit + 1);
    let length = 0;
    while (length < bytes.length) {
      signal.throwIfAborted();
      const { bytesRead } = await handle.read(bytes, length, bytes.length - length, length);
      if (bytesRead === 0) break;
      length += bytesRead;
    }
    const truncated = length > limit;
    const content = bytes.subarray(0, Math.min(length, limit));
    if (content.includes(0)) throw new BridgeError('invalid_text', 'This tool reads UTF-8 text.');
    try {
      return { text: new TextDecoder('utf-8', { fatal: true }).decode(content, { stream: truncated }), truncated };
    } catch {
      throw new BridgeError('invalid_text', 'The file is not valid UTF-8 text.');
    }
  } finally {
    await handle.close();
  }
}

// The panel reads local files directly. Preview contents never enter the tool transcript.
export async function previewWorkspaceEntry(root, { op, path: relative, offset = 0 }, signal) {
  if (!['list', 'read'].includes(op) || !Number.isSafeInteger(offset) || offset < 0 || (op === 'read' && offset)) {
    throw new BridgeError('invalid_request', 'Choose a directory or a text file to preview.');
  }
  if (await resolveWorkspace(root) !== root) throw new BridgeError('invalid_workspace', 'The workspace has moved.');
  const entry = await resolveEntry(root, relative);
  await verifyEntry(root, relative, entry, signal);
  if (op === 'read') return readText(entry, root, relative, signal, PREVIEW_BYTES);
  const page = await listDirectory(entry, signal, offset);
  await verifyEntry(root, relative, entry, signal);
  return page;
}

function outputOf(result) {
  const stdout = result.stdout.text;
  const stderr = result.stderr.text;
  return {
    exitCode: result.exitCode,
    timedOut: result.timedOut === true,
    aborted: result.aborted === true,
    stdout: stdout.slice(0, OUTPUT_CHARS),
    stderr: stderr.slice(0, OUTPUT_CHARS),
    truncated: result.stdout.truncated || result.stderr.truncated
      || stdout.length > OUTPUT_CHARS || stderr.length > OUTPUT_CHARS,
  };
}

async function commandDirectory(directory) {
  const entry = await stat(directory, { bigint: true });
  if (!entry.isDirectory()) {
    throw new BridgeError('invalid_command_directory', 'Choose a working directory inside the workspace.');
  }
  return entry;
}

async function prepareCommand(args, root, run, sandboxMode) {
  const { command, path: relative = '.', timeoutSeconds = COMMAND_TIMEOUT } = args;
  if (typeof command !== 'string' || !command.trim() || !command.isWellFormed() || Buffer.byteLength(command) > COMMAND_BYTES
    || COMMAND_DISPLAY_CONTROLS.test(command)) {
    throw new BridgeError('invalid_command', 'Use a visible shell command of at most 8 KiB.');
  }
  if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > MAX_COMMAND_TIMEOUT) {
    throw new BridgeError('invalid_command_timeout', 'Use a whole-number timeout from 1 to 600 seconds.');
  }
  const workdir = await resolveEntry(root, relative);
  const approvedDirectory = await commandDirectory(workdir);
  return {
    command, workdir, timeoutSeconds, approval: true,
    execute: async (signal, onOutput, onChunk) => {
      await verifyEntry(root, relative, workdir, signal);
      const currentDirectory = await commandDirectory(workdir);
      if (currentDirectory.dev !== approvedDirectory.dev || currentDirectory.ino !== approvedDirectory.ino) {
        throw new BridgeError('invalid_command_directory', 'The approved working directory was replaced. Request a new approval.');
      }
      signal.throwIfAborted();
      const result = await run({
        command, workdir, root, signal, write: true, timeoutMs: timeoutSeconds * 1000, trustWorkspaceGit: true, onOutput,
        ...(onChunk ? { onChunk } : {}),
        ...(sandboxMode ? { sandboxMode } : {}),
      });
      return {
        ...outputOf(result),
        ...(Number.isFinite(result.timeoutMs) ? { timeoutMs: result.timeoutMs } : {}),
        ...(onChunk && result.sandbox?.denied ? { sandboxDenied: true } : {}),
      };
    },
  };
}

export function createLocalTools({ run, platform = process.platform }) {
  const testPresets = {
    'npm-test': { marker: 'package.json', command: platform === 'win32' ? 'npm.cmd test' : 'npm test' },
    'maven-test': { marker: 'pom.xml', command: platform === 'win32' ? 'mvn.cmd test' : 'mvn test' },
  };
  return async function prepare(name, input, root, options = {}) {
    const args = argumentsOf(name, input);
    const sandboxMode = typeof options.sandboxMode === 'string' ? options.sandboxMode : undefined;
    if (name === 'local_run_command') return prepareCommand(args, root, run, sandboxMode);
    if (name === 'local_git_status') {
      const command = 'git --no-optional-locks -c core.fsmonitor=false status --short --branch -- .';
      return {
        command, workdir: root,
        execute: async signal => {
          if (await resolveWorkspace(root) !== root) throw new BridgeError('invalid_workspace', 'The workspace moved after connecting.');
          signal.throwIfAborted();
          return outputOf(await run({
          command, workdir: root, root, signal, write: false,
          ...(sandboxMode ? { sandboxMode } : {}),
        }));
        },
      };
    }
    if (name === 'local_read_file') {
      const file = await resolveEntry(root, args.path);
      return { path: args.path, execute: async signal => {
        await verifyEntry(root, args.path, file, signal);
        return { path: args.path, ...await readText(file, root, args.path, signal) };
      } };
    }
    const relative = Object.hasOwn(args, 'path') ? args.path : '.';
    const directory = await resolveEntry(root, relative);
    if (name === 'local_list_files') {
      return { path: relative, execute: async signal => {
        await verifyEntry(root, relative, directory, signal);
        return { path: relative, ...await listDirectory(directory, signal) };
      } };
    }
    if (typeof args.preset !== 'string' || !Object.hasOwn(testPresets, args.preset)) {
      throw new BridgeError('unknown_test_preset', 'Choose npm-test or maven-test.');
    }
    const { command, marker } = testPresets[args.preset];
    const markerPath = path.relative(root, path.join(directory, marker)) || marker;
    const manifest = await resolveEntry(root, markerPath);
    if (!(await stat(manifest)).isFile()) {
      throw new BridgeError('invalid_test_directory', 'The test directory is missing its project manifest.');
    }
    return {
      command, workdir: directory, approval: true,
      execute: async signal => {
        await verifyEntry(root, relative, directory, signal);
        await verifyEntry(root, markerPath, manifest, signal);
        if (!(await stat(manifest)).isFile()) {
          throw new BridgeError('invalid_test_directory', 'The test manifest is no longer a file.');
        }
        signal.throwIfAborted();
        return outputOf(await run({
          command, workdir: directory, root, signal, write: true,
          ...(sandboxMode ? { sandboxMode } : {}),
        }));
      },
    };
  };
}
