import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createActor } from '../actors.mjs'

test('the Wraith and Ivory Castellan retain the encounter framing and fit their idle mesh budgets', () => {
  for (const [kind, id, height, meshLimit] of [
    ['wraith', 'e-0', undefined, 12],
    ['king', 'e-39', 4.9, 18],
  ]) {
    const actor = createActor(kind, '', id)
    try {
      actor.update(0)
      assert.equal(actor.height, height)
      let meshes = 0
      let triangles = 0
      actor.root.traverseVisible((part) => {
        if (!part.isMesh) return
        meshes++
        triangles += (part.geometry.index?.count ?? part.geometry.attributes.position.count) / 3
      })
      assert.ok(meshes <= meshLimit, kind + ' visible meshes: ' + meshes)
      assert.ok(triangles < 5500, kind + ' visible triangles: ' + triangles)
    } finally {
      actor.dispose()
    }
  }
})

test('the split shroud trails each Wraith independently and holds still at zero dt', () => {
  const active = createActor('wraith', '', 'e-0')
  const idle = createActor('wraith', '', 'e-2')
  try {
    const wake = active.root.getObjectByName('spiritWake')
    const other = idle.root.getObjectByName('spiritWake')
    active.play('strike')
    for (let frame = 0; frame < 30; frame++) active.update(1 / 60)
    assert.ok(Math.abs(wake.rotation.x) > 0.005)
    assert.equal(Math.abs(other.rotation.x), 0)
    const held = wake.quaternion.clone()
    active.update(0)
    assert.ok(held.equals(wake.quaternion))
    for (let frame = 0; frame < 120; frame++) active.update(1 / 60)
    assert.ok(Math.abs(wake.rotation.x) < 0.001)
  } finally {
    active.dispose()
    idle.dispose()
  }
})

test('named Wraiths keep the original bounds used by the encounter camera', () => {
  for (const [id, height, reach] of [
    ['e-40', 3.3, 1.2682620668411255],
    ['e-41', 3.3, 1.205359983444214],
    ['e-46', 3.6, 1.0984719848632813],
  ]) {
    const actor = createActor('wraith', '', id)
    try {
      assert.equal(actor.height, height)
      assert.ok(Math.abs(actor.reach - reach) < 1e-6, id)
    } finally {
      actor.dispose()
    }
  }
})
