import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { crosses, deformed } from './clearance-probe.mjs'

test('Runekeeper’s hair clears the eye, nose and mouth on both profiles', () => {
  const actor = createActor('seer', 'Runekeeper')
  try {
    actor.poseForRoster()
    const head = actor.root.getObjectByName('head')
    head.updateWorldMatrix(true, true)
    const face = head.getObjectByName('facePaint')
    const hair = ['looseHair', 'hairCrown'].map((name) => head.getObjectByName(name))
    const landmarks = [
      [0.078, 0.064], [0.056, 0.064],
      [0, 0], [0.022, -0.055], [0, -0.055], [0.036, -0.061],
    ]
    const ray = new Raycaster()
    for (const side of [-1, 1]) {
      for (const [x, y] of landmarks) {
        const origin = head.localToWorld(new Vector3(side * x, y, 1))
        ray.set(origin, new Vector3(0, 0, -1).transformDirection(head.matrixWorld))
        const [skin] = ray.intersectObject(face, false)
        assert.ok(skin)
        for (let degrees = 75; degrees <= 90; degrees++) {
          const yaw = side * degrees * Math.PI / 180
          const view = new Vector3(Math.sin(yaw), 0, Math.cos(yaw))
          ray.set(skin.point, view.transformDirection(head.matrixWorld))
          assert.equal(ray.intersectObjects(hair, false).length, 0, [side, x, y, degrees].join(', '))
        }
      }
    }
  } finally {
    actor.dispose()
  }
})

test('Runekeeper’s front locks clear the raised upper-sleeve trim during Guard', (t) => {
  t.mock.method(Math, 'random', () => 0.11)
  const actor = createActor('seer', 'Runekeeper')
  try {
    const hair = actor.root.getObjectByName('looseHair')
    const arm = actor.root.getObjectByName('arm1')
    const trim = arm.children.filter((m) => m.isMesh && m.material.metalness > 0).flatMap(deformed)
    assert.ok(trim.length)
    for (let i = 0; i < 60; i++) actor.update(1 / 60, true, 16 / 60)
    actor.play('guard')
    const toArm = new Matrix4()
    for (let frame = 0; frame < 47; frame++) {
      actor.update(1 / 60, false, 0, true)
      actor.root.updateMatrixWorld(true)
      toArm.copy(arm.matrixWorld).invert().multiply(hair.matrixWorld)
      const locks = deformed(hair).filter((f) => f.box.max.z > 0.035)
      assert.ok(locks.length)
      assert.ok(!crosses(locks, trim, toArm), 'sleeve trim contact at Guard frame ' + frame)
    }
  } finally {
    actor.dispose()
  }
})

// Use the UV flow from scalp to tip to identify each ribbon. Track the
// middle of a row independently of tessellation and of the ribbon width.
test('the front sections turn smoothly below Runekeeper’s jaw', () => {
  const actor = createActor('seer', 'Runekeeper')
  try {
    const { position, uv } = actor.root.getObjectByName('looseHair').geometry.attributes
    let count = 0
    for (let i = 0; i < position.count;) {
      const rows = []
      do {
        const center = new Vector3()
        const start = i
        do {
          center.add(new Vector3().fromBufferAttribute(position, i++))
        } while (i < position.count && uv.getY(i) === uv.getY(start))
        rows.push(center.divideScalar(i - start))
      } while (i < position.count && uv.getY(i) !== 0)
      if (rows.at(-1).z < 0.34) continue
      count++
      const jaw = rows.slice(1, -1).flatMap((b, n) => {
        if (b.y > 0 || b.y < -0.33) return []
        const incoming = b.clone().sub(rows[n])
        const outgoing = rows[n + 2].clone().sub(b)
        return [incoming.angleTo(outgoing) * 180 / Math.PI]
      })
      assert.ok(jaw.length > 2 && Math.max(...jaw) < 24, 'abrupt turn at lock ' + count)
    }
    assert.equal(count, 10)
  } finally {
    actor.dispose()
  }
})

for (const [action, frame, joint, phase = 0.01] of [
  ['guard', 29, 'arm1'],
  ['guard', 53, 'bracer'],
  ['mark', 13, 'arm-1', 0.25],
  ['mark', 36, 'arm1'],
  ['strike', 31, 'arm1'],
]) {
  test(`Runekeeper’s hair clears ${joint} on ${action} frame ${frame}`, (t) => {
    t.mock.method(Math, 'random', () => phase)
    const actor = createActor('seer', 'Runekeeper')
    try {
      const bone = name => actor.root.getObjectByName(name)
      const hair = bone('looseHair')
      const part = joint === 'bracer' ? bone('hand1').getObjectByName('bracer') : bone(joint)
      for (let i = 0; i < 60; i++) actor.update(1 / 60, true, 16 / 60)
      actor.play(action)
      for (let i = 0; i <= frame; i++) {
        if (action === 'guard' && i === 47) {
          actor.play('hit')
          actor.update(0, false, 0, true)
        }
        actor.update(1 / 60, false, 0, true)
      }
      actor.root.updateMatrixWorld(true)
      const locks = deformed(hair).filter(f => f.box.max.z > 0.035)
      const solid = part.isMesh ? deformed(part) : part.children.filter(m => m.isMesh).flatMap(deformed)
      assert.ok(solid.length && locks.length)
      const transform = new Matrix4().copy(part.matrixWorld).invert().multiply(hair.matrixWorld)
      assert.equal(crosses(locks, solid, transform), false)
    } finally {
      actor.dispose()
    }
  })
}
