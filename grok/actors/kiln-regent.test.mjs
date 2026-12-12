import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, Matrix4 } from 'three'
import { createActor } from '../actors.mjs'
import { crosses, surfaces } from './clearance-probe.mjs'

// The moving seal is baked into the forearm. Include its trim and its lit inlay.
test('Kiln Regent keeps the casting hand clear of the visor, furnace and legs', (t) => {
  t.mock.method(Math, 'random', () => 0.35)
  const actor = createActor('king', '', 'e-43')
  t.after(() => actor.dispose())
  function surface(name) {
    const bone = actor.root.getObjectByName(name)
    const triangles = surfaces(bone)
    assert.ok(triangles.length, name)
    const bounds = new Box3()
    for (const tri of triangles) bounds.union(tri.box)
    return { bone, triangles, bounds }
  }
  const hand = surface('hand-1')
  const targets = ['head', 'chest', 'hip-1', 'knee-1', 'mantle', 'guardianMotif'].map(surface)
  const relative = new Matrix4()
  function check(label) {
    actor.root.updateMatrixWorld(true)
    for (const target of targets) {
      relative.copy(target.bone.matrixWorld).invert().multiply(hand.bone.matrixWorld)
      const moved = hand.bounds.clone().applyMatrix4(relative)
      if (!moved.intersectsBox(target.bounds)) continue
      const nearby = target.triangles.filter((tri) => tri.box.intersectsBox(moved))
      assert.ok(
        !crosses(hand.triangles, nearby, relative),
        label + ' intersects ' + target.bone.name,
      )
    }
  }
  actor.update(0)
  check('idle')
  actor.play('strike')
  // At 65/120 s the cuff narrowly passes the outer petal as the arm returns.
  for (let i = 1; i <= 90; i++) {
    actor.update(1 / 120, false, 0, true)
    check('counter ' + i)
  }
  for (const style of ['sweep', 'brand', 'spell', 'flight']) {
    actor.play('hit', style)
    for (let i = 1; i <= 20; i++) {
      actor.update(1 / 60, false, 0, true)
      check(style + ' recoil ' + i)
    }
  }
  for (let i = 1; i <= 64; i++) {
    actor.update(1 / 60, true, 3.5 / 60)
    check('stride ' + i)
  }
})
