import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

test('selection and field share each pilot mesh but keep grip visibility and joint poses independent', () => {
  for (const { role, name } of pilots) {
    const preview = createActor(role, name)
    const field = createActor(role, name)
    try {
      const bone = (actor, id) => actor.root.getObjectByName(id)
      const fieldHead = bone(field, 'head')
      const initial = fieldHead.quaternion.clone()
      // Measure the sculpt in its neutral local frame. Hair and ornaments
      // extend beyond the crown and each pilot has a different chin.
      const face = bone(field, 'facePaint')
      face.geometry.computeBoundingBox()
      const bounds = face.geometry.boundingBox
      const scale = face.getWorldScale(new Vector3()).y
      const height = face.getWorldPosition(new Vector3()).y + bounds.max.y * scale
      const ratio = height / ((bounds.max.y - bounds.min.y) * scale)
      assert.ok(ratio >= 6.5 && ratio < 8, name)
      for (const side of [-1, 1]) {
        const grip = 'grip' + side
        bone(preview, grip).visible = false
        assert.ok(bone(field, grip).visible)
      }
      for (let turns = -4; turns <= 5; turns += 0.125) {
        preview.root.rotation.y = turns * Math.PI * 2
        preview.update(0)
        preview.poseForRoster()
        assert.ok(Math.abs(bone(preview, 'head').rotation.y) < 0.75, name)
        assert.ok(initial.equals(fieldHead.quaternion))
      }
      const gear = []
      for (const side of [-1, 1])
        bone(field, 'grip' + side).traverseVisible((n) => {
          if (n.isMesh) gear.push(n)
        })
      assert.ok(gear.length > 0, name)
      assert.equal(
        bone(field, 'head').children.find((c) => c.isMesh).geometry,
        bone(preview, 'head').children.find((c) => c.isMesh).geometry,
      )
    } finally {
      field.dispose()
      preview.dispose()
    }
  }
})

test('both boots remain planted while each pilot settles into the roster stance', () => {
  for (const { role, name } of pilots) {
    const actor = createActor(role, name)
    try {
      const ankles = [-1, 1].map(s => actor.root.getObjectByName('ankle' + s))
      const plant = () => ankles.map(a => a.getWorldPosition(new Vector3()))
      actor.poseForRoster()
      const start = plant()
      for (let i = 0; i < 28; i++) {
        actor.update(0.13)
        actor.poseForRoster()
        for (const [k, foot] of plant().entries()) {
          assert.ok(Math.abs(foot.y - 0.115) < 0.001, name + ' heel height')
          assert.ok(foot.distanceTo(start[k]) < 0.001, name + ' foot drift')
        }
      }
      const mantle = actor.root.getObjectByName('mantle')
      const rotation = mantle.rotation.y
      actor.poseForRoster()
      assert.equal(mantle.rotation.y, rotation, 'resampling a still pose is idempotent')
      actor.update(0)
      for (const ankle of ankles) assert.equal(ankle.rotation.z, 0)
    } finally {
      actor.dispose()
    }
  }
})

test('the walking pilot swings the forward foot opposite its own shoulder', () => {
  const actor = createActor('warden', 'Marshal')
  try {
    const position = (name) => actor.root.getObjectByName(name).getWorldPosition(new Vector3())
    let samples = 0
    for (let i = 0; i < 120; i++) {
      actor.update(1 / 60, true, 2 / 60)
      const reach = position('ankle-1').z - position('ankle1').z
      if (Math.abs(reach) < 0.37) continue
      const swing = position('hand-1').z - position('hand1').z
      assert.ok(reach * swing < 0)
      samples++
    }
    assert.ok(samples > 20)
  } finally {
    actor.dispose()
  }
})

test('Ironwright rests both hands below the waist while Marshal keeps a raised hand', () => {
  for (const name of ['Marshal', 'Ironwright']) {
    const actor = createActor('warden', name)
    try {
      const chest = actor.root.getObjectByName('chest')
      for (let i = 0; i < 16; i++) {
        actor.update(0.13)
        actor.poseForRoster()
        const waist = chest.getWorldPosition(new Vector3()).y
        const palms = [-1, 1].map(side =>
          actor.root.getObjectByName('hand' + side).localToWorld(new Vector3(0, -0.286, 0.008)).y,
        )
        if (name === 'Ironwright') assert.ok(palms.every(y => y < waist - 0.03))
        else assert.ok(palms[1] > waist + 0.08)
      }
    } finally {
      actor.dispose()
    }
  }
})
