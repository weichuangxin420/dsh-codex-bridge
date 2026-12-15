const MAX_HISTORY = 200

function sanitizeInsert(value) {
  return String(value)
    .replace(/\r\n?/gu, '\n')
    .replace(/\t/gu, '  ')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, c => c === '\n' ? '\n' : '')
}

function previousIndex(text, index) {
  if (index <= 0) return 0
  const code = text.charCodeAt(index - 1)
  return code >= 0xdc00 && code <= 0xdfff && index >= 2 ? index - 2 : index - 1
}

function nextIndex(text, index) {
  if (index >= text.length) return text.length
  const code = text.charCodeAt(index)
  return code >= 0xd800 && code <= 0xdbff && index + 2 <= text.length ? index + 2 : index + 1
}

function lineStart(text, cursor) {
  if (cursor <= 0) return 0
  const index = text.lastIndexOf('\n', cursor - 1)
  return index === -1 ? 0 : index + 1
}

function lineEnd(text, cursor) {
  const index = text.indexOf('\n', cursor)
  return index === -1 ? text.length : index
}

export function createEditorState({ history = [] } = {}) {
  return {
    text: '', cursor: 0, history, historyIndex: -1, historyDraft: '',
    pasting: false, pasteCR: false,
  }
}

export function clearEditor(state) {
  state.text = ''
  state.cursor = 0
  state.historyIndex = -1
  state.historyDraft = ''
  state.pasting = false
  state.pasteCR = false
  return state
}

export function pushHistory(state, value) {
  if (typeof value !== 'string' || !value.trim()) return
  if (value.length > 20000) value = value.slice(0, 20000)
  if (state.history[state.history.length - 1] !== value) state.history.push(value)
  if (state.history.length > MAX_HISTORY) state.history.splice(0, state.history.length - MAX_HISTORY)
  state.historyIndex = -1
  state.historyDraft = ''
}

function resetHistoryNavigation(state) {
  state.historyIndex = -1
  state.historyDraft = ''
}

function insert(state, value) {
  if (!value) return false
  const before = state.text.slice(0, state.cursor)
  const after = state.text.slice(state.cursor)
  state.text = before + value + after
  state.cursor += value.length
  resetHistoryNavigation(state)
  return true
}

function insertNewline(state) {
  return insert(state, '\n')
}

function deleteBefore(state) {
  if (state.cursor <= 0) return false
  const start = previousIndex(state.text, state.cursor)
  state.text = state.text.slice(0, start) + state.text.slice(state.cursor)
  state.cursor = start
  resetHistoryNavigation(state)
  return true
}

function deleteAfter(state) {
  if (state.cursor >= state.text.length) return false
  const end = nextIndex(state.text, state.cursor)
  state.text = state.text.slice(0, state.cursor) + state.text.slice(end)
  resetHistoryNavigation(state)
  return true
}

function move(state, target) {
  if (target === state.cursor) return false
  state.cursor = Math.max(0, Math.min(state.text.length, target))
  return true
}

function historyMove(state, direction) {
  if (!state.history.length) return false
  if (direction < 0) {
    if (state.historyIndex === -1) {
      state.historyDraft = state.text
      state.historyIndex = state.history.length
    }
    if (state.historyIndex === 0) return false
    state.historyIndex -= 1
    state.text = state.history[state.historyIndex]
    state.cursor = state.text.length
    return true
  }
  if (state.historyIndex === -1) return false
  state.historyIndex += 1
  if (state.historyIndex >= state.history.length) {
    state.historyIndex = -1
    state.text = state.historyDraft
  } else state.text = state.history[state.historyIndex]
  state.cursor = state.text.length
  return true
}

function deletePreviousWord(state) {
  if (state.cursor <= 0) return false
  let start = state.cursor
  while (start > 0 && /\s/u.test(state.text[start - 1])) start -= 1
  while (start > 0 && !/\s/u.test(state.text[start - 1])) start -= 1
  state.text = state.text.slice(0, start) + state.text.slice(state.cursor)
  state.cursor = start
  resetHistoryNavigation(state)
  return true
}

