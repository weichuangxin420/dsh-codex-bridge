import assert from 'node:assert/strict'
import { emitKeypressEvents } from 'node:readline'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import {
  applyEditorKey, clearEditor, createEditorState, pushHistory,
} from './editor.mjs'

const press = (state, key, str, options) => applyEditorKey(state, key, str, options)
const char = (state, value) => press(state, { name: value }, value)

test('the editor supports cursor movement, deletion and submission', () => {
  const state = createEditorState()
  for (const value of ['a', 'b', 'c']) char(state, value)
  assert.equal(state.text, 'abc')
  press(state, { name: 'left' })
  press(state, { name: 'left' })
  char(state, 'x')
  assert.equal(state.text, 'axbc')
  assert.equal(state.cursor, 2)
  press(state, { name: 'backspace' })
  assert.equal(state.text, 'abc')
  press(state, { name: 'delete' })
  assert.equal(state.text, 'ac')
  press(state, { name: 'home' })
  assert.equal(state.cursor, 0)
  press(state, { name: 'end' })
  assert.equal(state.cursor, 2)
  const submitted = press(state, { name: 'return' }, '\r')
  assert.deepEqual(submitted, { type: 'submit', value: 'ac' })
})

test('newlines can be inserted with Ctrl+J, Alt+Enter and modified-Enter sequences', () => {
  const state = createEditorState()
  char(state, 'a')
  assert.equal(press(state, { name: 'enter' }, '\n').type, 'redraw')
  char(state, 'b')
  assert.equal(press(state, { name: 'return', meta: true }, '\x1b\r').type, 'redraw')
  char(state, 'c')
  assert.equal(press(state, { name: undefined, sequence: '\x1b[13;2u' }).type, 'redraw')
  char(state, 'd')
  assert.equal(state.text, 'a\nb\nc\nd')
  assert.deepEqual(press(state, { name: 'return' }, '\r'), { type: 'submit', value: 'a\nb\nc\nd' })
})

test('bracketed multi-line paste stays one message and preserves line breaks', async () => {
  const input = new PassThrough()
  const events = []
  emitKeypressEvents(input)
  input.on('keypress', (str, key) => events.push([str, key]))
  input.write('\x1b[200~第一行\n第二行\r\n第三行\x1b[201~\x1b[13;2ux\r')
  await new Promise(resolve => setTimeout(resolve, 40))
  const state = createEditorState()
  const actions = events.map(([str, key]) => applyEditorKey(state, key, str))
  assert.equal(actions.filter(action => action.type === 'submit').length, 1)
  assert.deepEqual(actions.at(-1), {
    type: 'submit', value: '第一行\n第二行\n第三行\nx',
  })
  assert.deepEqual(clearEditor(state), createEditorState())
})

test('history navigation preserves a draft and editing leaves history mode', () => {
  const state = createEditorState({ history: ['one', 'two'] })
  state.history = ['one', 'two']
  char(state, 'd')
  press(state, { name: 'up' })
  assert.equal(state.text, 'two')
  press(state, { name: 'up' })
  assert.equal(state.text, 'one')
  press(state, { name: 'down' })
  assert.equal(state.text, 'two')
  press(state, { name: 'down' })
  assert.equal(state.text, 'd')
  press(state, { name: 'up' })
  char(state, '!')
  assert.equal(state.text, 'two!')
  assert.equal(state.historyIndex, -1)
  pushHistory(state, 'first')
  pushHistory(state, 'first')
  pushHistory(state, 'second')
  assert.deepEqual(state.history, ['one', 'two', 'first', 'second'])
})

test('Tab completion uses the injected completer and reports candidates', () => {
  const state = createEditorState()
  for (const value of '/s') char(state, value)
  const candidates = press(state, { name: 'tab' }, '\t', {
    complete: () => ({ text: '/s', cursor: 2, candidates: ['/sessions', '/ssh', '/status'] }),
  })
  assert.equal(candidates.type, 'candidates')
  assert.deepEqual(candidates.candidates, ['/sessions', '/ssh', '/status'])
  const completed = press(state, { name: 'tab' }, '\t', {
    complete: () => ({ text: '/status ', cursor: 8 }),
  })
  assert.equal(completed.type, 'redraw')
  assert.equal(state.text, '/status ')
})

test('interrupt and EOF keys are surfaced to the terminal', () => {
  const state = createEditorState()
  assert.deepEqual(press(state, { name: 'escape' }, '\x1b'), { type: 'interrupt', source: 'escape' })
  assert.deepEqual(press(state, { name: 'c', ctrl: true }, '\x03'), { type: 'interrupt', source: 'ctrl-c' })
  assert.deepEqual(press(state, { name: 'd', ctrl: true }, '\x04'), { type: 'eof' })
})
