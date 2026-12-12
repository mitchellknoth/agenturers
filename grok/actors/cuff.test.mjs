import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { crosses, deformed } from './clearance-probe.mjs'

// The last part of the bell used to hide every fingertip from behind.
// Cast from the actual stowed hand through just its own cuff and binding.
// A passing sleeve may still be hidden by the cloak during an orbit.
for (const name of ['Glasswing', 'Astrolabe']) {
  test(name + ' exposes the fingertips below the split sleeve at rest and on the road', (t) => {
    t.mock.method(Math, 'random', () => 0.25)
    const actor = createActor('seer', name)
    try {
      for (const side of [-1, 1]) actor.root.getObjectByName('grip' + side).visible = false
      const hand = actor.root.getObjectByName('hand-1')
      const wrist = hand.getObjectByName('wrist-1')
      const glove = wrist.children.find((child) => child.isMesh)
      const cuff = hand.children.filter((child) => child.isMesh)
      const fingerTips = []
      const points = glove.geometry.attributes.position
      for (let i = 0; i < points.count; i++) if (points.getY(i) < -0.321) fingerTips.push(i)
      assert.ok(fingerTips.length > 100 && cuff.length >= 2)
      const sight = new Vector3(0, 0.14, -1).normalize()
      const ray = new Raycaster(),
        p = new Vector3()
      for (let frame = 0; frame <= 72; frame++) {
        actor.update(1 / 60, frame > 0, frame > 0 ? 3.3 / 60 : 0)
        if (frame % 12) continue
        actor.root.updateMatrixWorld(true)
        let visible = 0
        for (const index of fingerTips) {
          glove.getVertexPosition(index, p).applyMatrix4(wrist.matrixWorld)
          ray.set(p, sight)
          if (!ray.intersectObjects(cuff, false).length) visible++
        }
        assert.ok(
          visible > fingerTips.length * 0.9,
          name + ' fingertips at frame ' + frame + ': ' + visible + '/' + fingerTips.length,
        )
      }
    } finally {
      actor.dispose()
    }
  })
}

test('the hem clears the back of Glasswing’s raised palm in the lineup', () => {
  const actor = createActor('seer', 'Glasswing')
  try {
    const hand = actor.root.getObjectByName('hand-1')
    const cuff = hand.children.filter((m) => m.isMesh).flatMap(deformed)
    const wrist = hand.getObjectByName('wrist-1')
    const palm = deformed(wrist.children.find((m) => m.isMesh)).filter(
      ({ box }) => box.min.y < -0.248,
    )
    assert.ok(palm.length > 100 && cuff.length > 100)
    for (let slot = 0; slot < 4; slot++) {
      actor.poseForRoster(slot, 4)
      actor.root.updateMatrixWorld(true)
      const relative = hand.matrixWorld.clone().invert().multiply(wrist.matrixWorld)
      assert.ok(!crosses(palm, cuff, relative), 'hand through cuff in seat ' + slot)
    }
  } finally {
    actor.dispose()
  }
})
