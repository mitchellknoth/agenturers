import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

test('riding, field and dress boots keep distinct rises on the articulated shins', () => {
  function rises(name) {
    const pilot = pilots.find(p => p.name === name)
    const actor = createActor(pilot.role, name)
    try {
      return [-1, 1].map(side => {
        const shin = actor.root.getObjectByName('knee' + side)
        const shaft = shin.getObjectByName('greave').geometry
        shaft.computeBoundingBox()
        return shaft.boundingBox.max.y
      })
    } finally {
      actor.dispose()
    }
  }

  const riding = rises('Marshal')
  const work = rises('Ironwright')
  for (let i = 0; i < 2; i++) assert.ok(riding[i] - work[i] > 0.16)
  for (const [name, step] of [['Pathfinder', 0.035], ['Glasswing', 0.10], ['Runekeeper', 0.03]]) {
    const [left, right] = rises(name)
    assert.ok(right - left > step, name + ' staggered collar')
  }
})
