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
