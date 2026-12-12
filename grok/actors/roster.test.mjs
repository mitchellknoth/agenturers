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
      const scale = fieldHead.scale.y
      // The face extends 0.506 local units from chin to crown, excluding hair.
      const height = fieldHead.getWorldPosition(new Vector3()).y + 0.345 * scale
      const ratio = height / (0.506 * scale)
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
