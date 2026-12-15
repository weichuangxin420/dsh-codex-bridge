import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  allSessionRecords, bindingFor, findSessionRecord, latestSessionForTarget,
  listProjectSessions, mergeSessionListings, recordPrompt, recordSession,
  sameBinding, sessionIndexPath,
} from './sessions.mjs'

const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

test('bindings separate local projects, remote workspaces and local engines', () => {
  const localA = bindingFor({ agent: 'codex', host: 'dev', local: '/projects/a' })
  const localB = bindingFor({ agent: 'codex', host: 'dev', local: '/projects/b' })
  const remote = bindingFor({ agent: 'codex', host: 'dev', cwd: '/srv/app' })
  const engine = bindingFor({ agent: 'dsh', cwd: '/projects/a' })
  assert.equal(localA.mode, 'local')
  assert.equal(localA.host, 'dev')
  assert.equal(remote.mode, 'remote')
  assert.equal(engine.mode, 'local-engine')
  assert.equal(engine.host, null)
  assert.notEqual(localA.key, localB.key)
  assert.notEqual(localA.key, remote.key)
  assert.equal(sameBinding({ ...localA, id: 'x' }, localA), true)
  assert.equal(sameBinding({ ...localA, id: 'x', projectKey: localB.projectKey }, localA), false)
})

test('session bindings persist, update prompts and stay scoped to the project', async t => {
  const home = await mkdtemp(join(tmpdir(), 'vps-sessions-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const env = { VPS_CODEX_HOME: home }
  const projectA = join(home, 'a')
  const projectB = join(home, 'b')
  const targetA = { agent: 'codex', host: 'dev', local: projectA }
  const targetB = { agent: 'codex', host: 'dev', local: projectB }

  await recordSession({ target: targetA, id: 'a1', model: 'gpt-5', env })
  await pause(20)
  await recordSession({ target: targetB, id: 'b1', model: 'gpt-5', env })
  await pause(20)
  await recordPrompt({ target: targetA, id: 'a1', prompt: 'First request\nwith details', env })

  const listedA = await listProjectSessions(targetA, { env })
  assert.deepEqual(listedA.map(record => record.id), ['a1'])
  assert.equal(listedA[0].title, 'First request')
  assert.equal(listedA[0].lastPrompt, 'First request\nwith details')
  assert.deepEqual((await listProjectSessions(targetB, { env })).map(record => record.id), ['b1'])
  assert.equal((await latestSessionForTarget(targetA, { env })).id, 'a1')
  assert.equal((await findSessionRecord('a1', { agent: 'codex', host: 'dev', env })).project, projectA)
  assert.equal(await findSessionRecord('a1', { agent: 'codex', host: 'other', env }), null)

  await pause(20)
  await recordSession({ target: targetB, id: 'b2', model: 'gpt-5', env })
  assert.equal((await latestSessionForTarget(targetB, { env })).id, 'b2')
  const all = await allSessionRecords({ env })
  assert.deepEqual(all.map(record => record.id).sort(), ['a1', 'b1', 'b2'])
  assert.equal(sessionIndexPath(env), join(home, 'sessions.json'))
})

test('session listing merge hides other projects by default and labels unknown bindings', async t => {
  const home = await mkdtemp(join(tmpdir(), 'vps-sessions-merge-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const env = { VPS_CODEX_HOME: home }
  const projectA = join(home, 'a')
  const projectB = join(home, 'b')
  const targetA = { agent: 'codex', host: 'dev', local: projectA }
  const targetB = { agent: 'codex', host: 'dev', local: projectB }
  await recordSession({ target: targetA, id: 'a1', model: 'gpt-5', title: 'Project A thread', env })
  await recordSession({ target: targetA, id: 'a2', model: 'gpt-5', title: 'Local only', env })
  await recordSession({ target: targetB, id: 'b1', model: 'gpt-5', title: 'Project B thread', env })
  await pause(20)
  await recordPrompt({ target: targetA, id: 'a1', prompt: 'previous request', env })
  const records = await allSessionRecords({ env })
  const engine = [
    { id: 'a1', title: 'Engine A', model: 'gpt-5', cwd: '/remote', updatedAt: 300 },
    { id: 'b1', title: 'Engine B', model: 'gpt-5', cwd: '/remote', updatedAt: 100 },
    { id: 'u1', title: 'Unbound', model: 'gpt-5', cwd: '/remote', updatedAt: 200 },
  ]
  const current = mergeSessionListings({ target: targetA, engineSessions: engine, records, limit: 20 })
  assert.deepEqual(current.map(entry => entry.id).sort(), ['a1', 'a2'])
  assert.equal(current.find(entry => entry.id === 'a1').note, '')
  assert.equal(current.find(entry => entry.id === 'a1').title, 'Engine A')
  assert.equal(current.find(entry => entry.id === 'a2').note, '本地记录')
  const everything = mergeSessionListings({
    target: targetA, engineSessions: engine, records, all: true, limit: 20,
  })
  assert.deepEqual(everything.map(entry => entry.id).sort(), ['a1', 'a2', 'b1', 'u1'])
  assert.equal(everything.find(entry => entry.id === 'a1').note, '本项目')
  assert.equal(everything.find(entry => entry.id === 'a2').note, '本项目 · 本地记录')
  assert.equal(everything.find(entry => entry.id === 'b1').note, '其他项目 · ' + projectB)
  assert.equal(everything.find(entry => entry.id === 'u1').note, '来源待确认')
  const limited = mergeSessionListings({ target: targetA, engineSessions: engine, records, limit: 1 })
  assert.equal(limited.length, 1)

  const dshTarget = { agent: 'dsh', host: 'dev', local: projectA }
  const dsh = mergeSessionListings({
    target: dshTarget, engineSessions: engine.filter(entry => entry.id === 'u1'), records, limit: 20,
  })
  assert.equal(dsh.find(entry => entry.id === 'u1').note, '来源待确认')
  assert.equal(dsh.some(entry => entry.id === 'b1'), false)
  assert.equal(dsh.some(entry => entry.id === 'a1'), false)
  const remoteTarget = { agent: 'codex', host: 'dev', cwd: '/srv/app' }
  const remote = mergeSessionListings({ target: remoteTarget, engineSessions: engine, records, limit: 20 })
  assert.equal(remote.some(entry => entry.id === 'u1'), true)
  assert.equal(remote.some(entry => entry.id === 'a1'), false)
})
