import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3 } from 'three'
import { createActor } from '../actors.mjs'
import { closePartyPortrait, partyPortrait } from '../lenses.mjs'
import { pilots } from '../pilots.mjs'
import { crosses, deformed } from './clearance-probe.mjs'

function seatArms({ actor, name, parts }, seat, offsets, turn) {
  const { x, z, yaw, lift = 0 } = offsets[seat]
  function pose() {
    actor.root.position.set(x, 0.1 + lift, z)
    actor.root.rotation.y = yaw + turn
    actor.update(0)
    actor.poseForRoster(seat, offsets.length)
    actor.root.updateMatrixWorld(true)
  }
  pose()
  const boxes = parts.map((part) => new Box3().setFromObject(part, true))
  return { name, seat, parts, boxes, pose }
}

// A pilot can occupy any seat. Reuse one rig per name and restore the
// two poses before reading the actual triangles of a potential crossing.
function assertClear(a, b, context) {
  if (a.name === b.name || a.seat >= b.seat) return
  for (const [i, p] of a.parts.entries()) {
    for (const [j, q] of b.parts.entries()) {
      if (!a.boxes[i].intersectsBox(b.boxes[j])) continue
      a.pose()
      b.pose()
      const transform = q.matrixWorld.clone().invert().multiply(p.matrixWorld)
      assert.ok(
        !crosses(deformed(p), deformed(q), transform),
        `${a.name} / ${b.name}, seats ${a.seat},${b.seat} ${context}`,
      )
    }
  }
}

test('Party and Party zoom keep sleeves, bracers and hands apart through a full turn', (t) => {
  t.mock.method(Math, 'random', () => 0.25)
  const rigs = pilots.map(({ name, role }) => {
    const actor = createActor(role, name)
    const parts = []
    for (const side of [-1, 1]) {
      actor.root.getObjectByName('grip' + side).visible = false
      actor.root.getObjectByName('arm' + side).traverseVisible((mesh) => {
        if (mesh.isMesh) parts.push(mesh)
      })
    }
    assert.ok(parts.length)
    return { name, actor, parts }
  })
  try {
    for (const [lens, w, h] of [
      [partyPortrait, 320, 568],
      [partyPortrait, 1280, 720],
      [closePartyPortrait, 320, 568],
      [closePartyPortrait, 568, 320],
    ]) {
      for (const count of [4, 3, 2]) {
        for (let degrees = 0; degrees < 360; degrees += 15) {
          const turn = (degrees * Math.PI) / 180
          const { offsets } = lens(count, w, h, turn)
          const poses = offsets.flatMap((_, i) => rigs.map((rig) => seatArms(rig, i, offsets, turn)))
          const context = `${lens.name} of ${count}, ${degrees}° at ${w}×${h}`
          for (const a of poses) for (const b of poses) assertClear(a, b, context)
        }
      }
    }
  } finally {
    for (const { actor } of rigs) actor.dispose()
  }
})
