import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copyText } from './clipboard.mjs'

test('wait for an issued write, skip dismissed drafts and release the queue after a denial', async (t) => {
  const seen = []
  let finish
  const previous = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  t.after(() => {
    if (previous) Object.defineProperty(navigator, 'clipboard', previous)
    else delete navigator.clipboard
  })
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText(text) {
        seen.push(text)
        if (text === 'old') return new Promise((resolve) => (finish = resolve))
        if (text === 'denied') throw Error('Blocked')
        if (text === 'refused') return Promise.reject(Error('Blocked'))
      },
    },
  })
  const open = () => true
  let showing = true
  const old = copyText('old', open)
  assert.deepEqual(seen, ['old'])
  const stale = copyText('dismissed', () => showing)
  const denied = assert.rejects(copyText('denied', open), /Blocked/)
  const refused = assert.rejects(copyText('refused', open), /Blocked/)
  const newer = copyText('new', open)
  const latest = copyText('latest', open)
  showing = false
  assert.deepEqual(seen, ['old'])
  finish()
  assert.equal(await old, true)
  assert.equal(await stale, false)
  await Promise.all([denied, refused])
  assert.equal(await newer, true)
  assert.equal(await latest, true)
  assert.deepEqual(seen, ['old', 'denied', 'refused', 'new', 'latest'])
})
