import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {
  command, marker, markerFile, nativeAfter, nativeBefore, nativeCommand, nativeFile,
  nativeMarker, nativeMarkerFile, nativeTimeoutSeconds, timeoutSeconds, inputTurn, terminalTurn, longTurn,
  pipeCommand, recoverableCommand, longCommand, launchFile, terminalReady, terminalReceived, longReady, longFinished,
  serviceFile, serviceCheckFile, servicePort, serviceCheckTurn, serviceChecked, serviceCheckCommand,
} from './smoke-ssh.mjs';

const [cli, artifact] = process.argv.slice(2).map(arg => path.resolve(arg));
assert.ok(cli && artifact, 'Usage: node scripts/smoke.mjs <dsh-bin.js> <plugin.tgz>');
const parent = await realpath(tmpdir());
const scratch = await mkdtemp(path.join(parent, 'dsh-bridge-smoke-'));
const workspace = path.join(scratch, 'workspace');
const pathKey = Object.keys(process.env).find(key => key.toLowerCase() === 'path') ?? 'PATH';
const fixture = fileURLToPath(new URL('./smoke-ssh.mjs', import.meta.url));
const env = {
  ...process.env,
  [pathKey]: scratch + path.delimiter + (process.env[pathKey] ?? ''),
  DSH_HOME: path.join(scratch, 'home'),
  DSH_AGENTS_HOME: path.join(scratch, 'agents'),
  DSH_TELEMETRY_DISABLED: '1',
  BRIDGE_SMOKE_NODE: process.execPath,
  BRIDGE_SMOKE_FIXTURE: fixture,
};
const base = '/api/dsh-codex-bridge/';
let child;
let closed;
let logs = '';
let origin;
let cookie;
let stream;

function run(executable, args, input) {
  const result = spawnSync(executable, args, { cwd: scratch, env, input, encoding: 'utf8', timeout: 180_000 });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, (result.stdout + result.stderr).slice(-4000));
}

async function mockSsh() {
  if (process.platform === 'win32') {
    const compiler = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
    await writeFile(path.join(scratch, 'ssh.cs'), `using System;
using System.Diagnostics;
using System.Text.RegularExpressions;
class SmokeSsh {
  static int Main(string[] args) {
    if (Array.IndexOf(args, "bridge-smoke") < 0) return 125;
    var forward = Array.IndexOf(args, "-R");
    var extra = Array.IndexOf(args, "-G") < 0 ? "" : " -G";
    if (forward >= 0) {
      if (forward + 1 == args.Length || !Regex.IsMatch(args[forward + 1], "^127[.]0[.]0[.]1:0:127[.]0[.]0[.]1:[0-9]{1,5}$")) return 125;
      extra += " -R " + args[forward + 1];
    }
    var spec = new ProcessStartInfo {
      FileName = Environment.GetEnvironmentVariable("BRIDGE_SMOKE_NODE"),
      Arguments = "\\\"" + Environment.GetEnvironmentVariable("BRIDGE_SMOKE_FIXTURE") + "\\\"" + extra,
      UseShellExecute = false
    };
    spec.EnvironmentVariables["BRIDGE_RUN_FIXTURE"] = "1";
    using (var child = Process.Start(spec)) {
      child.WaitForExit();
      return child.ExitCode;
    }
  }
}
`);
    run(compiler, ['/nologo', '/out:ssh.exe', 'ssh.cs']);
  } else {
    await writeFile(path.join(scratch, 'ssh'), `#!/bin/sh
found=
for arg do
  if [ "$arg" = bridge-smoke ]; then found=yes; fi
done
[ "$found" = yes ] || exit 125
BRIDGE_RUN_FIXTURE=1 exec "$BRIDGE_SMOKE_NODE" "$BRIDGE_SMOKE_FIXTURE" "$@"
`, { mode: 0o700 });
  }
}

