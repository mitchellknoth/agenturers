import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

function localBone(actor, name) {
  const bone = actor.root.getObjectByName(name).clone()
  bone.position.set(0, 0, 0)
  bone.quaternion.identity()
  bone.updateMatrixWorld(true)
  return bone
}

test('heel and forefoot share the planted plane, with clearance through the waist of each boot', () => {
  const up = new Vector3(0, 1, 0)
  for (const { role, name } of pilots) {
    const actor = createActor(role, name)
    try {
      for (const side of [-1, 1]) {
        const boot = localBone(actor, 'ankle' + side)
        function bottom(z) {
          const ray = new Raycaster(new Vector3(0, -0.3, z), up)
          return ray.intersectObject(boot)[0]?.point.y
        }
        assert.ok(Math.abs(bottom(-0.03) + 0.115) < 0.0001, name + ' heel')
        assert.ok(Math.abs(bottom(0.12) + 0.115) < 0.0001, name + ' tread')
        assert.ok(bottom(0.038) > -0.095, name + ' arch')
      }
    } finally {
      actor.dispose()
    }
  }
})

test('four separate fingers extend below the glove with the equipment grip stowed', () => {
  for (const { role, name } of pilots) {
    const actor = createActor(role, name)
    try {
      actor.poseForRoster()
      for (const side of [-1, 1]) {
        // Slice across the glove in the palm's frame. The wrist can now
        // turn independently of the forearm, especially at the collar.
        const hand = localBone(actor, 'wrist' + side)
        // Equipment shares the grip joint and must not count as finger geometry.
        hand.getObjectByName('grip' + side).removeFromParent()
        hand.getObjectByName('nock')?.removeFromParent()
        let previous = false, fingers = 0
        const ray = new Raycaster(undefined, undefined, 0, 0.205)
        const direction = new Vector3(0, 0, -1)
        for (let i = -52; i <= 52; i++) {
          ray.set(new Vector3(i / 1000, -0.333, 0.2), direction)
          const hit = ray.intersectObject(hand).length > 0
          if (hit && !previous) fingers++
          previous = hit
        }
        assert.equal(fingers, 4, name)
      }
    } finally {
      actor.dispose()
    }
  }
})
