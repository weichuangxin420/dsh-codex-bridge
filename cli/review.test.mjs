import assert from 'node:assert/strict'
import test from 'node:test'
import {
  codexReviewTarget, formatReview, localReviewInstructions, normalizeReview, parseReviewCommand, reviewPrompt,
} from './review.mjs'

test('review targets parse commands, branches and commits without shell syntax', () => {
  assert.deepEqual(parseReviewCommand(''), { kind: 'uncommitted', label: '未提交改动' })
  assert.deepEqual(parseReviewCommand('main'), { kind: 'branch', branch: 'main', label: '相对分支 main' })
  assert.deepEqual(parseReviewCommand('branch release/1.0'),
    { kind: 'branch', branch: 'release/1.0', label: '相对分支 release/1.0' })
  assert.deepEqual(parseReviewCommand('commit deadbeef'),
    { kind: 'commit', sha: 'deadbeef', label: '提交 deadbeef' })
  assert.equal(normalizeReview({ branch: ' main ' }).branch, 'main')
  for (const value of ['-bad', 'a b', 'a..b', 'a@{b', 'a~1', 'x:y', 'x?y', 'a\\b', 'x\ny']) {
    assert.throws(() => normalizeReview({ branch: value }), `branch ${JSON.stringify(value)}`)
  }
  for (const value of ['abc', 'zzzz', 'a'.repeat(65)]) {
    assert.throws(() => normalizeReview({ sha: value }), `sha ${JSON.stringify(value)}`)
  }
  assert.throws(() => normalizeReview({ branch: 'main', sha: 'deadbeef' }))
  assert.throws(() => parseReviewCommand('commit'))
  assert.throws(() => parseReviewCommand('branch'))
})

test('Codex targets and ACP review prompts describe the selected scope', () => {
  assert.deepEqual(codexReviewTarget(normalizeReview({})), { type: 'uncommittedChanges' })
  assert.deepEqual(codexReviewTarget(normalizeReview({ branch: 'main' })),
    { type: 'baseBranch', branch: 'main' })
  assert.deepEqual(codexReviewTarget(normalizeReview({ sha: 'deadbeef' })),
    { type: 'commit', sha: 'deadbeef', title: null })
  assert.match(reviewPrompt(normalizeReview({})), /uncommitted working-tree changes/u)
  assert.match(reviewPrompt(normalizeReview({ branch: 'main' })), /base branch main/u)
  assert.match(reviewPrompt(normalizeReview({ sha: 'deadbeef' })), /commit deadbeef/u)
  assert.match(reviewPrompt(normalizeReview({})), /Do not modify files/u)
})

test('review reports render Markdown, JSON findings and structured findings', () => {
  assert.equal(formatReview('  ## Findings\n\nAll checks passed.\n'), '## Findings\n\nAll checks passed.')
  assert.equal(formatReview(''), '')
  assert.match(formatReview('{"summary":"One issue","findings":[{"title":"Loose compare","body":"Use ===.","path":"a.js","line":4,"priority":"P1"}]}'),
    /1\. \[P1\] Loose compare — a\.js:4\n   Use ===\.\n\nOne issue/)
  const report = formatReview({
    summary: 'Summary', findings: [
      { issue: 'Second', detail: 'Details', path: 'b.js', lineNumber: 9, severity: 'high' },
    ],
  })
  assert.match(report, /\[high\] Second — b\.js:9/)
  assert.match(report, /Details/)
  assert.match(report, /Summary/)
  assert.equal(formatReview([1, 2]), '')
})

test('local review instructions use status plus diff and fall back for a repository without HEAD', async () => {
  const calls = []
  const outputs = [
    { exitCode: 0, stdout: ' M src/a.ts\n', stderr: '' },
    { exitCode: 128, stdout: '', stderr: 'fatal: unknown revision HEAD' },
    { exitCode: 0, stdout: 'diff --cached\n', stderr: '' },
    { exitCode: 0, stdout: 'diff --worktree\n', stderr: '' },
  ]
  const instructions = await localReviewInstructions('/project', normalizeReview({}), {
    runGit: async (...args) => {
      calls.push(args)
      return outputs.shift()
    },
  })
  assert.match(instructions, /Review the uncommitted changes captured from the local workspace/u)
  assert.match(instructions, /### git status --porcelain/u)
  assert.match(instructions, / M src\/a\.ts/u)
  assert.match(instructions, /diff --cached/u)
  assert.match(instructions, /diff --worktree/u)
  assert.deepEqual(calls[0], ['status', '--porcelain=v1'])
  assert.deepEqual(calls[1], ['diff', '--no-ext-diff', '--no-color', '-U3', 'HEAD', '--'])
  assert.deepEqual(calls[2], ['diff', '--cached', '--no-ext-diff', '--no-color', '-U3', '--'])
})

test('branch and commit review instructions select exact Git arguments and reject failures', async () => {
  const branchCalls = []
  const branch = await localReviewInstructions('/project', normalizeReview({ branch: 'release/1.0' }), {
    runGit: async (...args) => {
      branchCalls.push(args)
      return { exitCode: 0, stdout: 'branch diff\n', stderr: '' }
    },
  })
  assert.match(branch, /commits since the common ancestor of release\/1\.0 and HEAD/u)
  assert.deepEqual(branchCalls, [['diff', '--no-ext-diff', '--no-color', '-U3', 'release/1.0...HEAD', '--']])
  const commitCalls = []
  const commit = await localReviewInstructions('/project', normalizeReview({ sha: 'deadbeef' }), {
    runGit: async (...args) => {
      commitCalls.push(args)
      return { exitCode: 0, stdout: 'commit diff\n', stderr: '' }
    },
  })
  assert.match(commit, /commit deadbeef/u)
  assert.deepEqual(commitCalls, [['show', '--format=', '--no-ext-diff', '--no-color', '-U3', 'deadbeef^{commit}', '--']])
  await assert.rejects(localReviewInstructions('/project', normalizeReview({ branch: 'main' }), {
    runGit: async () => ({ exitCode: 128, stdout: '', stderr: 'fatal' }),
  }), /Git diff/u)
})

test('large review instructions are truncated at the review budget', async () => {
  const instructions = await localReviewInstructions('/project', normalizeReview({ branch: 'main' }), {
    runGit: async () => ({ exitCode: 0, stdout: 'x'.repeat(130_000), stderr: '' }),
  })
  assert.ok(instructions.length > 120_000)
  assert.match(instructions, /\[diff truncated after 120,000 characters\]$/u)
})
