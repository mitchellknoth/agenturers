import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Triangle, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'
import { technique, timing } from './combat.mjs'

const face = (actor) => actor.root.getObjectByName('facePaint')
const lid = (actor) => actor.root.getObjectByName('lashes').scale.y
const weights = (actor) => face(actor).morphTargetInfluences

test('the thirteen faces retain oriented, lit surfaces through every expression', () => {
  const base = new Triangle(),
    posed = new Triangle()
  const from = new Vector3(),
    to = new Vector3()
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    try {
      const mesh = face(actor)
      const { attributes, morphAttributes, index } = mesh.geometry
      for (const [k, shape] of ['focus', 'flinch', 'relief'].entries()) {
        const reason = name + ' ' + shape
        assert.equal(mesh.morphTargetDictionary[shape], k, reason)
        const normal = morphAttributes.normal[k]
        assert.equal(normal.count, attributes.position.count, reason)
        assert.ok(normal.array.every(Number.isFinite), reason)
        weights(actor).fill(0)
        weights(actor)[k] = 1
        let changed = 0
        for (let i = 0; i < index.count; i += 3) {
          const a = index.getX(i),
            b = index.getX(i + 1),
            c = index.getX(i + 2)
          base.setFromAttributeAndIndices(attributes.position, a, b, c)
          mesh.getVertexPosition(a, posed.a)
          mesh.getVertexPosition(b, posed.b)
          mesh.getVertexPosition(c, posed.c)
          if (posed.a.distanceToSquared(base.a) > 0.003 ** 2) changed++
          // Catch both inverted patches and nearly crushed lips before
          // they become intermittent black lines on a turning head.
          assert.ok(posed.getArea() > 0.2 * base.getArea(), reason)
          assert.ok(posed.getNormal(to).dot(base.getNormal(from)) > 0.7, reason)
        }
        assert.ok(changed > 25, reason)
      }
    } finally {
      actor.dispose()
    }
  }
})

test('the striking pilot focuses before release and a counter only startles the struck copy', () => {
  for (const [role, name] of [
    ['warden', 'Marshal'],
    ['ranger', 'Pathfinder'],
    ['seer', 'Glasswing'],
  ]) {
    const a = createActor(role, name)
    const b = createActor(role, name)
    try {
      assert.equal(face(a).geometry, face(b).geometry)
      assert.notEqual(weights(a), weights(b))
      for (const action of ['strike', 'mark']) {
        const { windup, travel, recover } = timing(technique(role, action))
        a.play(action)
        a.update(windup * 0.9)
        assert.ok(weights(a)[0] > 0.95)
        a.update(windup * 0.1 + travel)
        assert.ok(weights(a)[0] > 0.95)
        a.play('hit')
        a.update(0.055)
        assert.equal(weights(a)[1], 1)
        a.update(0.055)
        assert.ok(lid(a) < 0.15)
        assert.deepEqual(weights(b), [0, 0, 0])
        assert.equal(lid(b), 1)
        a.update(0)
        assert.equal(lid(a), 1)
        a.update(recover + 0.36)
        assert.deepEqual(weights(a), [0, 0, 0])
      }
    } finally {
      a.dispose()
      b.dispose()
    }
  }
})

test('Guard yields to a hit, Rest closes the eyes and a level-up survives recovery', () => {
  const actor = createActor('ranger', 'Goldveil')
  try {
    actor.play('guard')
    actor.update(0.4)
    assert.equal(weights(actor)[0], 1)
    actor.play('level')
    actor.play('hit')
    for (let i = 0; i < 90; i++) {
      actor.update(1 / 60)
      const w = weights(actor)
      assert.ok(w.every((n) => n >= 0 && n <= 1))
      assert.ok(w.reduce((sum, n) => sum + n, 0) <= 1.000001)
      if (i === 43) assert.ok(w[2] > 0.72)
    }
    assert.deepEqual(weights(actor), [0, 0, 0])
    actor.play('rest')
    actor.update(0.48)
    assert.ok(lid(actor) < 0.15)
    assert.deepEqual(weights(actor), [0, 0, 1])
    actor.update(1)
    actor.poseForRoster(0, 4)
    assert.ok(weights(actor)[2] > 0)
    const expression = weights(actor).slice()
    actor.root.rotation.y = 0.8
    actor.poseForRoster()
    assert.deepEqual(weights(actor), expression)
    actor.update(0)
    assert.deepEqual(weights(actor), [0, 0, 0])
  } finally {
    actor.dispose()
  }
})
