import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { timing } from './combat.mjs'

const wardens = ['Marshal', 'Ironwright', 'Watchtower', 'Aegis', 'Oathkeeper']

test('Warden feet leave the ground, land together at contact and return to the same mark', (t) => {
  t.mock.method(Math, 'random', () => 0.35)
  const { windup, travel } = timing('sweep')
  const impact = Math.round((windup + travel) * 100)
  const start = new Vector3(7, 2, -9)
  const yaw = 1.13
  const forward = new Vector3(Math.sin(yaw), 0, Math.cos(yaw))
  for (const name of wardens) {
    const a = createActor('warden', name)
    t.after(() => a.dispose())
    a.root.position.copy(start)
    a.root.rotation.y = yaw
    const feet = ['ankle-1', 'ankle1'].map((key) => a.root.getObjectByName(key))
    const point = (bone) => bone.getWorldPosition(new Vector3())
    a.update(0, false, 0, true)
    const anchors = feet.map(point)
    for (const span of [0.23, 1.52, 2.65]) {
      a.play('strike')
      for (let i = 1; i <= 72; i++) {
        const offset = a.update(0.01, false, 0, true, span)
        assert.ok(offset >= 0 && offset <= span)
        assert.ok(a.root.position.equals(start) && a.root.rotation.y === yaw)
        for (const [j, foot] of feet.entries()) {
          const p = point(foot)
          const dt = p.y - anchors[j].y
          assert.ok(dt >= -0.001, name + ' foot went below stage at ' + i)
          if (i === 22 || i === 54) assert.ok(dt > 0.015, name + ' failed to lift at ' + i)
          if (i < 9 || i >= 66) assert.ok(p.distanceTo(anchors[j]) < 0.001, name + ' slid at ' + i)
          if (i >= impact - 5 && i <= impact + 3) {
            const planted = anchors[j].clone().addScaledVector(forward, span + (j ? 0 : 0.24))
            assert.ok(planted.distanceTo(p) < 0.001, name + ' unplanted at ' + i)
          }
        }
      }
    }
  }
})

test('interruptions and unrelated actions cannot carry the offset into another shot', (t) => {
  for (const [role, name] of [
    ['warden', 'Marshal'],
    ['ranger', 'Pathfinder'],
    ['seer', 'Runekeeper'],
    ['king', ''],
  ]) {
    const a = createActor(role, name)
    t.after(() => a.dispose())
    const model = a.root.children[0]
    a.play('strike')
    a.update(0.22, false, 0, true, 2)
    if (role === 'warden') assert.ok(model.position.z > 1 && model.position.y > 0)
    else assert.equal(model.position.lengthSq(), 0)
    a.update(0, false, 0, true)
    assert.equal(model.position.lengthSq(), 0)
    a.update(0, false, 0, false, 2)
    assert.equal(model.position.lengthSq(), 0)
    for (const action of ['guard', 'mark', 'rest', 'die']) {
      a.play(action)
      a.update(0.22, false, 0, true, 2)
      assert.equal(model.position.lengthSq(), 0)
    }
  }
})