function isModifiedEnter(sequence) {
  if (typeof sequence !== 'string') return false
  const csiU = /^\x1b\[13;(\d+)(?:;\d+)?u$/u.exec(sequence)
  if (csiU) return Number(csiU[1]) > 1
  const xterm = /^\x1b\[27;(\d+);13~$/u.exec(sequence)
  if (xterm) return Number(xterm[1]) > 1
  return false
}

function isPasteEnter(key, str) {
  return key.name === 'enter' || key.name === 'return' || str === '\r' || str === '\n'
}

/**
 * Apply one keypress event to the editable buffer. Paste events are bracketed
 * by paste-start/paste-end from Node's keypress parser, so embedded newlines
 * stay in the buffer instead of submitting multiple messages.
 */
export function applyEditorKey(state, key = {}, str, options = {}) {
  if (key.name === 'paste-start') {
    state.pasting = true
    state.pasteCR = false
    return { type: 'noop' }
  }
  if (key.name === 'paste-end') {
    state.pasting = false
    state.pasteCR = false
    return { type: 'redraw' }
  }
  if (state.pasting) {
    if (isPasteEnter(key, str)) {
      if (str === '\n' || (key.name === 'enter' && str !== '\r')) {
        if (state.pasteCR) {
          state.pasteCR = false
          return { type: 'noop' }
        }
        state.pasteCR = false
        insertNewline(state)
        return { type: 'noop' }
      }
      state.pasteCR = true
      insertNewline(state)
      return { type: 'noop' }
    }
    if (typeof str === 'string' && str) {
      state.pasteCR = false
      insert(state, sanitizeInsert(str))
      return { type: 'noop' }
    }
    return { type: 'noop' }
  }

  const sequence = key.sequence ?? (typeof str === 'string' && str.startsWith('\x1b[') ? str : '')
  if (isModifiedEnter(sequence) || (key.shift && key.name === 'return') || (key.meta && key.name === 'return')) {
    insertNewline(state)
    return { type: 'redraw' }
  }

  if (key.name === 'return' || (key.name === 'enter' && str !== '\n') || str === '\r') {
    return { type: 'submit', value: state.text }
  }
  if (key.name === 'enter' || str === '\n') {
    insertNewline(state)
    return { type: 'redraw' }
  }
  if (key.name === 'escape' || str === '\x1b' || sequence === '\x1b') {
    return { type: 'interrupt', source: 'escape' }
  }
  if (key.ctrl && key.name === 'c') return { type: 'interrupt', source: 'ctrl-c' }
  if (key.ctrl && key.name === 'd') {
    if (!state.text) return { type: 'eof' }
    return { type: deleteAfter(state) ? 'redraw' : 'noop' }
  }
  if (key.name === 'tab' || str === '\t') {
    if (typeof options.complete !== 'function') return { type: 'noop' }
    const completion = options.complete(state.text, state.cursor)
    if (!completion) return { type: 'noop' }
    if (typeof completion.text === 'string') state.text = completion.text
    if (Number.isInteger(completion.cursor)) state.cursor = Math.max(0, Math.min(state.text.length, completion.cursor))
    resetHistoryNavigation(state)
    return completion.candidates?.length > 1
      ? { type: 'candidates', candidates: completion.candidates }
      : { type: 'redraw' }
  }
  if (key.name === 'backspace' || str === '\b' || str === '\x7f') {
    return { type: deleteBefore(state) ? 'redraw' : 'noop' }
  }
  if (key.name === 'delete') return { type: deleteAfter(state) ? 'redraw' : 'noop' }
  if (key.name === 'left') return { type: move(state, previousIndex(state.text, state.cursor)) ? 'redraw' : 'noop' }
  if (key.name === 'right') return { type: move(state, nextIndex(state.text, state.cursor)) ? 'redraw' : 'noop' }
  if (key.name === 'home') return { type: move(state, lineStart(state.text, state.cursor)) ? 'redraw' : 'noop' }
  if (key.name === 'end') return { type: move(state, lineEnd(state.text, state.cursor)) ? 'redraw' : 'noop' }
  if (key.name === 'up') return { type: historyMove(state, -1) ? 'redraw' : 'noop' }
  if (key.name === 'down') return { type: historyMove(state, 1) ? 'redraw' : 'noop' }
  if (key.ctrl && key.name === 'a') return { type: move(state, lineStart(state.text, state.cursor)) ? 'redraw' : 'noop' }
  if (key.ctrl && key.name === 'e') return { type: move(state, lineEnd(state.text, state.cursor)) ? 'redraw' : 'noop' }
  if (key.ctrl && key.name === 'u') {
    const start = lineStart(state.text, state.cursor)
    if (start === state.cursor) return { type: 'noop' }
    state.text = state.text.slice(0, start) + state.text.slice(state.cursor)
    state.cursor = start
    resetHistoryNavigation(state)
    return { type: 'redraw' }
  }
  if (key.ctrl && key.name === 'k') {
    const end = lineEnd(state.text, state.cursor)
    if (end === state.cursor) return { type: 'noop' }
    state.text = state.text.slice(0, state.cursor) + state.text.slice(end)
    resetHistoryNavigation(state)
    return { type: 'redraw' }
  }
  if (key.ctrl && key.name === 'w') return { type: deletePreviousWord(state) ? 'redraw' : 'noop' }
  if (key.ctrl || key.meta) return { type: 'noop' }
  if (typeof str === 'string' && str) {
    const value = sanitizeInsert(str)
    if (!value) return { type: 'noop' }
    insert(state, value)
    return { type: 'redraw' }
  }
  return { type: 'noop' }
}
