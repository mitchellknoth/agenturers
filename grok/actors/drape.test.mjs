import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { createActor } from '../actors.mjs'

function strip(actor, joint) {
  return actor.root
    .getObjectByName(joint)
    .children.find(
      (mesh) =>
        mesh.morphTargetInfluences &&
        mesh.geometry.morphAttributes.position[0].array.some((x) => x !== 0),
    )
}

test('a turn carries loose ends beyond the planted pose, then settles on either frame rate', () => {
  function trace(hz) {
    const a = createActor('ranger', 'Goldveil')
    const hair = strip(a, 'tresses'),
      coat = strip(a, 'chest')
    const ankle = a.root.getObjectByName('ankle1')
    a.update(1 / hz)
    a.root.rotation.y = 1.6
    const foot = ankle.getWorldPosition(new Vector3())
    const sample = []
    for (let i = 1; i <= 2 * hz; i++) {
      a.update(1 / hz)
      assert.ok(ankle.getWorldPosition(new Vector3()).distanceTo(foot) < 0.001)
      if (i === hz / 6 || i === hz / 3 || i === 2 * hz)
        sample.push([hair.morphTargetInfluences[0], coat.morphTargetInfluences[0]])
    }
    a.dispose()
    return sample
  }
  const fast = trace(120),
    slow = trace(30)
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++) assert.ok(Math.abs(fast[i][j] - slow[i][j]) < 0.002)
  assert.ok(fast[0][1] > fast[0][0] + 0.15)
  assert.ok(Math.abs(fast[2][1]) < 0.001 && Math.abs(fast[2][0]) < 0.001)
})
test('fixed vertices stay pinned and shared geometry poses independently', () => {
  const a = createActor('seer', 'Glasswing'),
    b = createActor('seer', 'Glasswing')
  try {
    const coat = strip(a, 'chest'),
      other = strip(b, 'chest')
    assert.equal(coat.geometry, other.geometry)
    assert.notEqual(coat.morphTargetInfluences, other.morphTargetInfluences)
    const p = coat.geometry.attributes.position
    let pins = 0,
      tips = 0
    for (let i = 0; i < p.count; i++) {
      const lateral = coat.geometry.morphAttributes.position[0].getX(i)
      if (p.getY(i) > 0.03) {
        assert.equal(lateral, 0)
        pins++
      }
      if (p.getY(i) < -0.65 && lateral > 0.15) tips++
    }
    assert.ok(pins > 0 && tips > 0)
    a.play('mark')
    for (let i = 0; i < 25; i++) a.update(1 / 48)
    assert.ok(Math.abs(coat.morphTargetInfluences[1]) > 0.03)
    assert.deepEqual(other.morphTargetInfluences, [0, 0])
    const held = coat.morphTargetInfluences.slice()
    a.update(0)
    a.update(0)
    assert.deepEqual(coat.morphTargetInfluences, held)
  } finally {
    a.dispose()
    b.dispose()
  }
})

test('crossing the yaw seam gives the same response as the equivalent small turn', () => {
  function impulse(from, to) {
    const actor = createActor('warden', 'Marshal')
    actor.root.rotation.y = from
    actor.update(1 / 60)
    actor.root.rotation.y = to
    actor.update(1 / 60)
    const response = strip(actor, 'chest').morphTargetInfluences[0]
    actor.dispose()
    return response
  }
  assert.ok(Math.abs(impulse(Math.PI - 0.07, -Math.PI + 0.07) - impulse(0, 0.14)) < 1e-6)
})
