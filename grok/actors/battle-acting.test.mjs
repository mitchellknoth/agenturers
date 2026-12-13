import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'
import { technique, timing } from './combat.mjs'

const bone = (a, name) => a.root.getObjectByName(name)
const sample = (a, seconds) => a.update(seconds, false, 0, true)

function face(a) {
  const mesh = bone(a, 'facePaint')
  mesh.onBeforeRender()
  const { vowel, feeling, lowerGaze } = mesh.material.uniforms
  assert.equal(vowel.value.x, mesh.morphTargetInfluences[3])
  return { jaw: vowel.value.x, gaze: feeling.value.w, brow: feeling.value.y, lower: lowerGaze.value }
}

test('each class takes a breath on the draw and releases it with the attack', (t) => {
  for (const { name, role } of pilots) {
    const a = createActor(role, name)
    t.after(() => a.dispose())
    for (const action of ['strike', 'mark']) {
      const { windup, travel, recover } = timing(technique(role, action))
      a.play(action)
      sample(a, windup * 0.84)
      const draw = face(a)
      assert.ok(draw.gaze > 0 && draw.brow < 0 && draw.jaw > 0)
      sample(a, 0.16 * windup + 0.11)
      const release = face(a)
      assert.ok(release.jaw > draw.jaw && release.gaze < 0)
      if (action === 'strike') {
        if (role === 'warden') assert.ok(release.jaw > 0.8)
        if (role === 'ranger') assert.ok(release.jaw < 0.3)
        if (role === 'seer') assert.ok(release.jaw > 0.5 && release.jaw < 0.7)
      }
      sample(a, travel + recover)
      assert.equal(face(a).jaw, 0)
    }
  }
})

test('a guard absorbs the hit while an exposed pilot twists and catches weight on planted feet', (t) => {
  t.mock.method(Math, 'random', () => 0.37)
  for (const { name, role } of pilots) {
    const open = createActor(role, name)
    const blocked = createActor(role, name)
    t.after(() => { open.dispose(); blocked.dispose() })
    blocked.play('guard')
    const feet = (a) => [-1, 1].map(side => bone(a, 'ankle' + side).getWorldPosition(new Vector3()))
    for (const a of [open, blocked]) sample(a, 0.78)
    const anchors = feet(open)
    for (const a of [open, blocked]) {
      a.play('hit')
      sample(a, 0)
      sample(a, 0.065)
    }
    assert.ok(face(open).brow > 0 && face(open).jaw > 0.7)
    assert.ok(face(blocked).jaw < 0.3)
    assert.ok(Math.abs(bone(open, 'chest').rotation.y) > Math.abs(bone(blocked, 'chest').rotation.y))
    const height = bone(open, 'body').position.y
    for (let frame = 1; frame <= 24; frame++) {
      for (const a of [open, blocked]) {
        sample(a, 1 / 60)
        feet(a).forEach((p, i) => assert.ok(p.distanceTo(anchors[i]) < 0.001, name))
      }
      if (frame === 6) assert.ok(bone(open, 'body').position.y < height - 0.035)
    }
    assert.equal(face(open).jaw, 0)
    assert.ok(face(open).brow < 0)
    assert.equal(face(blocked).jaw, 0)
  }
})

test('battle controls do not leak into a shared Inspect face or the field', (t) => {
  const a = createActor('seer', 'Glasswing')
  const copy = createActor('seer', 'Glasswing')
  t.after(() => { a.dispose(); copy.dispose() })
  a.play('rest')
  sample(a, 0.47)
  const rest = face(a)
  assert.ok(rest.lower > 0.5 && rest.jaw > 0)
  for (const actor of [copy, a]) {
    actor.update(0)
    actor.poseForRoster()
    assert.deepEqual(face(actor), { jaw: 0, gaze: 0, brow: 0, lower: 0 })
    actor.update(2)
    assert.deepEqual(face(actor), { jaw: 0, gaze: 0, brow: 0, lower: 0 })
    sample(actor, 0)
    const frozen = face(actor)
    sample(actor, 0)
    assert.deepEqual(face(actor), frozen)
  }
})
