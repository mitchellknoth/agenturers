import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Line3, Matrix4, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { timing } from './combat.mjs'
import { pilots } from '../pilots.mjs'

function closedGlove(wrist) {
  return wrist.children.find((mesh) => mesh.morphTargetDictionary?.closed !== undefined)
}

// Slice through each curled finger, excluding the outer faces of any
// ornaments behind it. At least three fingers should touch the prop.
function contact(wrist, side, name) {
  const local = wrist.clone()
  local.rotation.set(0, 0, 0)
  local.updateMatrixWorld(true)
  const prop = local.getObjectByName('grip' + side)
  const glove = closedGlove(local)
  let count = 0
  for (let finger = 0; finger < 4; finger++) {
    const ray = new Raycaster(new Vector3(0, -0.27 - 0.0187 * finger, 0.2), new Vector3(0, 0, -1))
    const [outer, inner] = ray.intersectObject(glove, false)
    const solid = ray
      .intersectObject(prop)
      .find((hit) => hit.point.z < 0.091 && hit.point.z > 0.015)
    assert.ok(outer && inner && solid, name + ' missing finger or prop ' + finger)
    assert.ok(outer.point.z > solid.point.z, name + ' prop through finger ' + finger)
    if (inner.point.z - solid.point.z < 0.004) count++
  }
  assert.ok(count >= 3, name + ' suspended prop')
}

test('equipped fingers follow 20 carried props independently of cloth, roster and floating charms', () => {
  let carried = 0
  for (const { name, role } of pilots) {
    const preview = createActor(role, name)
    const field = createActor(role, name)
    try {
      preview.poseForRoster()
      field.poseForRoster()
      const showGear = (visible) => {
        for (const side of [-1, 1]) field.root.getObjectByName('grip' + side).visible = visible
      }
      showGear(false)
      field.update(1 / 60, true, 0.25)
      for (const side of [-1, 1]) {
        const wrist = field.root.getObjectByName('wrist' + side)
        assert.equal(wrist.quaternion.w, 1, name)
        const glove = closedGlove(wrist)
        if (glove) assert.deepEqual(glove.morphTargetInfluences, [0], name)
      }
      showGear(true)
      field.update(0)
      for (const side of [-1, 1]) {
        const glove = closedGlove(field.root.getObjectByName('wrist' + side))
        if (glove) assert.deepEqual(glove.morphTargetInfluences, [1], name)
      }
      for (let i = 0; i < 50; i++) {
        field.root.rotation.y += 0.05
        field.update(1 / 60, true, 0.24)
      }
      for (const side of [-1, 1]) {
        const wrist = field.root.getObjectByName('wrist' + side)
        const mesh = closedGlove(wrist)
        if (role === 'seer' && (side === 1 || ['Glasswing', 'Runekeeper'].includes(name))) {
          assert.equal(mesh, undefined, name)
          continue
        }
        const other = closedGlove(preview.root.getObjectByName('wrist' + side))
        assert.ok(mesh && other, name)
        assert.equal(mesh.geometry, other.geometry)
        assert.deepEqual(mesh.morphTargetInfluences, [1], name)
        assert.deepEqual(other.morphTargetInfluences, [0], name)
        contact(wrist, side, name)
        carried++
      }
    } finally {
      preview.dispose()
      field.dispose()
    }
  }
  assert.equal(carried, 20)
})

// Conservative inner volumes catch a long prop swinging through its own
// sleeve or torso. Sample vertices, not the overlapping bounding boxes.
test('carried silhouettes clear the upper arm, core and head through travel and combat', (t) => {
  t.mock.method(Math, 'random', () => 0.25)
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    try {
      const bone = (id) => actor.root.getObjectByName(id)
      const position = (id) => bone(id).getWorldPosition(new Vector3())
      actor.root.updateMatrixWorld(true)
      const sides = [-1, 1].map((side) => {
        const grip = bone('grip' + side)
        const points = []
        grip.traverseVisible((mesh) => {
          if (!mesh.isMesh) return
          const relative = new Matrix4().copy(grip.matrixWorld).invert().multiply(mesh.matrixWorld)
          const p = mesh.geometry.attributes.position
          for (let i = 0; i < p.count; i++)
            points.push(new Vector3().fromBufferAttribute(p, i).applyMatrix4(relative))
        })
        return { side, grip, points }
      })
      const v = new Vector3(),
        near = new Vector3()
      for (const [speed, battle, move] of [
        [0, false],
        [3.3, false],
        [16, false],
        [0, true],
        ...['strike', 'mark', 'guard', 'rest', 'hit'].map((action) => [0, true, action]),
      ]) {
        actor.update(3)
        if (move) actor.play(move)
        const phase = move ?? (battle ? 'ready' : speed)
        let nearestArm = Infinity,
          nearestCore = Infinity,
          nearestHead = Infinity
        for (let i = 0; i < 75; i++) {
          actor.update(1 / 60, speed > 0, speed / 60, battle)
          actor.root.updateMatrixWorld(true)
          const head = position('head')
          const core = new Line3(position('chest'), head.clone().setY(head.y - 0.235))
          for (const { side, grip, points } of sides) {
            const arm = new Line3(position('arm' + side), position('hand' + side))
            for (const point of points) {
              v.copy(point).applyMatrix4(grip.matrixWorld)
              nearestArm = Math.min(
                nearestArm,
                arm.closestPointToPoint(v, true, near).distanceToSquared(v),
              )
              nearestCore = Math.min(
                nearestCore,
                core.closestPointToPoint(v, true, near).distanceToSquared(v),
              )
              nearestHead = Math.min(nearestHead, head.distanceToSquared(v))
            }
          }
        }
        assert.ok(nearestArm > 0.065 ** 2, name + ' upper arm at ' + phase)
        assert.ok(nearestCore > 0.125 ** 2, name + ' core at ' + phase)
        assert.ok(nearestHead > 0.16 ** 2, name + ' head at ' + phase)
      }
    } finally {
      actor.dispose()
    }
  }
})

test('Mark leaves the forward hand and continues out through contact at normal and slow frame rates', () => {
  const { windup, travel } = timing('brand')
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    try {
      for (const hz of [30, 60]) {
        actor.update(3)
        actor.play('mark')
        let forward = 0
        for (let frame = 1; frame <= Math.ceil((windup + travel) * hz); frame++) {
          actor.update(1 / hz, false, 0, true)
          if (frame / hz < windup) continue
          const hand = actor.root.getObjectByName('grip-1').getWorldPosition(new Vector3())
          const shoulder = actor.root.getObjectByName('arm-1').getWorldPosition(new Vector3())
          const z = hand.z - shoulder.z
          assert.ok(z > 0.16, name + ' Mark behind shoulder at ' + frame + '/' + hz)
          forward = Math.max(forward, z)
        }
        assert.ok(forward > 0.33, name + ' incomplete follow-through')
      }
    } finally {
      actor.dispose()
    }
  }
})
