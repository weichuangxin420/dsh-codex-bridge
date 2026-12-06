import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { BridgeError } from './errors.js';

const CAPTURE_CHARS = 64 * 1024;
const INPUT_BYTES = 16 * 1024;
const GRACE_MS = 1000;
const CLEANUP_MS = 8000;
const POWERSHELL_UTF8 = 'try { [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false) } catch {}' + '\n';

const unsafeWorkspace = () => new BridgeError('invalid_path', 'The terminal directory must remain inside the approved workspace.');
const unsupported = () => new BridgeError('sandbox_unavailable', 'This DSH profile cannot run a sandboxed desktop terminal.');

async function workspaceIdentity(root, workdir) {
  const [canonicalRoot, canonicalDirectory] = await Promise.all([realpath(root), realpath(workdir)]);
  const relative = path.relative(canonicalRoot, canonicalDirectory);
  if (path.relative(root, canonicalRoot) || path.relative(workdir, canonicalDirectory)
    || path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep)) {
    throw unsafeWorkspace();
  }
  const identities = await Promise.all([stat(canonicalRoot, { bigint: true }), stat(canonicalDirectory, { bigint: true })]);
  if (identities.some(identity => !identity.isDirectory())) throw unsafeWorkspace();
  return identities;
}

function gitEnvironment(root) {
  return {
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'safe.directory',
    GIT_CONFIG_VALUE_0: process.platform === 'win32' ? root.replaceAll('\\', '/') : root,
    GIT_TERMINAL_PROMPT: '0',
  };
}

function shellArgv(executable, command, interactive) {
  return process.platform === 'win32'
    ? [executable, '-NoLogo', '-NoProfile', ...(!interactive ? ['-NonInteractive'] : []),
        '-Command', POWERSHELL_UTF8 + command]
    : [executable, '-c', command];
}

function outputCapture(stream, channel, onChunk) {
  const decoder = new StringDecoder('utf8');
  let tail = '';
  let truncated = false;
  const append = text => {
    if (!text) return;
    tail += text;
    if (tail.length > CAPTURE_CHARS) {
      truncated = true;
      tail = tail.slice(-CAPTURE_CHARS).replace(/^[\uDC00-\uDFFF]/u, '');
    }
    try { onChunk?.(channel, text); } catch { /* A failed preview does not affect the child. */ }
  };
  const done = (async () => {
    for await (const chunk of stream) append(typeof chunk === 'string' ? chunk : decoder.write(chunk));
    append(decoder.end());
  })();
  return { done, read: () => ({ tail, truncated }) };
}

function writePipe(stdin, text) {
  if (!stdin?.writable || stdin.writableLength + Buffer.byteLength(text) > INPUT_BYTES) {
    throw new BridgeError('terminal_input_closed', 'The command cannot accept more input.');
  }
  return new Promise((resolve, reject) => stdin.write(text, error => error ? reject(error) : resolve()));
}

function failureEvidence(output, exitCode, rules) {
  return rules?.some(rule => {
    if (rule.allowedExitCodes && !rule.allowedExitCodes.includes(exitCode)) return false;
    const informational = new Set((rule.informationalLines ?? []).map(line => line.toLowerCase()));
    return output.split(/\r?\n/u).some(line => {
      const lower = line.trim().toLowerCase();
      return !informational.has(lower) && rule.fatalSignatures?.some(signature => lower.includes(signature.toLowerCase()));
    });
  });
}

