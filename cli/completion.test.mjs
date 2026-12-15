import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { completeInput } from './completion.mjs'

const commands = ['/use', '/local', '/ssh', '/client', '/model', '/new', '/resume', '/sessions', '/status', '/context', '/review', '/queue', '/help', '/exit']

test('slash commands complete when unique and list candidates when ambiguous', () => {
  assert.deepEqual(completeInput({
    text: '/sta', cursor: 4, commands,
  }), { text: '/status ', cursor: 8 })
  const multiple = completeInput({
    text: '/s', cursor: 2, commands,
  })
  assert.equal(multiple.text, '/s')
  assert.deepEqual(multiple.candidates, ['/sessions', '/ssh', '/status'])
  assert.equal(completeInput({ text: '/unknown', cursor: 8, commands }), null)
  assert.deepEqual(completeInput({
    text: 'see /sta', cursor: 8, commands, root: undefined,
  }), null)
})

test('file completion lists visible candidates and skips hidden or sensitive names', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-completion-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, 'src'), { recursive: true })
  await mkdir(join(root, '.hidden'), { recursive: true })
  await mkdir(join(root, 'secrets'), { recursive: true })
  for (const name of ['alpha.txt', 'alpine.txt', 'secret.txt', '.env', 'id_rsa']) {
    await writeFile(join(root, name), 'x')
  }
  await writeFile(join(root, '.hidden', 'inside.txt'), 'x')
  await writeFile(join(root, 'src', 'a.js'), 'x')
  await writeFile(join(root, 'src', 'b.txt'), 'x')
  await writeFile(join(root, 'src', '.env'), 'x')

  const prefix = completeInput({ text: 'al', cursor: 2, root, commands })
  assert.equal(prefix.text, 'alp')
  assert.equal(prefix.cursor, 3)
  assert.deepEqual(prefix.candidates, ['alpha.txt', 'alpine.txt'])
  assert.deepEqual(completeInput({ text: 'alpha', cursor: 5, root, commands }), {
    text: 'alpha.txt', cursor: 9,
  })
  const directory = completeInput({ text: 'src/', cursor: 4, root, commands })
  assert.deepEqual(directory.candidates, ['src/a.js', 'src/b.txt'])
  assert.deepEqual(completeInput({ text: 'src/a', cursor: 5, root, commands }), {
    text: 'src/a.js', cursor: 8,
  })
  assert.equal(completeInput({ text: 'sec', cursor: 3, root, commands }), null)
  assert.equal(completeInput({ text: 'id_', cursor: 3, root, commands }), null)
  assert.equal(completeInput({ text: '.', cursor: 1, root, commands }), null)
  assert.equal(completeInput({ text: '../', cursor: 3, root, commands }), null)
})

test('completion replaces only the token at the cursor and preserves surrounding text', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-completion-cursor-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, 'src.js'), 'x')
  const result = completeInput({
    text: 'read sr now', cursor: 7, root, commands,
  })
  assert.deepEqual(result, { text: 'read src.js now', cursor: 11 })
  assert.equal(completeInput({ text: 'src', cursor: 3, root: undefined, commands }), null)
})
