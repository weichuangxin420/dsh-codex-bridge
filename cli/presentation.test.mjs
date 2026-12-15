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
  const exitSeven = codexToolOutput({
    type: 'commandExecution', command: 'npm test', status: 'completed', exitCode: 7,
  })
  assert.equal(exitSeven.status, 'completed · exit 7')
  assert.match(exitSeven.output, /exit 7 \(no output\)/u)
  const large = codexToolOutput({
    type: 'commandExecution', command: 'npm test', status: 'completed', exitCode: 7,
    aggregatedOutput: 'start\n' + 'x'.repeat(5000) + '\nFINAL-FAILURE-LINE\n',
  })
  assert.equal(large.status, 'completed · exit 7')
  assert.match(large.output, /^start\n/u)
  assert.match(large.output, /FINAL-FAILURE-LINE\n$/u)
  assert.equal(codexToolOutput({ type: 'agentMessage', text: 'hello' }), null)
})

test('Codex dynamic tools parse contentItems and summarize read and exec results', () => {
  const read = codexToolOutput({
    type: 'dynamicToolCall', tool: 'mac_read', arguments: { path: 'src/a.js' },
    status: 'completed', success: true,
    contentItems: [{ type: 'inputText', text: 'line1\nline2\n' }],
  })
  assert.equal(read.label, 'mac_read · src/a.js')
  assert.match(read.output, /src\/a\.js · 2 行 · 12 字符/u)
  assert.doesNotMatch(read.output, /line1/u)
  assert.equal(read.status, 'completed')

  const exec = codexToolOutput({
    type: 'dynamicToolCall', tool: 'mac_exec', arguments: { command: 'npm test' },
    status: 'completed', success: true,
    contentItems: [{ type: 'inputText', text: JSON.stringify({
      exitCode: 7, stdout: '', stderr: '', timedOut: false, durationMs: 5,
    }) }],
  })
  assert.equal(exec.label, 'mac_exec · $ npm test')
  assert.equal(exec.status, 'completed · exit 7')
  assert.match(exec.output, /exit 7 \(no output\)/u)

  const custom = codexToolOutput({
    type: 'dynamicToolCall', tool: 'lookup', success: true,
    contentItems: [{ type: 'inputText', text: 'found result' }],
  })
  assert.equal(custom.label, 'lookup')
  assert.equal(custom.output, 'found result')
  assert.equal(custom.status, 'completed')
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
  const clipped = clipOutput('x'.repeat(5000))
  assert.match(clipped, /bytes omitted/u)
  assert.ok(clipped.length > 4000)
  assert.match(clipped, /^x+/u)
  assert.match(clipped, /x+$/u)
})
