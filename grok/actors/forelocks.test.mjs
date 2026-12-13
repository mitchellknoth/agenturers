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
        if (uv.getY(i) !== 0 || u < 460 || u >= 468 || u % 1 !== 0.5) continue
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

test('Marshal’s crown covers the seam above either ear independently of the swinging hair', () => {
  const actor = createActor('warden', 'Marshal')
  try {
    const crown = actor.root.getObjectByName('hairCrown').clone(false)
    const ray = new Raycaster()
    for (const side of [-1, 1]) {
      ray.ray.direction.set(-side, 0, 0)
      for (const y of [0.01, 0.025, 0.04]) {
        for (const z of [-0.01, 0, 0.01]) {
          ray.ray.origin.set(side, y, z)
          const [hit] = ray.intersectObject(crown, false)
          assert.ok(hit && side * hit.point.x > 0.215, `exposed temple at ${side}, ${y}, ${z}`)
        }
      }
    }
  } finally {
    actor.dispose()
  }
})

test('cheek locks clear the near iris through both profile turns', () => {
  const ray = new Raycaster()
  for (const name of ['Ironwright', 'Marshal', 'Runekeeper']) {
    const actor = createActor(name === 'Runekeeper' ? 'seer' : 'warden', name)
    try {
      // The locks and eyes share the head transform. Probe from the iris
      // outwards so a lock behind the face cannot hide a real obstruction.
      const crown = actor.root.getObjectByName('hairCrown').clone(false)
      for (const side of [-1, 1]) {
        for (let degrees = 0; degrees <= 90; degrees += 5) {
          const yaw = side * degrees * Math.PI / 180
          ray.ray.direction.set(Math.sin(yaw), 0, Math.cos(yaw))
          for (const x of [0.066, 0.078, 0.09]) {
            for (const y of [0.05, 0.064]) {
              ray.ray.origin.set(side * x, y, 0.158)
              assert.equal(ray.intersectObject(crown, false).length, 0, name + ' at ' + side * degrees)
            }
          }
        }
      }
    } finally {
      actor.dispose()
    }
  }
})
