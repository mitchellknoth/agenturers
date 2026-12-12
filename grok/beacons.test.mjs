import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { beacons } from './beacons.mjs'

test('only living fights with retained damage signal, and absent hunts clear all slots', () => {
  const scene = new Scene()
  const signals = beacons(scene, (x, z) => x + z)
  const traveler = { x: 0, z: 0 }
  const fight = { id: 'e-39', hp: 10, contributors: 1, x: 0, z: -45 }
  signals.setHunts([
    fight,
    { ...fight, x: 80, contributors: 3 },
    { ...fight, hp: 0 },
    { ...fight, contributors: 0 },
  ])
  signals.update(1, traveler)
  const [a, b] = scene.children
  assert.equal(scene.children.length, 2)
  assert.equal(a.geometry, b.geometry)
  assert.deepEqual(a.position.toArray(), [0, -45, -45])
  assert.ok(a.visible && b.visible)
  signals.setHunts([
    { ...fight, contributors: 0 },
    { ...fight, x: 80, contributors: 2 },
  ])
  signals.update(0, traveler)
  assert.deepEqual(scene.children, [a, b])
  assert.ok(a.visible && !b.visible)
  signals.setHunts()
  assert.ok(scene.children.every((mesh) => !mesh.visible))
})

test('the signal fades with traveler distance and holds its pose at zero dt', () => {
  const scene = new Scene()
  const signals = beacons(scene, () => 0)
  signals.setHunts([{ hp: 90, contributors: 1, x: 0, z: 0 }])
  const [mesh] = scene.children
  signals.update(1, { x: 60, z: 0 })
  const { strength, clock } = mesh.material.uniforms
  assert.equal(strength.value, 1)
  const angle = mesh.rotation.y
  signals.update(0, { x: 31, z: 0 })
  assert.equal(mesh.rotation.y, angle)
  assert.equal(clock.value, 1)
  assert.equal(strength.value, 0.5)
  assert.ok(mesh.scale.y < 0.6)
  signals.update(0, { x: 8, z: 0 })
  assert.equal(mesh.visible, false)
  signals.update(1, { x: 80, z: 0 })
  assert.ok(mesh.visible && mesh.rotation.y !== angle)
  assert.equal(mesh.scale.y, 1)
})
