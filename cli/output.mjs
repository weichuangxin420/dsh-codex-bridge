function takePrefixByBytes(text, maxBytes) {
  if (maxBytes <= 0) return ['', text]
  if (Buffer.byteLength(text) <= maxBytes) return [text, '']
  let used = 0
  let index = 0
  for (const char of text) {
    const size = Buffer.byteLength(char)
    if (used + size > maxBytes) break
    used += size
    index += char.length
  }
  return [text.slice(0, index), text.slice(index)]
}

function dropPrefixToBytes(text, bytes) {
  if (bytes <= 0) return text
  let dropped = 0
  let index = 0
  for (const char of text) {
    if (dropped >= bytes) break
    dropped += Buffer.byteLength(char)
    index += char.length
  }
  return text.slice(index)
}

/**
 * Bounded UTF-8 output buffer that keeps a head and a tail. It is used for
 * command results, tool previews and background job logs so the final error
 * line survives even when the middle of a large output is dropped.
 */
export function createOutputBuffer(maxBytes = 12 * 1024, { headRatio = 0.35 } = {}) {
  const limit = Math.max(1, Math.floor(maxBytes))
  const headLimit = Math.max(0, Math.min(limit - 1, Math.floor(limit * headRatio)))
  const tailLimit = Math.max(0, limit - headLimit)
  let head = ''
  let tail = ''
  let headBytes = 0
  let tailBytes = 0
  let totalBytes = 0
  let overflowed = false

  return {
    write(chunk) {
      const text = String(chunk ?? '')
      if (!text) return
      totalBytes += Buffer.byteLength(text)
      let rest = text
      if (headBytes < headLimit) {
        const [prefix, remainder] = takePrefixByBytes(rest, headLimit - headBytes)
        head += prefix
        headBytes += Buffer.byteLength(prefix)
        rest = remainder
      }
      if (!rest) return
      tail += rest
      tailBytes += Buffer.byteLength(rest)
      while (tailBytes > tailLimit) {
        overflowed = true
        const before = tail
        tail = dropPrefixToBytes(tail, tailBytes - tailLimit)
        tailBytes = Buffer.byteLength(tail)
        if (tail === before) break
      }
    },
    get truncated() {
      return overflowed || totalBytes > headBytes + tailBytes
    },
    get length() {
      return totalBytes
    },
    text() {
      if (!this.truncated) return head + tail
      const omitted = Math.max(0, totalBytes - headBytes - tailBytes)
      return head + (head ? '\n' : '') + '… (' + omitted + ' bytes omitted) …' + (tail ? '\n' + tail : '')
    },
    tail(maxBytes = limit) {
      const source = overflowed ? tail : head + tail
      if (Buffer.byteLength(source) <= maxBytes) return source
      return dropPrefixToBytes(source, Buffer.byteLength(source) - maxBytes)
    },
  }
}
