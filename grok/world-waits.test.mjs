import assert from 'node:assert/strict'
import test from 'node:test'
import { PartyWaits } from './world-waits.mjs'

test('pending calls have fixed deadlines, bounded capacity and scoped wakeups', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const waits = new PartyWaits()
  const calls = []
  const probes = Array(64).fill(0)
  const busy = () => new Error('busy')
  for (let i = 0; i < probes.length; i++)
    calls.push(waits.wait(i, 'p-' + i, 100, () => {
      probes[i]++
      return { target: 'e-' + i }
    }, busy))
  assert.throws(() => waits.wait(64, 'p-64', 1, () => ({}), busy), /busy/)
  t.mock.timers.tick(99)
  waits.committed(new Set(['p-2', 'e-7']))
  assert.deepEqual(probes.map((v, i) => v === 2 ? i : -1).filter(i => i >= 0), [2, 7])
  t.mock.timers.tick(1)
  assert.ok((await Promise.all(calls)).every(r => r.status === 'waiting'))
  assert.equal(waits.pending.size, 0)
})
