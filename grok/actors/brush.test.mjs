import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, PerspectiveCamera, Scene } from 'three'
import { strikeEffects } from './strikes.mjs'
import { timing } from './combat.mjs'

test('eight simultaneous ink impacts share geometry and retire exactly once', () => {
  const scene = new Scene(), camera = new PerspectiveCamera()
  const fx = strikeEffects(scene)
  const rig = (x) => {
    const root = new Group()
    root.position.x = x
    for (const name of ['grip-1', 'chest']) {
      const anchor = new Group()
      anchor.name = name
      root.add(anchor)
    }
    return { root }
  }
  const a = rig(1), b = rig(-1)
  for (let i = 0; i < 8; i++) fx.start(a, b, 'rend', 16)
  assert.equal(fx.available(), false)
  const { windup, travel } = timing('rend')
  let hits = 0
  const step = dt => fx.update(dt, () => true, () => hits++, camera)
  step(windup + travel * .5)
  const stroke = scene.children[0].children[0].children[0]
  for (const group of scene.children) {
    const [flight] = group.children
    assert.ok(flight.visible && flight.scale.x < 0, 'counter leads toward screen left')
    assert.equal(flight.children[0].geometry, stroke.geometry)
  }
  step(travel)
  assert.equal(hits, 8)
  for (const group of scene.children) {
    const [flight, impact] = group.children
    assert.ok(!flight.visible && impact.visible)
    assert.equal(impact.children.length, 2)
    assert.equal(impact.position.x, -1, 'contact starts on the receiver')
  }
  fx.finishStatic(() => true, () => assert.fail('duplicate damage'))
  assert.equal(scene.children.length, 0)
  assert.ok(fx.available())
})