export function createTerminalDriver({ sandbox, subprocess }) {
  const supports = ({ tty = false } = {}) => typeof sandbox?.confine === 'function'
    && typeof subprocess?.resolveExecutable === 'function'
    && typeof subprocess?.[tty ? 'spawnTerminal' : 'spawn'] === 'function';

  async function start({ command, workdir, root, tty = false, pipeStdin = false, timeoutMs, signal, onChunk }) {
    if (!supports({ tty })) throw unsupported();
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30 * 60 * 1000) {
      throw new BridgeError('invalid_timeout', 'The desktop terminal requires a bounded run time.');
    }
    const stopSignal = new AbortController();
    const deadline = AbortSignal.timeout(timeoutMs);
    const lifetime = AbortSignal.any([stopSignal.signal, deadline, ...(signal ? [signal] : [])]);
    lifetime.throwIfAborted();
    const original = await workspaceIdentity(root, workdir);
    const env = gitEnvironment(root);
    const executableName = process.platform === 'win32' ? 'powershell.exe' : '/bin/bash';
    const executable = await subprocess.resolveExecutable(executableName, env, lifetime);
    const argv = shellArgv(executable, command, tty || pipeStdin);
    const confined = await sandbox.confine(argv, { mode: 'workspace-write', workspaceRoot: root }, lifetime);
    const wrapper = confined?.argv;
    if (!Array.isArray(wrapper) || wrapper.length <= argv.length + 1 || wrapper.at(-argv.length - 1) !== '--'
      || argv.some((value, index) => wrapper[wrapper.length - argv.length + index] !== value)) {
      throw unsupported();
    }
    const current = await workspaceIdentity(root, workdir);
    if (current.some((identity, index) => identity.dev !== original[index].dev || identity.ino !== original[index].ino)) {
      throw unsafeWorkspace();
    }
    lifetime.throwIfAborted();

    const spec = { argv: wrapper, cwd: workdir, env, graceMs: GRACE_MS, signal: lifetime };
    const child = tty
      ? await subprocess.spawnTerminal({ ...spec, rows: 24, cols: 100, terminalType: 'xterm' })
      : subprocess.spawn({ ...spec, stdio: { stdin: pipeStdin ? 'pipe' : 'ignore', stdout: 'pipe', stderr: 'pipe' } });

    const streams = tty ? [[child.output, 'pty']] : [[child.stdout, 'stdout'], [child.stderr, 'stderr']];
    const endChild = async () => {
      await child.terminate();
      if (!tty && !(await child.waitForExit(AbortSignal.timeout(CLEANUP_MS)))) {
        throw new BridgeError('terminal_outcome_unknown', 'DSH could not confirm the command stopped.');
      }
    };
    if (streams.some(([stream]) => !stream) || (!tty && pipeStdin && !child.stdin)) {
      await Promise.allSettled([child.done, endChild()]);
      throw new BridgeError('terminal_unavailable', 'DSH did not provide the requested terminal streams.');
    }

    let settled = false;
    let stopping;
    const stdinError = () => { /* A closed input pipe is handled by write(). */ };
    if (!tty) child.stdin?.on('error', stdinError);
    const captures = streams.map(([stream, channel]) => outputCapture(stream, channel, onChunk));
    const terminate = () => {
      stopping ??= endChild();
      void stopping.catch(() => {});
    };
    lifetime.addEventListener('abort', terminate, { once: true });
    if (lifetime.aborted) terminate();

    const completion = (async () => {
      try {
        const [result] = await Promise.all([child.done, ...captures.map(capture => capture.done)]);
        if (stopping) await stopping;
        const timedOut = deadline.aborted && lifetime.reason === deadline.reason;
        const aborted = lifetime.aborted && !timedOut;
        const stdout = captures[0].read().tail;
        const stderr = captures[1]?.read().tail ?? '';
        const diagnostic = tty ? stdout : stderr;
        if (!aborted && !timedOut && result.exitCode !== 0 && failureEvidence(diagnostic, result.exitCode, confined.runnerFailureRules)) {
          throw unsupported();
        }
        return {
          exitCode: result.exitCode,
          timedOut,
          aborted,
          truncated: captures.some(capture => capture.read().truncated),
          stdout,
          stderr,
          sandboxDenied: !aborted && !timedOut && result.exitCode !== 0
            && Boolean(confined.denialSignatures?.some(signature => diagnostic.toLowerCase().includes(signature.toLowerCase()))),
        };
      } catch (error) {
        terminate();
        await stopping;
        throw error;
      } finally {
        settled = true;
        lifetime.removeEventListener('abort', terminate);
        if (!tty) child.stdin?.off('error', stdinError);
      }
    })();
    void completion.catch(() => {});

    async function write(text) {
      if (typeof text !== 'string' || !text.isWellFormed() || Buffer.byteLength(text) > INPUT_BYTES) {
        throw new BridgeError('invalid_terminal_input', 'Send a valid UTF-8 terminal input of at most 16 KiB.');
      }
      if (settled || lifetime.aborted || (!tty && !pipeStdin)) {
        throw new BridgeError('terminal_input_closed', 'This command no longer accepts input.');
      }
      if (tty) await child.write(text);
      else await writePipe(child.stdin, text);
    }
    return {
      result: () => completion,
      write,
      ...(tty ? { interrupt: () => write('\x03') } : {}),
      async stop() {
        if (!settled) stopSignal.abort();
        await completion;
      },
    };
  }
  return { start, supports };
}
