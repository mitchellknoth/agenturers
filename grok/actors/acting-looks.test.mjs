import test from 'node:test'
import assert from 'node:assert/strict'
import { battleReadings, readings } from '../battle-scenes.mjs'
import { performanceAt } from './diction.mjs'

const read = (name, mode) => battleReadings(name)[readings.indexOf(mode)]

test('Thorn checks the listener after glancing away and softens the excuse', () => {
  const line = read('Thorn', 'rest')
  const glance = performanceAt(line, 0.21)
  const tuck = performanceAt(line, 0.56)
  const answer = performanceAt(line, line.accent + 0.44)
  assert.ok(glance.gaze < -0.07 && glance.lower > 0.8)
  assert.ok(glance.fluster === 0 && glance.smile < 0)
  assert.ok(tuck.nod > glance.nod + 0.08 && tuck.turn < glance.turn)
  assert.ok(answer.gaze > glance.gaze && answer.lower < 0.25)
  assert.ok(answer.fluster > 0.9 && answer.smile > 0 && answer.smile < 0.25)
  assert.ok(answer.brow > 0 && answer.blink < 0.01)
})

test('Goldveil catches the light before her head turns, then smiles', () => {
  const line = read('Goldveil', 'mark')
  const spot = performanceAt(line, 0.16)
  const follow = performanceAt(line, line.accent + 0.15)
  const grin = performanceAt(line, line.change + 0.24)
  assert.ok(spot.glint > 0.9 && spot.wide > 0.26 && spot.smile < 0)
  assert.ok(follow.turn > spot.turn + 0.14 && follow.nod > spot.nod + 0.1)
  assert.ok(grin.blink > 0.95 && grin.smile > 0.5 && grin.glint === 0)
})

test('Marshal holds eye contact until the signal, then nods without a glance away', () => {
  const line = read('Marshal', 'measured')
  const first = performanceAt(line, 0)
  const signal = performanceAt(line, line.reach)
  assert.ok(signal.nod > first.nod + 0.08 && signal.brow < first.brow - 0.5)
  for (const key of line.keys) {
    const pose = performanceAt(line, key.at)
    assert.equal(pose.gaze, first.gaze)
    assert.equal(pose.turn, first.turn)
    assert.equal(pose.blink, 0)
  }
})

test('eye direction preserves the speech track and the reduced motion hold', () => {
  for (const line of [read('Marshal', 'measured'), read('Goldveil', 'mark'), read('Thorn', 'rest')]) {
    const plain = { ...line, look: undefined }
    for (let t = 0; t <= line.duration; t += 1 / 60) {
      const cue = performanceAt(line, t), base = performanceAt(plain, t)
      for (const key of ['open', 'round', 'teeth', 'tongue', 'beat']) assert.equal(cue[key], base[key])
    }
    const held = performanceAt(line, 0, true)
    assert.deepEqual(held, performanceAt(line, line.accent, true))
    assert.equal(held.blink, 0)
    assert.equal(held.open, 0)
  }
})
