import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

// Probe the forehead and upper cranium above the open hairline. Offsetting
// a fitted dome toward its part used to expose skin on the opposite side.
test('each crown surrounds the head contour through a full turn', () => {
  const ray = new Raycaster()
  const rings = [
    // Height, minimum lateral and forward radii of the covered head.
    [0.251, 0.17, 0.142],
    [0.304, 0.13, 0.111],
    [0.329, 0.084, 0.078],
  ]
  for (const { role, name } of pilots) {
    const actor = createActor(role, name)
    try {
      // The isolated clone shares the field mesh in its authored coordinate frame.
      const crown = actor.root.getObjectByName('hairCrown').clone(false)
      for (const [height, width, depth] of rings) {
        for (let i = 0; i < 32; i++) {
          const a = ((i + 0.37) * Math.PI) / 16,
            x = Math.sin(a),
            z = Math.cos(a)
          ray.set(new Vector3(0.6 * x, height, 0.6 * z), new Vector3(-x, 0, -z))
          const hit = ray.intersectObject(crown, false)[0]
          const contour = 1 / Math.hypot(x / width, z / depth)
          assert.ok(hit && 0.6 - hit.distance > contour, `${name} at height ${height}, heading ${i}`)
        }
      }
    } finally {
      actor.dispose()
    }
  }
})
