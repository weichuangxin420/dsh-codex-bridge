// Pure status parsing and display helpers shared by sessions and the terminal.
// Remote engines control these strings, so callers must sanitize before output.

const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const integer = value => Number.isSafeInteger(value) && value >= 0

function visible(value) {
  return typeof value === 'string'
    ? value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').replace(/\s+/gu, ' ').trim()
    : ''
}

function clampPercent(value) {
  return Math.max(0, Math.min(100, value))
}

function formatPercent(value) {
  const rounded = Math.round(clampPercent(value) * 10) / 10
  return (Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)) + '%'
}

function formatCount(value) {
  return Number.isFinite(value) ? new Intl.NumberFormat('en-US').format(Math.round(value)) : '?'
}

function formatCompactCount(value) {
  if (!Number.isFinite(value)) return '?'
  if (value >= 1_000_000) return (value / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M'
  if (value >= 1_000) return (value / 1_000).toFixed(1).replace(/\.0$/, '') + 'k'
  return String(Math.round(value))
}

function resetMilliseconds(value) {
  if (!Number.isFinite(value) || value <= 0) return null
  return value > 1e12 ? value : value * 1000
}

function formatReset(value, now) {
  const time = resetMilliseconds(value)
  if (time === null) return null
  const date = new Date(time)
  if (Number.isNaN(date.getTime())) return null
  const pad = number => String(number).padStart(2, '0')
  const clock = pad(date.getHours()) + ':' + pad(date.getMinutes())
  const current = new Date(now)
  if (date.getFullYear() === current.getFullYear() && date.getMonth() === current.getMonth()
    && date.getDate() === current.getDate()) return clock
  if (date.getFullYear() === current.getFullYear()) return (date.getMonth() + 1) + '月' + date.getDate() + '日 ' + clock
  return date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日 ' + clock
}

function normalizeBreakdown(entry) {
  if (!isRecord(entry)) return null
  const breakdown = {}
  for (const field of ['inputTokens', 'cachedInputTokens', 'outputTokens', 'reasoningOutputTokens', 'totalTokens']) {
    breakdown[field] = integer(entry[field]) ? entry[field] : 0
  }
  return breakdown
}

export function normalizeUsage(tokenUsage) {
  if (!isRecord(tokenUsage)) return null
  const last = normalizeBreakdown(tokenUsage.last)
  const total = normalizeBreakdown(tokenUsage.total)
  if (!last && !total) return null
  return {
    last,
    total,
    contextWindow: integer(tokenUsage.modelContextWindow) && tokenUsage.modelContextWindow > 0
      ? tokenUsage.modelContextWindow : null,
  }
}

function contextUsage(usage) {
  const used = usage?.last?.totalTokens
  const window = usage?.contextWindow
  if (!integer(used) || used <= 0 || !integer(window) || window <= 0) return null
  return { used, window, percent: used / window * 100 }
}

function formatWindowLabel(minutes, index) {
  if (minutes === 300) return '5 小时'
  if (minutes === 10080) return '7 天'
  if (Number.isFinite(minutes) && minutes > 0) {
    if (minutes >= 60) {
      const hours = minutes / 60
      return (Number.isInteger(hours) ? hours : hours.toFixed(1).replace(/\.0$/, '')) + ' 小时'
    }
    return minutes + ' 分钟'
  }
  return index === 0 ? '主要额度' : '次要额度'
}

function normalizeRateWindow(entry) {
  if (!isRecord(entry) || !Number.isFinite(entry.usedPercent)) return null
  return {
    usedPercent: clampPercent(entry.usedPercent),
    windowDurationMins: Number.isFinite(entry.windowDurationMins) && entry.windowDurationMins > 0
      ? entry.windowDurationMins : null,
    resetsAt: Number.isFinite(entry.resetsAt) && entry.resetsAt > 0 ? entry.resetsAt : null,
  }
}

export function normalizeRateLimits(response) {
  const bucket = response?.rateLimitsByLimitId?.codex
  const limits = isRecord(bucket) ? bucket : response?.rateLimits
  if (!isRecord(limits) || (limits.limitId && limits.limitId !== 'codex')) return null
  const primary = normalizeRateWindow(limits.primary)
  const secondary = normalizeRateWindow(limits.secondary)
  const credits = isRecord(limits.credits)
    ? {
      hasCredits: limits.credits.hasCredits === true,
      unlimited: limits.credits.unlimited === true,
      balance: typeof limits.credits.balance === 'string' ? limits.credits.balance.slice(0, 40) : null,
    } : null
  if (!primary && !secondary && !credits) return null
  return {
    limitId: typeof limits.limitId === 'string' ? limits.limitId.slice(0, 60) : null,
    planType: typeof limits.planType === 'string' ? limits.planType.slice(0, 40) : null,
    primary,
    secondary,
    credits,
  }
}

export function normalizeAccount(response) {
  const account = response?.account
  if (!isRecord(account) || typeof account.type !== 'string') return null
  return {
    type: account.type.slice(0, 40),
    email: typeof account.email === 'string' ? account.email.slice(0, 200) : null,
    planType: typeof account.planType === 'string' ? account.planType.slice(0, 40) : null,
    workspaceName: typeof account.workspaceName === 'string' ? account.workspaceName.slice(0, 120) : null,
    requiresOpenaiAuth: response?.requiresOpenaiAuth === true,
  }
}

export function normalizeAcpUsage(update) {
  if (!isRecord(update) || update.sessionUpdate !== 'usage_update') return null
  const used = update.used
  const window = update.size
  if (!integer(used) || used <= 0 || !integer(window) || window <= 0) return null
  return { usedTokens: used, contextWindow: window }
}

export function normalizeAcpUsageToStandard(update) {
  const usage = normalizeAcpUsage(update)
  if (!usage) return null
  return {
    last: { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, reasoningOutputTokens: 0, totalTokens: usage.usedTokens },
    total: null,
    contextWindow: usage.contextWindow,
  }
}

function quotaWindowText(entry, label, now) {
  const remaining = clampPercent(100 - entry.usedPercent)
  const reset = formatReset(entry.resetsAt, now)
  return label + ' 剩余 ' + formatPercent(remaining) + (reset ? '（' + reset + ' 重置）' : '')
}

export function infoLines(info, now = Date.now()) {
  if (!isRecord(info)) return []
  const lines = []
  if (visible(info.model)) lines.push('模型：' + visible(info.model))
  const context = contextUsage(info.usage)
  if (context) {
    lines.push('上下文：' + formatCount(context.used) + ' / ' + formatCount(context.window)
      + ' tokens（' + formatPercent(context.percent) + '）')
  }
  const limits = info.rateLimits
  if (isRecord(limits)) {
    const windows = []
    for (const [index, key] of ['primary', 'secondary'].entries()) {
      const entry = limits[key]
      if (isRecord(entry)) windows.push(quotaWindowText(entry, formatWindowLabel(entry.windowDurationMins, index), now))
    }
    if (windows.length) lines.push('额度：' + windows.join(' · '))
    if (isRecord(limits.credits)) {
      if (limits.credits.unlimited) lines.push('额度余额：无限')
      else if (limits.credits.hasCredits && visible(limits.credits.balance)) {
        lines.push('额度余额：' + visible(limits.credits.balance))
      }
    }
  }
  const account = info.account
  if (isRecord(account)) {
    const parts = []
    if (visible(account.planType)) parts.push(visible(account.planType))
    if (visible(account.email)) parts.push(visible(account.email))
    if (visible(account.workspaceName)) parts.push(visible(account.workspaceName))
    if (parts.length) lines.push('账号：' + parts.join(' · '))
  }
  return lines
}

export function promptStatus(info, target) {
  if (!isRecord(info)) return ''
  const parts = []
  if (visible(info.model) && info.model !== target?.model) parts.push(visible(info.model))
  const context = contextUsage(info.usage)
  if (context) {
    parts.push('上下文 ' + formatPercent(context.percent))
  }
  const limits = info.rateLimits
  if (isRecord(limits)) {
    const windows = []
    for (const [index, key] of ['primary', 'secondary'].entries()) {
      const entry = limits[key]
      if (isRecord(entry) && Number.isFinite(entry.usedPercent)) {
        windows.push(formatWindowLabel(entry.windowDurationMins, index) + ' '
          + formatPercent(100 - entry.usedPercent))
      }
    }
    if (windows.length) parts.push('额度 ' + windows.join(' · '))
  }
  return parts.length ? ' · ' + parts.join(' · ') : ''
}

export { formatPercent, formatCount, formatCompactCount, formatReset, contextUsage, formatWindowLabel }