function startDsh(signal) {
  child = spawn(process.execPath, [cli, 'web', '--no-open', '--host', '127.0.0.1', '--port', '0'], {
    cwd: scratch, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  closed = new Promise(resolve => child.once('close', resolve));
  return new Promise((resolve, reject) => {
    const capture = data => {
      logs = (logs + data).slice(-10_000);
      const match = /dsh web: (http:\/\/127\.0\.0\.1:\d+\S*)\s/u.exec(logs);
      if (match) resolve(match[1]);
    };
    child.stdout.on('data', capture);
    child.stderr.on('data', capture);
    child.once('error', reject);
    void closed.then(code => reject(new Error('DSH closed before startup (' + code + ')')));
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

async function post(action, body, signal) {
  const response = await fetch(origin + base + action, {
    method: 'POST', headers: { cookie, origin, 'content-type': 'application/json' },
    body: JSON.stringify(body), signal,
  });
  assert.equal(response.status, 200, await response.text());
}

async function* states(body) {
  let pending = '';
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    pending += chunk;
    let end;
    while ((end = pending.indexOf('\n\n')) !== -1) {
      const frame = pending.slice(0, end);
      pending = pending.slice(end + 2);
      if (frame.startsWith('data: ')) yield JSON.parse(frame.slice(6));
    }
  }
}

async function smokeScenario(root, native, signal) {
  await post('connect', { alias: 'bridge-smoke', workspace: root, fresh: true, native }, signal);
  stream = await fetch(origin + base + 'events', { headers: { cookie }, signal });
  assert.equal(stream.status, 200, 'The installed package serves bridge events');
  await post('send', { text: 'Run the deterministic package smoke' }, signal);

  let approved = false;
  let fileApproved = false;
  let live = false;
  let completed = false;
  const toolName = native ? 'native_command' : 'local_run_command';
  const expectedMarker = native ? nativeMarker : marker;
  const written = path.join(root, native ? nativeMarkerFile : markerFile);
  const edited = path.join(root, nativeFile);
  for await (const state of states(stream.body)) {
    assert.equal(state.error, null, JSON.stringify(state.error));
    const fileChange = state.items.find(item => item.kind === 'tool' && item.name === 'native_file_change');
    if (native && fileChange?.status === 'approval' && !fileApproved) {
      assert.equal(fileChange.path, nativeFile);
      assert.deepEqual(fileChange.change, { action: 'write', before: nativeBefore, after: nativeAfter });
      assert.equal(await readFile(edited, 'utf8'), nativeBefore);
      await post('approve', { id: fileChange.id, allow: true }, signal);
      fileApproved = true;
    }
    const tool = state.items.find(item => item.kind === 'tool' && item.name === toolName);
    if (tool?.status === 'approval' && !approved) {
      assert.equal(tool.command, native ? nativeCommand : command);
      assert.equal(tool.workdir, root);
      assert.equal(tool.timeoutSeconds, native ? nativeTimeoutSeconds : timeoutSeconds);
      await assert.rejects(readFile(written), { code: 'ENOENT' });
      await post('approve', { id: tool.id, allow: true }, signal);
      approved = true;
    }
    if (tool?.status === 'running' && tool.liveOutput?.text.includes(expectedMarker)) live = true;
    if (tool?.status === 'completed' && !completed) {
      const result = JSON.parse(tool.output);
      assert.equal(result.exitCode, 0);
      assert.equal(result.stdout.trim(), expectedMarker);
      assert.equal(result.timedOut, false);
      assert.equal((await readFile(written, 'utf8')).trim(), expectedMarker);
      completed = true;
    }
    if (completed && !state.busy) {
      assert.ok(state.items.some(item => item.kind === 'assistant' && item.text === expectedMarker), 'The App Server received the command result');
      break;
    }
  }
  assert.ok(approved && live && completed, 'Approval, live output and command result reached the DSH API');
  if (native) {
    assert.ok(fileApproved, 'Native writes require a local approval');
    assert.equal(await readFile(edited, 'utf8'), nativeAfter);
  }
  await post('disconnect', {}, signal);
  console.log((native ? 'Native executor' : 'Dynamic command bridge') + ' verified on ' + process.platform + '.');
}

async function nextState(events, check) {
  for (;;) {
    const { value, done } = await events.next();
    assert.equal(done, false, 'The installed bridge must keep reporting state.');
    assert.equal(value.error, null, JSON.stringify(value.error));
    const match = check(value);
    if (match) return match;
  }
}

async function approveTerminal(events, command, interactive, signal) {
  const item = await nextState(events, state => state.items.find(
    entry => entry.command === command && entry.status === 'approval',
  ));
  assert.equal(item.terminal, true);
  assert.equal(item.interactive, interactive);
  assert.equal(item.timeoutSeconds, nativeTimeoutSeconds);
  assert.ok(item.terminalId);
  await post('approve', { id: item.id, allow: true }, signal);
  return item.terminalId;
}

async function smokeTerminalSessions(root, signal) {
  const connect = { alias: 'bridge-smoke', workspace: root, native: true };
  await post('connect', connect, signal);
  stream = await fetch(origin + base + 'events', { headers: { cookie }, signal });
  assert.equal(stream.status, 200);
  const events = states(stream.body);
  try {
    await post('send', { text: inputTurn }, signal);
    const pipe = await approveTerminal(events, pipeCommand, true, signal);
    await nextState(events, state => !state.busy && state.terminals.some(
      terminal => terminal.id === pipe && terminal.status === 'completed'
        && terminal.exitCode === 0 && terminal.output.includes('PIPE_ACK_fixture'),
    ));
    console.log('Native process/write supplies piped input on ' + process.platform + '.');

    await post('send', { text: terminalTurn }, signal);
    const terminal = await approveTerminal(events, recoverableCommand, true, signal);
    const running = await nextState(events, state => !state.busy && state.terminals.find(
      entry => entry.id === terminal && entry.status === 'running' && entry.output.includes(terminalReady),
    ));
    assert.equal(running.tty, true);
    assert.equal(running.inputOpen, true);
    const port = Number(await readFile(path.join(root, servicePort), 'utf8'));
    assert.ok(Number.isInteger(port) && port > 0);
    const url = 'http://127.0.0.1:' + port;
    await post('send', { text: serviceCheckTurn }, signal);
    const check = await approveTerminal(events, serviceCheckCommand, false, signal);
    await nextState(events, state => !state.busy && state.terminals.some(
      entry => entry.id === check && entry.status === 'completed' && entry.output.includes(serviceChecked),
    ) && state.terminals.some(entry => entry.id === terminal && entry.status === 'running'));
    console.log('A second native turn verified the running local development server.');
    await post('disconnect', {}, signal);
    await nextState(events, state => state.status === 'disconnected' && state.terminals.some(
      entry => entry.id === terminal && entry.status === 'running',
    ));
    await post('connect', connect, signal);
    await nextState(events, state => state.status === 'connected' && state.terminals.some(
      entry => entry.id === terminal && entry.startedAt === running.startedAt && entry.inputOpen,
    ));
    await post('terminal_input', { id: terminal, text: 'fixture\r' }, signal);
    await nextState(events, state => state.terminals.some(
      entry => entry.id === terminal && entry.output.includes(terminalReceived),
    ));
    await post('terminal_stop', { id: terminal }, signal);
    await nextState(events, state => state.terminals.some(
      entry => entry.id === terminal && entry.status === 'stopped' && !entry.inputOpen,
    ));
    await assert.rejects(fetch(url, { signal: AbortSignal.timeout(3000) }), TypeError);
    assert.equal((await readFile(path.join(root, launchFile), 'utf8')).trim(), 'started');
    console.log('The same PTY survived SSH reconnect, accepted input and stopped once on ' + process.platform + '.');

    if (process.env.BRIDGE_SMOKE_LONG === '1') {
      await post('send', { text: longTurn }, signal);
      const started = performance.now();
      const long = await approveTerminal(events, longCommand, false, signal);
      await nextState(events, state => state.terminals.some(
        entry => entry.id === long && entry.status === 'running' && entry.output.includes(longReady),
      ));
      console.log('The 185-second native command is running and streaming output.');
      await nextState(events, state => !state.busy && state.terminals.some(
        entry => entry.id === long && entry.status === 'completed' && entry.exitCode === 0 && entry.output.includes(longFinished),
      ));
      assert.ok(performance.now() - started > 180_000);
      console.log('The native command ran longer than three minutes and returned exit code 0.');
    }
  } finally {
    await events.return();
  }
  await post('disconnect', {}, signal);
}

try {
  await mkdir(workspace);
  await writeFile(path.join(workspace, nativeFile), nativeBefore);
  await writeFile(path.join(workspace, serviceFile), `
const { appendFileSync, writeFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { createInterface } = require('node:readline');
appendFileSync('${launchFile}', 'started\\n');
const server = createServer((_request, response) => response.end('local-dev'));
server.listen(0, '127.0.0.1', () => {
  writeFileSync('${servicePort}', String(server.address().port));
  console.log('${terminalReady}');
});
createInterface({ input: process.stdin }).on('line', value => console.log('DSH_TERMINAL_RECEIVED_' + value));
`);
  await writeFile(path.join(workspace, serviceCheckFile), `
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const port = Number(readFileSync('${servicePort}', 'utf8'));
fetch('http://127.0.0.1:' + port, { signal: AbortSignal.timeout(3000) })
  .then(response => response.text())
  .then(text => { assert.equal(text, 'local-dev'); console.log('${serviceChecked}'); })
  .catch(error => { console.error(error.message); process.exitCode = 1; });
`);
  await writeFile(path.join(scratch, 'outside-smoke.txt'), 'Outside the selected workspace\n');
  await mockSsh();
  run('tar', ['-xzf', '-'], await readFile(artifact));
  run(process.execPath, [cli, 'plugin', '--profile', 'web', 'add', path.join(scratch, 'package')]);

  const signal = AbortSignal.timeout(process.env.BRIDGE_SMOKE_LONG === '1' ? 300_000 : 90_000);
  const launch = await startDsh(signal);
  const auth = await fetch(launch, { redirect: 'manual', signal });
  assert.equal(auth.status, 303, 'DSH web issues a loopback authorization redirect');
  cookie = auth.headers.getSetCookie()[0].split(';', 1)[0];
  origin = new URL(launch).origin;
  const root = await realpath(workspace);
  await smokeScenario(root, false, signal);
  await smokeScenario(root, true, signal);
  await smokeTerminalSessions(root, signal);
} catch (error) {
  console.error(logs.replace(/http:\/\/127\.0\.0\.1:\d+\S*/gu, '[loopback URL]'));
  throw error;
} finally {
  if (origin && cookie) await post('disconnect', {}, AbortSignal.timeout(5000)).catch(() => {});
  await stream?.body?.cancel().catch(() => {});
  if (child && child.exitCode === null) {
    child.kill();
    await Promise.race([closed, delay(3000, undefined, { ref: false })]);
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');
      await closed;
    }
  }
  await rm(scratch, { recursive: true, force: true, maxRetries: 5 });
}
