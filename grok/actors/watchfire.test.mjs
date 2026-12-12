import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Scene, Group } from 'three'
import { watchfireEffects } from './watchfire.mjs'

test('one reusable Watchfire draw follows the acting pilot, even across consecutive seats', () => {
  const scene = new Scene(),
    effects = watchfireEffects(scene)
  const first = { root: new Group() },
    next = { root: new Group() }
  first.root.position.set(9, 4, 0)
  next.root.position.set(1, 7, 2)
  next.root.scale.setScalar(1.11)
  const step = (dt) => effects.update(dt, () => true)
  for (const kind of [undefined, 'guard', 'trace', 'PRIVATE']) effects.start(first, kind)
  assert.equal(scene.children.length, 0)
  const geometry = new Map()
  for (let i = 0; i < 20; i++) {
    const kind = i % 2 ? 'shelter' : 'flare',
      source = i % 2 ? next : first
    effects.start(source, kind)
    step(0.08)
    assert.equal(scene.children.length, 1)
    const m = scene.children[0]
    assert.ok(m.visible && m.isMesh && m.material.forceSinglePass)
    assert.equal(m.castShadow, false)
    assert.deepEqual(m.position, source.root.position)
    assert.deepEqual(m.scale, source.root.scale)
    source.root.position.x += 0.3
    step(0.12)
    assert.deepEqual(m.position, source.root.position)
    assert.equal(m.material.uniforms.fire.value, Number(kind === 'flare'))
    if (geometry.has(kind)) assert.equal(m.geometry, geometry.get(kind))
    else {
      geometry.set(kind, m.geometry)
      for (const a of Object.values(m.geometry.attributes)) {
        assert.equal(a.count, m.geometry.attributes.position.count)
        assert.ok(a.array.every(Number.isFinite))
      }
      assert.ok(m.geometry.index.array.every((k) => k < m.geometry.attributes.position.count))
      assert.ok(m.geometry.index.count / 3 <= 1800)
    }
    effects.clear()
    assert.equal(m.visible, false)
  }
  assert.notEqual(geometry.get('flare'), geometry.get('shelter'))
})

test('Watchfire breaks only on its own counter contact, then clears on timeout or dismissal', () => {
  const scene = new Scene(),
    effects = watchfireEffects(scene)
  const pilot = { root: new Group() },
    other = { root: new Group() }
  const step = (dt) => effects.update(dt, () => true)
  for (const impact of [0.47, 0.78]) {
    effects.start(pilot, 'flare')
    const mesh = scene.children[0]
    step(impact - 0.016)
    effects.contact(other)
    step(0.016)
    assert.equal(mesh.material.uniforms.impact.value, -1)
    effects.contact(pilot)
    step(0.016)
    assert.equal(mesh.material.uniforms.impact.value, 0)
    effects.contact(pilot)
    step(0.125)
    assert.ok(mesh.material.uniforms.impact.value > 0)
    step(0.16)
    step(0.016)
    assert.equal(mesh.visible, false)
  }
  effects.start(other, 'shelter')
  step(0.1)
  effects.update(0.016, (a) => a === pilot)
  step(0.02)
  assert.equal(scene.children[0].visible, false)
  effects.start(other, 'shelter')
  step(1.2)
  assert.equal(scene.children[0].visible, false)
  effects.start(other, 'shelter')
  step(0.15)
  effects.clear()
  step(0.1)
  assert.equal(scene.children[0].visible, false)
})
