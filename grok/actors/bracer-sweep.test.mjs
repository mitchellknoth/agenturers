import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'

// Test the moving ribbon edges against the actual cuff triangles. A long
// edge can enter and leave a bracer even when both endpoints are outside.
function cuffHits(actor) {
  const hair = actor.root.getObjectByName('looseHair')
  const { position } = hair.geometry.attributes
  const index = hair.geometry.index
  const edges = new Map()
  for (let f = 0; f < index.count; f += 3) {
    for (let j = 0; j < 3; j++) {
      const a = index.getX(f + j), b = index.getX(f + (j + 1) % 3)
      if (position.getZ(a) < 0.1 || position.getY(a) > 0) continue
      edges.set(Math.min(a, b) * position.count + Math.max(a, b), [a, b])
    }
  }
  const points = new Map([...new Set([...edges.values()].flat())].map(i => [i, new Vector3()]))
  const cuffs = [-1, 1].map(side => actor.root.getObjectByName('hand' + side).getObjectByName('bracer'))
  const ray = new Raycaster(), bounds = new Box3(), segment = new Box3()
  return () => {
    actor.root.updateMatrixWorld(true)
    for (const [i, p] of points) hair.localToWorld(hair.getVertexPosition(i, p))
    for (const cuff of cuffs) {
      if (!cuff.geometry.boundingBox) cuff.geometry.computeBoundingBox()
      bounds.copy(cuff.geometry.boundingBox).applyMatrix4(cuff.matrixWorld)
      for (const [a, b] of edges.values()) {
        const start = points.get(a), end = points.get(b)
        segment.makeEmpty().expandByPoint(start).expandByPoint(end)
        if (!bounds.intersectsBox(segment)) continue
        ray.ray.origin.copy(start)
        ray.ray.direction.subVectors(end, start)
        ray.far = ray.ray.direction.length()
        if (!ray.far) continue
        ray.ray.direction.divideScalar(ray.far)
        if (ray.intersectObject(cuff, false).length) return true
      }
    }
    return false
  }
}

test('Runekeeper’s forelocks clear both bracers through Mark and Guard', t => {
  for (const phase of [0.11, 0.47, 0.85]) {
    const random = t.mock.method(Math, 'random', () => phase)
    const actor = createActor('seer', 'Runekeeper')
    try {
      const intersects = cuffHits(actor)
      actor.poseForRoster()
      for (const speed of [3, 7.5, 16])
        for (let frame = 0; frame < 60; frame++) actor.update(1 / 60, true, speed / 60)
      for (const [action, frames] of [['mark', 48], ['strike', 48], ['guard', 68], ['rest', 68]]) {
        actor.play(action)
        for (let frame = 0; frame < frames; frame++) {
          actor.update(1 / 60, false, 0, true)
          if (action === 'mark' || action === 'guard')
            assert.equal(intersects(), false, phase + ' ' + action + ' frame ' + frame)
        }
      }
    } finally {
      actor.dispose()
      random.mock.restore()
    }
  }
})

test('Runekeeper’s forelocks clear the bracers as the arms recoil from a counter', t => {
  for (const phase of [0.11, 0.47, 0.85]) {
    const random = t.mock.method(Math, 'random', () => phase)
    for (const guarded of [false, true]) {
      const actor = createActor('seer', 'Runekeeper')
      try {
        const intersects = cuffHits(actor)
        if (guarded) actor.play('guard')
        for (let i = 0; i < 47; i++) actor.update(1 / 60, false, 0, true)
        actor.play('hit')
        actor.update(0, false, 0, true)
        for (let i = 0; i < 25; i++) {
          assert.ok(!intersects(), phase + ' guarded=' + guarded + ' frame ' + i)
          actor.update(1 / 60, false, 0, true)
        }
      } finally {
        actor.dispose()
      }
    }
    random.mock.restore()
  }
})
