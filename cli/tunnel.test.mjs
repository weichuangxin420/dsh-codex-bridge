import assert from 'node:assert/strict'
import test from 'node:test'
import { checkEffectiveForwards, parseAllocatedPort } from './tunnel.mjs'

test('effective SSH config allows only the temporary loopback reverse forward', () => {
  checkEffectiveForwards([
    'host dev-vps',
    'remoteforward [127.0.0.1]:0 [127.0.0.1]:45678',
    'clearallforwardings no',
  ].join('\n'), 45678)
  assert.throws(() => checkEffectiveForwards(
    'remoteforward [127.0.0.1]:0 [127.0.0.1]:45678\nlocalforward 127.0.0.1:8080 127.0.0.1:80', 45678),
  /转发/u)
  assert.throws(() => checkEffectiveForwards(
    'remoteforward [127.0.0.1]:0 [127.0.0.1]:45678\ndynamicforward 1080', 45678),
  /转发/u)
  assert.throws(() => checkEffectiveForwards(
    'remoteforward [127.0.0.1]:0 [127.0.0.1]:45678\nclearallforwardings yes', 45678),
  /ClearAllForwardings/u)
})

test('SSH remote forward allocation announcement is parsed with CRLF and bounds', () => {
  assert.equal(parseAllocatedPort('Allocated port 54321 for remote forward to 127.0.0.1:45678\r\n', 45678), 54321)
  assert.equal(parseAllocatedPort('Allocated port 0 for remote forward to 127.0.0.1:45678\n', 45678), null)
  assert.equal(parseAllocatedPort('Allocated port 54321 for remote forward to 127.0.0.1:99999\n', 45678), null)
})
