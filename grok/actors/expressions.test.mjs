import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Triangle, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'
import { dialogueShot } from '../dialogue-stage.mjs'
import { atBridge } from '../dialogue.mjs'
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
      for (const [k, shape] of ['focus', 'flinch', 'relief', 'speak'].entries()) {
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
        assert.deepEqual(weights(b), [0, 0, 0, 0])
        assert.equal(lid(b), 1)
        a.update(0)
        assert.equal(lid(a), 1)
        a.update(recover + 0.36)
        assert.deepEqual(weights(a), [0, 0, 0, 0])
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
    assert.deepEqual(weights(actor), [0, 0, 0, 0])
    actor.play('rest')
    actor.update(0.48)
    assert.ok(lid(actor) < 0.15)
    assert.deepEqual(weights(actor), [0, 0, 1, 0])
    actor.update(1)
    actor.poseForRoster(0, 4)
    assert.ok(weights(actor)[2] > 0)
    const expression = weights(actor).slice()
    actor.root.rotation.y = 0.8
    actor.poseForRoster()
    assert.deepEqual(weights(actor), expression)
    actor.update(0)
    assert.deepEqual(weights(actor), [0, 0, 0, 0])
  } finally {
    actor.dispose()
  }
})

test('one speaker can articulate while another copy listens, then return both to the roster', () => {
  const a = createActor('seer', 'Runekeeper'),
    b = createActor('seer', 'Runekeeper')
  try {
    const line = {
      open: 0.88,
      round: 0.51,
      teeth: 0.4,
      tongue: 0.9,
      smile: 0.72,
      brow: 0.6,
      wide: 0.4,
      gaze: 0.023,
      nod: 0.07,
      tilt: 0.104,
      turn: 0.04,
      blink: 0,
    }
    for (const actor of [a, b]) actor.update(0)
    a.poseForRoster(undefined, 2, { ...line, glint: 0.8, fluster: 0.77 })
    b.poseForRoster(undefined, 2, { ...line, open: 0 })
    assert.equal(face(a).material, face(b).material)
    assert.ok(weights(a)[3] > 0.8)
    assert.equal(weights(b)[3], 0)
    for (const actor of [b, a, b, a]) {
      face(actor).onBeforeRender()
      const { vowel, feeling, riverLight, fluster } = face(actor).material.uniforms
      assert.equal(fluster.value, actor === a ? 0.77 : 0)
      assert.equal(riverLight.value, actor === a ? 0.8 : 0)
      assert.deepEqual(vowel.value.toArray(), [actor === a ? 0.88 : 0, 0.51, 0.4, 0.9])
      assert.deepEqual(feeling.value.toArray(), [0.72, 0.6, 0.4, 0.023])
    }
    a.update(0)
    a.poseForRoster()
    face(a).onBeforeRender()
    assert.equal(weights(a)[3], 0)
    assert.ok(face(a).material.uniforms.vowel.value.w < 0)
    assert.equal(face(a).material.uniforms.riverLight.value, 0)
    assert.equal(face(a).material.uniforms.fluster.value, 0)
    assert.deepEqual(face(a).material.uniforms.feeling.value.toArray(), [0, 0, 0, 0])
  } finally {
    a.dispose()
    b.dispose()
  }
})

test('the jaw can move without resetting the brow, even at full expression', () => {
  const rest = new Triangle(),
    spoken = new Triangle(),
    normal = new Vector3(),
    posed = new Vector3()
  for (const { name, role } of pilots) {
    const a = createActor(role, name)
    try {
      const f = face(a),
        g = f.geometry
      const pose = {
        open: 0,
        round: 0,
        teeth: 0,
        tongue: 0,
        smile: 0.83,
        brow: -0.47,
        wide: 0.36,
        gaze: 0.004,
        turn: 0.07,
        nod: 0.021,
        tilt: -0.077,
        blink: 0,
      }
      a.update(0)
      a.poseForRoster(undefined, 1, pose)
      const expression = weights(a).slice(0, 3)
      a.update(0)
      a.poseForRoster(undefined, 1, { ...pose, open: 1 })
      assert.deepEqual(weights(a).slice(0, 3), expression, name)
      // All dialogue blends are combinations of these extremes.
      for (let k = 0; k < 3; k++) {
        weights(a).fill(0)
        weights(a)[k] = weights(a)[3] = 1
        for (let i = 0; i < g.index.count; i += 3) {
          const [x, y, z] = g.index.array.subarray(i, i + 3)
          rest.setFromAttributeAndIndices(g.attributes.position, x, y, z)
          f.getVertexPosition(x, spoken.a)
          f.getVertexPosition(y, spoken.b)
          f.getVertexPosition(z, spoken.c)
          for (const point of [spoken.a, spoken.b, spoken.c]) {
            assert.ok(g.boundingBox.containsPoint(point), name + ' jaw outside box')
            assert.ok(g.boundingSphere.containsPoint(point), name + ' jaw outside sphere')
          }
          assert.ok(spoken.getArea() > 0.2 * rest.getArea(), name + ' pinched mouth')
          assert.ok(
            rest.getNormal(normal).dot(spoken.getNormal(posed)) > 0.2,
            name + ' folded chin',
          )
        }
      }
    } finally {
      a.dispose()
    }
  }
})

test('the field blink clock cannot close an eye during a directed glance', (t) => {
  t.mock.method(Math, 'random', () => 0.01)
  const actor = createActor('warden', 'Marshal')
  t.after(() => actor.dispose())
  actor.update(0.04)
  assert.ok(lid(actor) < 0.1)
  const scene = dialogueShot(atBridge(['Marshal'])[0], undefined, 1)
  const cue = scene.frame(0, false, 1280, 720).mark('Marshal').acting
  actor.poseForRoster(undefined, 1, cue)
  assert.ok(lid(actor) > 0.99)
  face(actor).onBeforeRender()
  assert.equal(face(actor).material.uniforms.openLid.value, lid(actor))
  actor.update(0.001)
  assert.ok(lid(actor) < 0.1)
})

test('speech pulls the painted leading corner while the nose and eyes stay still', () => {
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    try {
      const mesh = face(actor)
      const lead = mesh.material.uniforms.leadLip.value
      const rest = mesh.geometry.attributes.position
      const spoken = mesh.geometry.morphAttributes.position[mesh.morphTargetDictionary.speak]
      let chinDrop = 0,
        cornerPull = 0
      for (let i = 0; i < rest.count; i++) {
        const x = rest.getX(i),
          y = rest.getY(i),
          z = rest.getZ(i)
        if (y >= -0.034) {
          assert.equal(spoken.getX(i), x, name)
          assert.equal(spoken.getY(i), y, name)
          assert.equal(spoken.getZ(i), z, name)
        }
        if (y < -0.12 && z > 0.12) chinDrop = Math.max(chinDrop, y - spoken.getY(i))
        if (x * lead > 0.015 && x * lead < 0.05 && Math.abs(y + 0.068) < 0.015 && z > 0.13)
          cornerPull = Math.max(cornerPull, lead * (spoken.getX(i) - x))
      }
      assert.ok(chinDrop > 0.026 && chinDrop < 0.035, name)
      assert.ok(cornerPull > 0.003 && cornerPull < 0.006, name)
    } finally {
      actor.dispose()
    }
  }
})
