import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { createActor } from '../actors.mjs'

const leads = [['warden', 'Marshal'], ['ranger', 'Pathfinder'], ['seer', 'Runekeeper']]

test('each guard breathes over staggered feet and keeps its support boot planted through a turn', (t) => {
  t.mock.method(Math, 'random', () => 0.93)
  for (const [role, name] of leads) {
    const actor = createActor(role, name)
    try {
      const joint = id => actor.root.getObjectByName(id)
      const feet = [joint('ankle-1'), joint('ankle1')]
      const point = new Vector3()
      actor.update(0, false, 0, true)
      const anchors = feet.map(foot => foot.getWorldPosition(new Vector3()))
      const lead = role === 'ranger' ? 1 : 0
      assert.ok(anchors[lead].z - anchors[1 - lead].z > 0.19, name)
      const height = joint('body').position.y
      let breath = 0
      for (const action of [null, 'strike', 'guard', 'mark', 'rest', 'hit']) {
        if (action) actor.play(action)
        for (let frame = 0; frame < 90; frame++) {
          actor.update(1 / 60, false, 0, true)
          if (!action) breath = Math.max(breath, Math.abs(height - joint('body').position.y))
          for (const [i, foot] of feet.entries()) {
            foot.getWorldPosition(point)
            if (role === 'warden' && action === 'strike' && i === 0) continue // advancing sweep
            assert.ok(point.distanceTo(anchors[i]) < 0.001, name + ' ' + action)
            assert.ok(Math.abs(point.y - 0.115) < 0.001, name + ' ankle height')
          }
        }
      }
      assert.ok(breath > 0.002, name + ' breathing pelvis')
    } finally {
      actor.dispose()
    }
  }
})

test('frozen encounters hold their pose and leaving restores the same field sample', () => {
  for (const [role, name] of leads) {
    const actor = createActor(role, name)
    try {
      const sample = () => ['arm-1', 'arm1', 'head', 'knee-1', 'knee1'].flatMap(id =>
        actor.root.getObjectByName(id).quaternion.toArray())
      const field = sample()
      const pitch = id => actor.root.getObjectByName(id).rotation.x
      const shieldOrBow = pitch('arm1'), support = pitch('hand1')
      actor.update(0, false, 0, true)
      const ready = sample()
      assert.notDeepEqual(ready, field)
      if (role === 'ranger') assert.ok(pitch('arm1') < shieldOrBow - 0.8, 'present bow')
      if (role === 'warden') assert.ok(pitch('arm1') < shieldOrBow - 0.55, 'advance shield')
      if (role === 'seer') assert.ok(pitch('hand1') < support - 0.59, 'lift casting palm')
      actor.update(0, false, 0, true)
      assert.deepEqual(sample(), ready)
      actor.update(0)
      assert.deepEqual(sample(), field)
    } finally {
      actor.dispose()
    }
  }
})


test('the impact resample retains both battle plants before the next render tick', () => {
  const actor = createActor('warden', 'Marshal')
  try {
    const foot = side => actor.root.getObjectByName('ankle' + side).getWorldPosition(new Vector3())
    actor.update(1 / 60, false, 0, true)
    const lead = foot(-1), support = foot(1)
    actor.play('hit')
    actor.update(0, false, undefined, true)
    assert.ok(foot(-1).distanceTo(lead) < 0.001)
    assert.ok(foot(1).distanceTo(support) < 0.001)
  } finally {
    actor.dispose()
  }
})
