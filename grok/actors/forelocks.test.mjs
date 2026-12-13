import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster } from 'three'
import { createActor } from '../actors.mjs'

test('the front sweeps start inside the crown and clear the eyes through a turn', () => {
  const ray = new Raycaster()
  for (const [role, name] of [
    ['warden', 'Marshal'],
    ['seer', 'Glasswing'],
    ['seer', 'Runekeeper'],
    ['ranger', 'Goldveil'],
    ['ranger', 'Pathfinder'],
  ]) {
    const actor = createActor(role, name)
    try {
      const crown = actor.root.getObjectByName('hairCrown').clone(false)
      const { position, uv } = crown.geometry.attributes
      // Check the centre of each added root against the underlying cut.
      let roots = 0
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i)
        if (uv.getY(i) !== 0 || u < 460 || u >= 464 || u % 1 !== 0.5) continue
        ray.ray.origin.set(position.getX(i), position.getY(i), 1)
        ray.ray.direction.set(0, 0, -1)
        const cover = ray.intersectObject(crown, false).find((hit) => hit.uv.x < 460)
        assert.ok(cover && cover.point.z > position.getZ(i), name + ' exposed root')
        roots++
      }
      assert.equal(roots, 4)
      for (let degrees = -55; degrees <= 55; degrees += 5) {
        const angle = degrees * Math.PI / 180
        ray.ray.direction.set(Math.sin(angle), 0, Math.cos(angle))
        for (const x of [-0.09, -0.078, -0.066, 0.066, 0.078, 0.09]) {
          for (const y of [0.055, 0.064, 0.071]) {
            ray.ray.origin.set(x, y, 0.158)
            const hits = ray.intersectObject(crown, false)
            assert.ok(hits.every((h) => h.uv.x < 460 || h.uv.x >= 474), name + ' eye at ' + degrees)
          }
        }
      }
    } finally {
      actor.dispose()
    }
  }
})
