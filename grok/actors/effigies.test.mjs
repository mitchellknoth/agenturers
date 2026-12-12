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
