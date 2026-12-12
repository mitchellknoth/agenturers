import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

test('sash tabs stay sewn at the waist and their hems move with the stride and turn', () => {
  for (const { name, role } of pilots) {
    // The wardens wear thigh-mounted facings; the scout and seer have their own wraps.
    if (['Marshal', 'Ironwright', 'Pathfinder', 'Runekeeper'].includes(name)) continue
    const actor = createActor(role, name)
    try {
      const skirt = actor.root.getObjectByName('panels')
      const { position, uv } = skirt.geometry.attributes
      const roots = [],
        tips = []
      for (let i = 0; i < position.count; i++) {
        if (Math.abs(uv.getY(i) - 0.55) < 0.00001) roots.push(i)
        if (Math.abs(uv.getY(i) - 0.89) < 0.00001) tips.push(i)
      }
      assert.ok(roots.length >= 7 && tips.length >= 7, name + ' missing tab')
      const rest = new Vector3(),
        posed = new Vector3()
      let travel = 0
      for (let f = 0; f < 60; f++) {
        if (f === 20) actor.root.rotation.y += 0.9
        actor.update(1 / 30, f < 42, f < 42 ? 0.14 : 0)
        // Both the pin and the tab now ride on the articulated waist.
        // Compare the extra cloth motion in that moving frame.
        for (const i of roots) {
          rest.fromBufferAttribute(position, i)
          skirt.applyBoneTransform(i, rest)
          skirt.getVertexPosition(i, posed)
          assert.ok(rest.distanceTo(posed) < 0.0001, name + ' slipping sash attachment')
        }
        for (const i of tips) {
          rest.fromBufferAttribute(position, i)
          skirt.applyBoneTransform(i, rest)
          skirt.getVertexPosition(i, posed)
          travel = Math.max(travel, rest.distanceTo(posed))
        }
      }
      assert.ok(travel > 0.001, name + ' rigid hem')
    } finally {
      actor.dispose()
    }
  }
})
