import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { promisify } from 'node:util'
import {
  codexReviewTarget, formatReview, localReviewInstructions, localReviewMaterial, normalizeReview,
  parseReviewCommand, reviewPrompt,
} from './review.mjs'

const execFileAsync = promisify(execFile)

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

test('local review material includes allowed untracked text and reports skipped files', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-review-untracked-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, 'src'), { recursive: true })
  await writeFile(join(root, 'src', 'first.js'), 'export const first = 1\n')
  await writeFile(join(root, 'empty.txt'), '')
  await writeFile(join(root, '.env'), 'SECRET=1\n')
  await writeFile(join(root, 'bin.dat'), Buffer.from([0, 1, 2, 3]))
  await writeFile(join(root, 'big.txt'), 'x'.repeat(65 * 1024))
  const status = '?? src/\n?? empty.txt\n?? .env\n?? bin.dat\n?? big.txt\n'
  const calls = []
  const runGit = async (...args) => {
    calls.push(args)
    if (args[0] === 'status') return { exitCode: 0, stdout: status, stderr: '' }
    if (args[0] === 'diff') {
      return { exitCode: 0, stdout: 'diff --git a/src/app.js b/src/app.js\n-old\n+new\n', stderr: '' }
    }
    if (args[0] === 'ls-files') {
      return {
        exitCode: 0,
        stdout: ['src/first.js', 'empty.txt', '.env', 'bin.dat', 'big.txt'].join('\0'),
        stderr: '',
      }
    }
    throw new Error('unexpected git call ' + args.join(' '))
  }
  const material = await localReviewMaterial(root, normalizeReview({}), { runGit })
  assert.equal(material.hasContent, true)
  assert.match(material.instructions, /export const first = 1/u)
  assert.match(material.instructions, /### Untracked files not included/u)
  assert.match(material.instructions, /\.env \(敏感或隐藏路径\)/u)
  assert.match(material.instructions, /bin\.dat \(二进制\)/u)
  assert.match(material.instructions, /big\.txt \(超过 64 KiB\)/u)
  assert.doesNotMatch(material.instructions, /SECRET=1/u)
  assert.deepEqual(material.summary.untracked, {
    total: 5, included: 2, skipped: 3, truncated: 0, unavailable: false,
  })
  assert.match(material.summaryText, /纳入 2/u)
  assert.match(material.summaryText, /跳过 3/u)
  assert.match(material.summaryText, /Git diff \d+ 字符/u)
  assert.ok(calls.some(args => args[0] === 'ls-files'))
})

test('local review material reports zero content when only skipped files exist', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-review-empty-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, '.env'), 'SECRET=1\n')
  await writeFile(join(root, 'binary.bin'), Buffer.from([0, 1, 2]))
  const runGit = async (...args) => {
    if (args[0] === 'status') return { exitCode: 0, stdout: '?? .env\n?? binary.bin\n', stderr: '' }
    if (args[0] === 'diff') return { exitCode: 0, stdout: '', stderr: '' }
    if (args[0] === 'ls-files') return { exitCode: 0, stdout: '.env\0binary.bin\0', stderr: '' }
    throw new Error('unexpected git call ' + args.join(' '))
  }
  const material = await localReviewMaterial(root, normalizeReview({}), { runGit })
  assert.equal(material.hasContent, false)
  assert.equal(material.summary.untracked.included, 0)
  assert.equal(material.summary.untracked.skipped, 2)
  assert.doesNotMatch(material.instructions, /SECRET=1/u)
})

test('local review material truncates untracked content at the review budget', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-review-budget-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, 'a.txt'), 'a'.repeat(60 * 1024))
  await writeFile(join(root, 'b.txt'), 'b'.repeat(60 * 1024))
  const runGit = async (...args) => {
    if (args[0] === 'status') return { exitCode: 0, stdout: '?? a.txt\n?? b.txt\n', stderr: '' }
    if (args[0] === 'diff') return { exitCode: 0, stdout: '', stderr: '' }
    if (args[0] === 'ls-files') return { exitCode: 0, stdout: 'a.txt\0b.txt\0', stderr: '' }
    throw new Error('unexpected git call ' + args.join(' '))
  }
  const material = await localReviewMaterial(root, normalizeReview({}), { runGit })
  assert.equal(material.hasContent, true)
  assert.equal(material.summary.untracked.included, 2)
  assert.ok(material.summary.untracked.truncated >= 1)
  assert.match(material.instructions, /file content truncated/u)
  assert.ok(material.instructions.length <= 120_000)
})

test('real git untracked files are collected per file', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-review-real-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  try {
    await execFileAsync('git', ['init', '-q'], { cwd: root })
  } catch {
    t.skip('git is unavailable')
    return
  }
  await writeFile(join(root, 'tracked.txt'), 'old\n')
  await execFileAsync('git', ['-C', root, 'add', 'tracked.txt'])
  await execFileAsync('git', [
    '-C', root, '-c', 'user.name=Review Test', '-c', 'user.email=review@example.invalid',
    'commit', '-qm', 'init',
  ])
  await writeFile(join(root, 'tracked.txt'), 'new\n')
  await mkdir(join(root, 'src'), { recursive: true })
  await writeFile(join(root, 'src', 'first.js'), 'export const realUntracked = true\n')
  const material = await localReviewMaterial(root, normalizeReview({}))
  assert.equal(material.hasContent, true)
  assert.match(material.instructions, /export const realUntracked = true/u)
  assert.match(material.instructions, /### Untracked file: src\/first\.js/u)
  assert.equal(material.summary.untracked.included, 1)
})
