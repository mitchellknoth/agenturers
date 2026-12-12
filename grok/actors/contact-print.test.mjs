import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { createActor } from '../actors.mjs'
import { bakeContact } from './contact-print.mjs'

test('a narrow fastening softens at both edges without casting from the back, arms or jacket itself', () => {
  const chest = new Group()
  const jacket = new Mesh(
    new PlaneGeometry(0.4, 0.4).translate(0, 0.2, 0.04),
    new ShaderMaterial({ uniforms: { relief: { value: null } } }),
  )
  jacket.name = 'jacket'
  const arm = new Group()
  const strip = (x, z) => new Mesh(new PlaneGeometry(0.025, 0.225).translate(x, 0.2, z))
  arm.add(strip(0.1, 0.1))
  chest.add(jacket, strip(-0.1, -0.1), arm, strip(0, 0.1))
  bakeContact(chest, 'jacket', 'relief', { originY: 0, minZ: 0.02, soften: true })
  try {
    const { data, width } = jacket.material.uniforms.relief.value.image
    const pixel = (col, row) => data[row * width + col]
    // The front strip spans columns 60 through 67, centered in the mask.
    assert.deepEqual(
      [58, 59, 60, 61, 66, 67, 68, 69].map((i) => pixel(i, 64)),
      [0, 64, 191, 255, 255, 191, 64, 0],
    )
    assert.deepEqual(
      [26, 27, 28, 29].map((i) => pixel(64, i)),
      [0, 64, 191, 255],
    )
    assert.equal(pixel(32, 64), 0)
    assert.equal(pixel(96, 64), 0)
    assert.equal(pixel(64, 4), 0)
  } finally {
    chest.traverse((mesh) => {
      mesh.material?.dispose()
      mesh.geometry?.dispose()
    })
  }
})

test('two copies share the fitted shadow until the last copy leaves, while a different pilot has its own', () => {
  const leader = createActor('seer', 'Glasswing')
  const twin = createActor('seer', 'Glasswing')
  const other = createActor('seer', 'Runekeeper')
  const shadow = (hero) => hero.root.getObjectByName('jacket').material.uniforms.relief.value
  try {
    const mask = shadow(leader)
    assert.equal(mask, shadow(twin))
    assert.notDeepEqual(mask.image.data, shadow(other).image.data)
    assert.ok(mask.image.data.some((v) => v > 0 && v < 255))
    assert.ok(mask.image.data.includes(0) && mask.image.data.includes(255))
    const before = mask.image.data.slice()
    leader.play('guard')
    for (let i = 0; i < 40; i++) leader.update(1 / 60, false, 0, true)
    assert.equal(shadow(leader), mask)
    assert.deepEqual(mask.image.data, before)
    let disposed = 0
    mask.addEventListener('dispose', () => disposed++)
    leader.dispose()
    assert.equal(disposed, 0)
    twin.dispose()
    assert.equal(disposed, 1)
  } finally {
    leader.dispose()
    twin.dispose()
    other.dispose()
  }
})
