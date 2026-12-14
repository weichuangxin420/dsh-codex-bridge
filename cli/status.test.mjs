import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatCompactCount, formatCount, formatPercent, formatReset, formatWindowLabel, infoLines,
  normalizeAccount, normalizeAcpUsageToStandard, normalizeRateLimits, normalizeUsage, promptStatus,
} from './status.mjs'

test('context usage formats tokens and percentage without inventing values', () => {
  const usage = normalizeUsage({
    last: { inputTokens: 9000, outputTokens: 3345, totalTokens: 12345 },
    total: { totalTokens: 50000 },
    modelContextWindow: 128000,
  })
  assert.deepEqual(infoLines({ model: 'gpt-5', usage }), [
    '模型：gpt-5',
    '上下文：12,345 / 128,000 tokens（9.6%）',
  ])
  assert.equal(formatCount(12345), '12,345')
  assert.equal(formatCompactCount(12345), '12.3k')
  assert.equal(formatCompactCount(2_000_000), '2M')
  assert.equal(formatPercent(9.64), '9.6%')
  assert.equal(promptStatus({ usage }, {}), ' · 上下文 9.6%')
  assert.deepEqual(infoLines({ usage: normalizeUsage({ last: { totalTokens: 0 }, modelContextWindow: 1000 }) }), [])
  assert.deepEqual(infoLines({ usage: normalizeUsage({ last: { totalTokens: 10 } }) }), [])
})

test('ACP usage maps to a context window and ignores malformed updates', () => {
  const usage = normalizeAcpUsageToStandard({ sessionUpdate: 'usage_update', used: 1000, size: 4000 })
  assert.equal(usage.contextWindow, 4000)
  assert.equal(usage.last.totalTokens, 1000)
  assert.deepEqual(infoLines({ usage }), ['上下文：1,000 / 4,000 tokens（25%）'])
  assert.equal(normalizeAcpUsageToStandard({ sessionUpdate: 'usage_update', used: 0, size: 4000 }), null)
  assert.equal(normalizeAcpUsageToStandard({ sessionUpdate: 'usage_update', used: 1, size: 0 }), null)
})

test('quota formatting shows remaining credit and reset time, preferring the codex bucket', () => {
  const now = new Date(2026, 11, 15, 10, 0, 0).getTime()
  const primaryReset = new Date(2026, 11, 15, 14, 30, 0).getTime()
  const secondaryReset = new Date(2026, 11, 16, 9, 5, 0).getTime()
  const limits = normalizeRateLimits({
    rateLimits: { primary: { usedPercent: 99 }, secondary: { usedPercent: 99 } },
    rateLimitsByLimitId: {
      other: { limitId: 'other', primary: { usedPercent: 1 } },
      codex: {
        limitId: 'codex', planType: 'plus',
        primary: { usedPercent: 18, windowDurationMins: 300, resetsAt: primaryReset / 1000 },
        secondary: { usedPercent: 64, windowDurationMins: 10080, resetsAt: secondaryReset },
        credits: { hasCredits: true, unlimited: false, balance: '12.50' },
      },
    },
  })
  assert.equal(limits.primary.usedPercent, 18)
  assert.deepEqual(infoLines({ rateLimits: limits }, now), [
    '额度：5 小时 剩余 82%（14:30 重置） · 7 天 剩余 36%（12月16日 09:05 重置）',
    '额度余额：12.50',
  ])
  assert.equal(formatWindowLabel(300, 0), '5 小时')
  assert.equal(formatWindowLabel(10080, 1), '7 天')
  assert.equal(formatWindowLabel(45, 0), '45 分钟')
  assert.equal(formatWindowLabel(null, 1), '次要额度')
  assert.equal(formatReset(primaryReset, now), '14:30')
  assert.equal(formatReset(secondaryReset, now), '12月16日 09:05')
  assert.equal(normalizeRateLimits({ rateLimits: { limitId: 'other', primary: { usedPercent: 1 } } }), null)
  assert.equal(normalizeRateLimits({ rateLimits: { primary: { usedPercent: 120 } } }).primary.usedPercent, 100)
  assert.equal(promptStatus({ rateLimits: limits }, {}),
    ' · 额度 5 小时 82% · 7 天 36%')
})

test('account formatting keeps plan, email and workspace; credentials are absent and long values truncated', () => {
  const account = normalizeAccount({
    account: {
      type: 'chatgpt', email: 'dev@example.com', planType: 'plus',
      workspaceName: 'w'.repeat(200),
    },
    requiresOpenaiAuth: true,
  })
  assert.equal(account.email, 'dev@example.com')
  assert.equal(account.workspaceName.length, 120)
  assert.equal(account.requiresOpenaiAuth, true)
  assert.match(infoLines({ account })[0], /^账号：plus · dev@example\.com · w+$/)
  assert.equal(normalizeAccount({ account: null }), null)
})

test('model appears once in the prompt suffix', () => {
  assert.equal(promptStatus({ model: 'gpt-5' }, { model: 'gpt-5' }), '')
  assert.equal(promptStatus({ model: 'gpt-5' }, {}), ' · gpt-5')
  assert.equal(promptStatus({}, {}), '')
})

test('remote status fields cannot inject terminal lines or controls', () => {
  const lines = infoLines({
    model: 'gpt-5\nforged',
    account: { planType: 'plus', email: 'dev@example.com\u001b[31m\nnext', workspaceName: 'team' },
  })
  assert.deepEqual(lines, [
    '模型：gpt-5 forged',
    '账号：plus · dev@example.com [31m next · team',
  ])
  assert.equal(promptStatus({ model: 'gpt-5\nforged' }, {}), ' · gpt-5 forged')
})
