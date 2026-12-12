import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inspectionTurn } from './inspection-turn.mjs'

const small = Math.PI / 12
const large = 2 * small
const close = (value, expected) =>
  assert.ok(Math.abs(value - expected) < 1e-8, `${value} vs ${expected}`)

test('rotation follows elapsed time, stops exactly and never passes its mark', () => {
  for (const direction of [small, -large]) {
    const model = inspectionTurn()
    model.step(direction, 16)
    close(model.sample(10), 0) // Frame timestamp can precede the DOM event.
    const sparse = inspectionTurn()
    sparse.step(direction, 16)
    let previous = 0
    for (let now = 20; now <= 180; now += 10) {
      const fraction = model.sample(now) / direction
      assert.ok(fraction > previous && fraction < 1)
      previous = fraction
    }
    close(sparse.sample(180), model.sample(180))
    assert.equal(model.moving, true)
    close(model.sample(240), direction)
    assert.equal(model.moving, false)
    close(sparse.sample(10000), direction)
  }
})

test('repeated inputs carry velocity and add exact steps, including changes of direction', () => {
  const model = inspectionTurn()
  model.step(large, 0)
  const before = model.sample(89.99)
  const at = model.sample(90)
  model.step(small, 90)
  const after = model.sample(90.01)
  assert.ok(before < at && at < after)
  assert.ok(Math.abs((after - at) / (at - before) - 1) < 0.001)
  model.step(large, 140)
  const peak = model.sample(200)
  model.step(-large, 200)
  model.step(-large, 200)
  assert.ok(peak > small)
  for (let now = 201; now < 420; now++) {
    const yaw = model.sample(now)
    assert.ok(yaw < peak && yaw >= small - 1e-8)
  }
  close(model.sample(440), small)
  assert.equal(model.moving, false)
})

test('a drag takes over at the painted pose and Home chooses the nearest front', () => {
  for (const sign of [-1, 1]) {
    const model = inspectionTurn()
    model.step(sign * large, 0)
    const partial = model.sample(95)
    const front = sign * 6 * Math.PI
    model.drag(front)
    assert.equal(model.moving, false)
    close(model.sample(500), front + partial)
    model.step(0, 500)
    const remaining = sign * (model.sample(575) - front)
    assert.ok(remaining > 0 && remaining < Math.abs(partial))
    close(model.sample(900), front)
    model.step(sign * small, 909)
    model.reset()
    close(model.sample(920), 0)
    assert.equal(model.moving, false)
  }
})

test('switching to reduced motion settles a turn immediately and leaves no pending work', () => {
  const model = inspectionTurn()
  model.step(small, 0)
  close(model.sample(1, true), small)
  assert.equal(model.moving, false)
  model.step(large, 2, true)
  close(model.sample(2), small + large)
  model.step(0, 3, true)
  close(model.sample(3), 0)
  assert.equal(model.moving, false)
})
