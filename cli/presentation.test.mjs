import assert from 'node:assert/strict'
import test from 'node:test'
import {
  acpToolLabel, acpToolOutput, clipOutput, codexToolLabel, codexToolOutput,
} from './presentation.mjs'

test('Codex tool labels summarize commands, patches and integrations', () => {
  assert.equal(codexToolLabel({ type: 'commandExecution', command: 'npm\n test' }), '$ npm test')
  assert.equal(codexToolLabel({
    type: 'fileChange',
    changes: [
      { path: 'src/a.js', kind: { type: 'update' } },
      { path: 'src/b.js', kind: 'add' },
    ],
  }), 'apply_patch · M src/a.js, A src/b.js')
  assert.equal(codexToolLabel({ type: 'mcpToolCall', server: 'docs', tool: 'search' }), 'mcp · docs.search')
  assert.equal(codexToolLabel({ type: 'webSearch', query: 'node test runner' }), 'web_search · node test runner')
  assert.equal(codexToolLabel({ type: 'agentMessage' }), null)
})

test('Codex tool output keeps status and formats errors, and skips empty results', () => {
  assert.deepEqual(codexToolOutput({
    type: 'commandExecution', command: 'npm test', status: 'completed', exitCode: 0, aggregatedOutput: 'ok\n',
  }), { label: '$ npm test', output: 'ok\n', status: 'completed · exit 0' })
  const error = codexToolOutput({
    type: 'mcpToolCall', server: 'docs', tool: 'search', status: 'failed',
    error: { message: 'Unavailable' },
  })
  assert.equal(error.label, 'mcp · docs.search')
  assert.match(error.output, /Unavailable/u)
  assert.equal(error.status, 'failed')
  assert.equal(codexToolOutput({ type: 'commandExecution', command: 'true', status: 'completed' }), null)
  assert.equal(codexToolOutput({ type: 'agentMessage', text: 'hello' }), null)
})

test('ACP tool labels include command or path input and outputs read nested content', () => {
  assert.equal(acpToolLabel({ title: 'bash', rawInput: { command: 'npm test' } }), 'bash · $ npm test')
  assert.equal(acpToolLabel({ title: 'read', rawInput: { path: 'src/app.js' } }), 'read · src/app.js')
  assert.equal(acpToolLabel({ title: 'search' }), 'search')
  assert.deepEqual(acpToolOutput({
    title: 'bash', rawInput: { command: 'ls' }, status: 'completed',
    content: [
      { type: 'content', content: { type: 'text', text: 'a\nb' } },
      { type: 'content', content: { type: 'text', text: 'c' } },
    ],
  }), {
    label: 'bash · $ ls',
    output: 'a\nb\nc',
    status: 'completed',
  })
  assert.equal(acpToolOutput({ title: 'bash', status: 'completed', content: [] }), null)
  assert.equal(clipOutput('x'.repeat(5000)).length, 4014)
})
