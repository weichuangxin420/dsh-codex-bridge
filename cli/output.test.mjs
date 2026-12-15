import assert from 'node:assert/strict'
import test from 'node:test'
import { createOutputBuffer } from './output.mjs'

test('output buffers keep full small output', () => {
  const buffer = createOutputBuffer(1024)
  buffer.write('hello ')
  buffer.write('world')
  assert.equal(buffer.truncated, false)
  assert.equal(buffer.text(), 'hello world')
  assert.equal(buffer.tail(5), 'world')
})

test('large output keeps its head and final failure line', () => {
  const buffer = createOutputBuffer(12 * 1024)
  buffer.write('BEGIN-MARKER\n')
  buffer.write('x'.repeat(20 * 1024))
  buffer.write('\nFINAL-FAILURE: expected 3, got 7\n')
  assert.equal(buffer.truncated, true)
  const text = buffer.text()
  assert.match(text, /^BEGIN-MARKER\n/u)
  assert.match(text, /FINAL-FAILURE: expected 3, got 7\n$/u)
  assert.match(text, /bytes omitted/u)
  assert.ok(Buffer.byteLength(text) < 12 * 1024 + 200)
  assert.match(buffer.tail(2048), /FINAL-FAILURE: expected 3, got 7\n$/u)
})

test('output buffers trim on UTF-8 boundaries', () => {
  const buffer = createOutputBuffer(64)
  buffer.write('开头')
  buffer.write('中'.repeat(40))
  buffer.write('结尾')
  const text = buffer.text()
  assert.ok(Buffer.byteLength(text) <= 300)
  assert.ok(text.startsWith('开头'))
  assert.ok(text.endsWith('结尾'))
  assert.doesNotMatch(text, /\uFFFD/u)
})
