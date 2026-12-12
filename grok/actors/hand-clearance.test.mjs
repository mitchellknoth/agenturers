import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

// Check hand and cuff vertices against the moving thigh. A bounding box
// alone would flag the gaps on either side of a rounded trouser leg.
function clearance(actor, side) {
  const hand = actor.root.getObjectByName('hand' + side)
  const hip = actor.root.getObjectByName('hip' + side)
  const thigh = hip.children
    .filter((n) => n.isMesh)
    .sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0]
  thigh.geometry.computeBoundingBox()
  const box = thigh.geometry.boundingBox
  const wrist = hand.getObjectByName('wrist' + side)
  const samples = [hand, wrist].map((joint) => {
    const points = []
    const sampled = new Set()
    for (const mesh of joint.children.filter((n) => n.isMesh)) {
      const attr = mesh.geometry.attributes.position
      for (let i = 0; i < attr.count; i++) {
        const point = mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrix)
        if (point.y > -0.25) continue
        const key = point.toArray().join()
        if (sampled.has(key)) continue
        sampled.add(key)
        points.push(point)
      }
    }
    return { joint, points }
  })
  assert.ok(samples[1].points.length > 100, 'included the glove beyond the bracer')
  const ray = new Raycaster(),
    local = new Vector3(),
    relative = new Matrix4()
  const across = new Vector3(-side, 0, 0)
  function inside(point) {
    if (!box.containsPoint(point)) return false
    ray.ray.origin
      .copy(point)
      .setX(side * 0.25)
      .applyMatrix4(thigh.matrixWorld)
    ray.ray.direction.copy(across).transformDirection(thigh.matrixWorld)
    const hits = ray.intersectObject(thigh, false)
    if (hits.length < 2) return false
    const x = 0.25 - side * point.x
    return x > hits[0].distance + 0.001 && x < hits.at(-1).distance - 0.001
  }
  // A missing or one-sided trouser shell must fail, even if it never
  // reports a collision at the actual location of the fingers.
  assert.ok(inside(new Vector3(0, -0.11, 0)), 'mid-thigh intercept')
  return () => {
    for (const { joint, points } of samples) {
      if (!points.length) continue
      relative.copy(thigh.matrixWorld).invert().multiply(joint.matrixWorld)
      for (const point of points) {
        if (inside(local.copy(point).applyMatrix4(relative))) return point
      }
    }
  }
}

test('fingers and cuffs clear the thighs in the roster, at rest and through the stride', (t) => {
  t.mock.method(Math, 'random', () => 0.25)
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    try {
      for (const [phase, speed] of [
        ['roster', 0],
        ['road', 0],
        ['party', 16],
        ['walk', 3.3],
        ['sprint', 16],
      ]) {
        for (const side of [-1, 1])
          actor.root.getObjectByName('grip' + side).visible = !['party', 'roster'].includes(phase)
        actor.update(3)
        if (phase === 'roster') actor.poseForRoster()
        actor.root.updateMatrixWorld(true)
        // Cache the actual pose after switching the glove morph for this phase.
        const probes = [-1, 1].map((side) => clearance(actor, side))
        for (let frame = 0; frame < 120; frame++) {
          actor.update(1 / 60, speed > 0, speed / 60)
          if (phase === 'roster') actor.poseForRoster()
          actor.root.updateMatrixWorld(true)
          for (const [side, probe] of probes.entries()) {
            const hit = probe()
            assert.ok(
              !hit,
              `${name} ${phase} frame ${frame + 1} hand ${side ? 1 : -1} at ${hit?.toArray()}`,
            )
          }
        }
      }
    } finally {
      actor.dispose()
    }
  }
})

test('sprint folds both forearms, with a softer transition back to the resting pose', () => {
  for (const [role, name] of [
    ['warden', 'Ironwright'],
    ['ranger', 'Pathfinder'],
    ['seer', 'Augur'],
  ]) {
    const actor = createActor(role, name)
    const elbows = ['hand-1', 'hand1'].map((id) => actor.root.getObjectByName(id))
    const bend = () => Math.min(...elbows.map((bone) => -bone.rotation.x))
    try {
      const idle = bend()
      for (let frame = 0; frame < 90; frame++) {
        actor.update(1 / 60, true, 12 / 60)
        if (frame >= 30) assert.ok(bend() > 0.85, name + ' at speed')
      }
      actor.update(1 / 60)
      assert.ok(bend() > idle + 0.28, name + ' at first rest frame')
      for (let frame = 0; frame < 90; frame++) actor.update(1 / 60)
      assert.ok(Math.abs(bend() - idle) < 0.005, name + ' after settling')
    } finally {
      actor.dispose()
    }
  }
})
