import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

test('tailoring shares the portrait order and follows the field rig on all thirteen pilots', () => {
  for (const [i, { name, role }] of pilots.entries()) {
    const actor = createActor(role, name)
    const twin = createActor(role, name)
    try {
      for (const [name, parent] of [
        ['jacket', 'chest'],
        ['train', 'mantle'],
        ['panels', 'chest'],
        ['greave', 'knee-1'],
        ['greave', 'knee1'],
        ['bracer', 'hand-1'],
        ['bracer', 'hand1'],
      ]) {
        const mesh = actor.root.getObjectByName(parent).getObjectByName(name)
        const other = twin.root.getObjectByName(parent).getObjectByName(name)
        assert.ok(mesh?.isMesh, name)
        assert.equal(mesh.geometry, other.geometry)
        assert.equal(mesh.material, other.material)
        assert.equal(mesh.parent.name, parent)
        assert.deepEqual(mesh.material.uniforms.cell.value.toArray(), [i % 4, Math.floor(i / 4)])
        const { position, normal, uv } = mesh.geometry.attributes
        assert.equal(position.count, uv.count)
        for (const a of [position, normal, uv]) assert.ok(a.array.every(Number.isFinite))
        assert.ok(uv.array.every((v) => v >= 0 && v <= 1))
        if (name === 'train' || name === 'panels') {
          assert.notEqual(mesh.morphTargetInfluences, other.morphTargetInfluences)
          for (const bend of mesh.geometry.morphAttributes.position) {
            assert.equal(bend.count, position.count)
            let pins = 0
            for (let j = 0; j < position.count; j++) {
              if (uv.getY(j) !== 0) continue
              pins++
              assert.equal(bend.getX(j), 0)
              assert.equal(bend.getY(j), 0)
              assert.equal(bend.getZ(j), 0)
            }
            assert.ok(pins > 1)
            assert.ok(bend.array.some((v) => v !== 0))
          }
        }
      }
      actor.root.rotation.y = 1
      actor.play('strike')
      actor.update(0.08, true, 0.3)
      assert.notDeepEqual(
        actor.root.getObjectByName('train').morphTargetInfluences,
        twin.root.getObjectByName('train').morphTargetInfluences,
      )
    } finally {
      actor.dispose()
      twin.dispose()
    }
  }
})

test('the front hem lifts with each driving knee and settles independently of the other rig', () => {
  const a = createActor('ranger', 'Pathfinder')
  const other = createActor('ranger', 'Pathfinder')
  try {
    const pleats = a.root.getObjectByName('panels')
    const idle = other.root.getObjectByName('panels')
    const held = idle.morphTargetInfluences.slice()
    const [, , left, right] = pleats.geometry.morphAttributes.position
    const vertices = pleats.geometry.attributes.position
    const tips = [0, 0]
    for (let i = 0; i < vertices.count; i++) {
      if (vertices.getY(i) > -0.09 || vertices.getZ(i) < 0.12 || Math.abs(vertices.getX(i)) < 0.092)
        continue
      const negative = vertices.getX(i) < 0
      const near = negative ? left : right
      const far = negative ? right : left
      assert.ok(near.getZ(i) > 0 && near.getY(i) > 0)
      assert.equal(far.getZ(i), 0)
      tips[negative ? 0 : 1]++
    }
    assert.ok(tips.every((n) => n > 0))
    const drives = [false, false]
    for (let i = 0; i < 120; i++) {
      a.update(1 / 60, true, 0.2)
      const [, , l, r] = pleats.morphTargetInfluences
      if (l > r + 0.6) drives[0] = true
      if (r > l + 0.6) drives[1] = true
    }
    assert.deepEqual(drives, [true, true])
    for (let i = 0; i < 90; i++) a.update(1 / 60, false, 0)
    assert.ok(pleats.morphTargetInfluences.slice(2).every((w) => w < 0.12))
    assert.deepEqual(idle.morphTargetInfluences, held)
  } finally {
    a.dispose()
    other.dispose()
  }
})
