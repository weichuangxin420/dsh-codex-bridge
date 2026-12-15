import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { promisify } from 'node:util'
import { buildWorkspaceContext } from './context.mjs'

const execFileAsync = promisify(execFile)

async function makeProject(t) {
  const base = await mkdtemp(join(tmpdir(), 'vps-context-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  const project = join(base, 'project')
  const src = join(project, 'src')
  await mkdir(join(project, 'node_modules', 'pkg'), { recursive: true })
  await mkdir(join(project, '.hidden'), { recursive: true })
  await mkdir(src, { recursive: true })
  await writeFile(join(base, 'AGENTS.md'), 'Parent rule: keep the tree tidy.')
  await writeFile(join(project, 'AGENTS.md'), 'Project rule: use tabs.')
  await writeFile(join(src, 'AGENTS.md'), 'Src rule: no console.log.')
  await writeFile(join(project, 'node_modules', 'pkg', 'AGENTS.md'), 'Dependency rule must not load.')
  await writeFile(join(project, '.hidden', 'AGENTS.md'), 'Hidden rule must not load.')
  await writeFile(join(project, 'package.json'), JSON.stringify({
    name: 'demo',
    packageManager: 'pnpm@10.0.0',
    engines: { node: '>=22' },
    scripts: { test: 'node --test', build: 'tsc -p .', lint: 'eslint .' },
  }))
  await writeFile(join(src, 'a.ts'), 'export {}\n')
  return { base, project, src }
}

const tools = [{ name: 'mac_list' }, { name: 'mac_read' }, { name: 'mac_exec' }]

test('workspace context includes local rules, git state, stack and tool environment', async t => {
  const { base, project } = await makeProject(t)
  const gitCalls = []
  const runGit = async (root, args) => {
    gitCalls.push([root, args])
    if (args[0] === 'status') {
      return '## main...origin/main [ahead 1]\r\n M src/a.ts\r\n?? notes/new.md\r\n'
    }
    if (args[0] === 'rev-parse') return project + '\n'
    throw new Error('unexpected git call')
  }
  const context = await buildWorkspaceContext({
    root: project,
    target: { agent: 'codex', host: 'dev-vps' },
    tools,
    runGit,
  })
  assert.ok(Buffer.byteLength(context) <= 22_000)
  assert.match(context, /Runtime: The model\/agent runs on SSH host dev-vps/u)
  assert.match(context, /remote working directory is not the project/u)
  assert.match(context, /Local OS: (Windows|macOS|Linux)/u)
  assert.match(context, /Local shell used by mac_exec: (PowerShell|bash)/u)
  assert.match(context, /Local workspace root: `.*project`/u)
  assert.match(context, /Local tools: mac_list, mac_read, mac_exec/u)
  assert.match(context, /Git branch: main/u)
  assert.match(context, /Pending changes: 2 entries/u)
  assert.match(context, /M src\/a\.ts/u)
  assert.match(context, /\?\? notes\/new\.md/u)
  assert.match(context, /Node\.js \(demo, pnpm, node >=22\)/u)
  assert.match(context, /test=node --test/u)
  assert.match(context, /build=tsc -p \./u)
  assert.match(context, /Parent rule: keep the tree tidy\./u)
  assert.match(context, /Project rule: use tabs\./u)
  assert.match(context, /Src rule: no console\.log\./u)
  assert.doesNotMatch(context, /Dependency rule must not load/u)
  assert.doesNotMatch(context, /Hidden rule must not load/u)
  assert.match(context, /Scope: workspace root/u)
  assert.match(context, /Scope: ancestor/u)
  assert.match(context, /Scope: src\//u)
  assert.ok(gitCalls.some(([, args]) => args[0] === 'status'))
  assert.ok(gitCalls.some(([, args]) => args[0] === 'rev-parse'))
  assert.ok(base.length > 0)
})

test('workspace context opened from a subdirectory includes ancestor and current rules', async t => {
  const { project, src } = await makeProject(t)
  const context = await buildWorkspaceContext({
    root: src,
    target: { agent: 'dsh', host: 'dev-vps' },
    tools,
    runGit: async () => { throw new Error('no git') },
  })
  assert.match(context, /Parent rule: keep the tree tidy\./u)
  assert.match(context, /Project rule: use tabs\./u)
  assert.match(context, /Src rule: no console\.log\./u)
  assert.doesNotMatch(context, /Dependency rule must not load/u)
  assert.match(context, /Local workspace root: `.*src`/u)
  assert.match(context, /Git: not a repository or git is unavailable/u)
  assert.ok(project.length > 0)
})

test('workspace context stays bounded and marks truncated rule content', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-context-budget-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, 'AGENTS.md'), 'rule '.repeat(20_000))
  const context = await buildWorkspaceContext({
    root,
    target: { agent: 'codex', host: 'dev' },
    tools,
    runGit: async () => { throw new Error('no git') },
  })
  assert.ok(Buffer.byteLength(context) <= 22_000)
  assert.match(context, /truncated/u)
  assert.match(context, /Source: /u)
})

test('real git metadata is detected when git is available', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-context-git-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  try {
    await execFileAsync('git', ['init', '-q'], { cwd: root })
  } catch {
    t.skip('git is unavailable')
    return
  }
  await writeFile(join(root, 'a.txt'), 'one\n')
  await execFileAsync('git', ['-C', root, 'add', 'a.txt'])
  await execFileAsync('git', [
    '-C', root, '-c', 'user.name=Context Test', '-c', 'user.email=context@example.invalid',
    'commit', '-qm', 'init',
  ])
  await writeFile(join(root, 'a.txt'), 'two\n')
  const context = await buildWorkspaceContext({
    root,
    target: { agent: 'codex', host: 'dev' },
    tools,
  })
  assert.match(context, /Git branch: /u)
  assert.match(context, /Pending changes: 1 entries/u)
  assert.match(context, /M a\.txt/u)
})
