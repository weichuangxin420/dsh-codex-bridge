import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  allSessionRecords, bindingFor, findSessionRecord, latestSessionForTarget,
  listProjectSessions, mergeSessionListings, recordSession,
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

test('session bindings persist, update activity and stay scoped to the project', async t => {
  const home = await mkdtemp(join(tmpdir(), 'vps-sessions-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const env = { VPS_CODEX_HOME: home }
  const projectA = join(home, 'a')
  const projectB = join(home, 'b')
  const targetA = { agent: 'codex', host: 'dev', local: projectA }
  const targetB = { agent: 'codex', host: 'dev', local: projectB }

  await recordSession({ target: targetA, id: 'a1', env })
  await pause(20)
  await recordSession({ target: targetB, id: 'b1', env })
  await pause(20)
  await recordSession({ target: targetA, id: 'a1', env })

  const listedA = await listProjectSessions(targetA, { env })
  assert.deepEqual(listedA.map(record => record.id), ['a1'])
  assert.equal(listedA[0].project, projectA)
  assert.equal('lastPrompt' in listedA[0], false)
  assert.equal('title' in listedA[0], false)
  assert.equal('model' in listedA[0], false)
  assert.deepEqual((await listProjectSessions(targetB, { env })).map(record => record.id), ['b1'])
  assert.equal((await latestSessionForTarget(targetA, { env })).id, 'a1')
  assert.equal((await findSessionRecord('a1', { agent: 'codex', host: 'dev', env })).project, projectA)
  assert.equal(await findSessionRecord('a1', { agent: 'codex', host: 'other', env }), null)

  await pause(20)
  await recordSession({ target: targetB, id: 'b2', env })
  assert.equal((await latestSessionForTarget(targetB, { env })).id, 'b2')
  const all = await allSessionRecords({ env })
  assert.deepEqual(all.map(record => record.id).sort(), ['a1', 'b1', 'b2'])
  assert.equal(sessionIndexPath(env), join(home, 'sessions.json'))
})

test('legacy session index records are reduced to project bindings', async t => {
  const home = await mkdtemp(join(tmpdir(), 'vps-sessions-legacy-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  await mkdir(home, { recursive: true })
  await writeFile(join(home, 'sessions.json'), JSON.stringify({
    version: 1,
    sessions: [{
      id: 'legacy', agent: 'codex', host: 'dev', mode: 'local',
      project: join(home, 'project'), projectKey: join(home, 'project').toLowerCase(),
      model: 'gpt-5', title: 'old title', lastPrompt: 'old prompt',
      createdAt: 100, updatedAt: 200,
    }],
  }))
  const records = await allSessionRecords({ env: { VPS_CODEX_HOME: home } })
  assert.deepEqual(records, [{
    id: 'legacy', agent: 'codex', host: 'dev', mode: 'local',
    project: join(home, 'project'), projectKey: join(home, 'project').toLowerCase(),
    createdAt: 100, updatedAt: 200,
  }])
})

test('session listing merge hides other projects by default and labels unknown bindings', async t => {
  const home = await mkdtemp(join(tmpdir(), 'vps-sessions-merge-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const env = { VPS_CODEX_HOME: home }
  const projectA = join(home, 'a')
  const projectB = join(home, 'b')
  const targetA = { agent: 'codex', host: 'dev', local: projectA }
  const targetB = { agent: 'codex', host: 'dev', local: projectB }
  await recordSession({ target: targetA, id: 'a1', env })
  await recordSession({ target: targetA, id: 'a2', env })
  await recordSession({ target: targetB, id: 'b1', env })
  await pause(20)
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
