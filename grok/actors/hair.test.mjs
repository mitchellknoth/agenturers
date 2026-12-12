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

test('the portrait fringe clears the irises and hair covers the center nape', () => {
  const ray = new Raycaster()
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    try {
      const rigid = actor.root.getObjectByName('hairCrown').clone(false)
      const soft = actor.root.getObjectByName('looseHair')?.clone(false)
      if (soft) {
        soft.position.copy(actor.root.getObjectByName('tresses').position)
        soft.updateMatrixWorld()
      }
      const hair = soft ? [rigid, soft] : [rigid]
      for (const x of [-0.087, -0.066, 0.066, 0.087]) {
        ray.set(new Vector3(x, 0.064, 0.6), new Vector3(0, 0, -1))
        const faceDepth = 0.158
        assert.ok(
          ray.intersectObjects(hair, false).every((hit) => hit.point.z < faceDepth),
          name + ' eye',
        )
      }
      for (const x of [-0.045, 0, 0.045]) {
        ray.set(new Vector3(x, -0.064, -0.6), new Vector3(0, 0, 1))
        assert.ok(
          ray.intersectObjects(hair, false).some((hit) => hit.point.z < -0.059),
          name + ' nape',
        )
      }
    } finally {
      actor.dispose()
    }
  }
})

test('Pathfinder’s ponytail bends above the ear and carries the ends past the tie', () => {
  const actor = createActor('ranger', 'Pathfinder')
  try {
    const mesh = actor.root.getObjectByName('looseHair')
    const p = mesh.geometry.getAttribute('position')
    const [side, trail] = mesh.geometry.morphAttributes.position
    let upperBend = false,
      tipFollow = false
    for (let i = 0; i < p.count; i++) {
      if (p.getX(i) < -0.27 && p.getY(i) > 0.13 && side.getX(i) > 0.026) upperBend = true
      if (p.getX(i) < -0.40 && p.getY(i) < -0.50 && trail.getZ(i) < -0.24) tipFollow = true
    }
    assert.ok(upperBend, 'the bend starts along the arc above the ear')
    assert.ok(tipFollow, 'the tail tip follows through in the travel direction')
  } finally {
    actor.dispose()
  }
})

test('Runekeeper’s rear locks remain visible over the docked train', () => {
  const actor = createActor('seer', 'Runekeeper')
  try {
    actor.poseForRoster()
    actor.root.updateMatrixWorld(true)
    const chest = actor.root.getObjectByName('chest')
    const hair = actor.root.getObjectByName('looseHair')
    const train = actor.root.getObjectByName('train')
    for (const y of [0.27, 0.32, 0.38, 0.44]) {
      const at = chest.localToWorld(new Vector3(0, y, 0))
      const ray = new Raycaster(new Vector3(at.x, at.y, -3), new Vector3(0, 0, 1))
      const lock = ray.intersectObject(hair)[0]
      const cloth = ray.intersectObject(train)[0]
      assert.ok(lock && cloth && lock.distance < cloth.distance, 'rear silhouette at ' + y)
    }
  } finally {
    actor.dispose()
  }
})
