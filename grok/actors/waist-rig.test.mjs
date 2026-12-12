import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'
import { crosses, surfaces } from './clearance-probe.mjs'

// Read the actual deformed triangles, including the indexed skirt and the
// merged coat tails. The short trouser yoke tucks inside the waist by design.
function outerCloth(chest) {
  const triangles = []
  for (const mesh of chest.children) {
    if (!mesh.isMesh || !mesh.geometry.morphAttributes.position) continue
    const {
      index,
      attributes: { position },
    } = mesh.geometry
    const vertex = (i) => (index ? index.getX(i) : i)
    for (let i = 0; i < (index ?? position).count; i += 3) {
      const ids = [vertex(i), vertex(i + 1), vertex(i + 2)]
      if (ids.every((j) => position.getY(j) > -0.06)) continue
      triangles.push({ vertices: ids.map((j) => mesh.getVertexPosition(j, new Vector3())) })
    }
  }
  return triangles
}

for (const [name, motion, frame] of [
  ['Pathfinder', 'sprint', 1],
  ['Runekeeper', 'walk', 16],
  ['Glasswing', 'guard', 32],
  ['Marshal', 'strike', 32],
  ['Watchtower', 'strike', 24],
  ['Oathkeeper', 'strike', 35],
]) {
  test(name + ' has no thigh through the outer cloth on ' + motion + ' frame ' + frame, (t) => {
    t.mock.method(Math, 'random', () => 0.25)
    const actor = createActor(pilots.find((p) => p.name === name).role, name)
    try {
      const speed = motion === 'sprint' ? 16 : motion === 'walk' ? 3.3 : 0
      for (let f = 1; f <= frame; f++) {
        if (f === 15 && !speed) actor.play(motion)
        actor.update(1 / 60, !!speed, speed / 60, !speed)
      }
      actor.root.updateMatrixWorld(true)
      const chest = actor.root.getObjectByName('chest')
      const fabric = outerCloth(chest)
      assert.ok(fabric.length > 100)
      for (const side of [-1, 1]) {
        const leg = actor.root.getObjectByName('hip' + side)
        const thigh = surfaces(leg)
        assert.ok(thigh.length > 100)
        const relative = new Matrix4().copy(leg.matrixWorld).invert().multiply(chest.matrixWorld)
        assert.ok(!crosses(fabric, thigh, relative), name + ' through the cloth on side ' + side)
      }
    } finally {
      actor.dispose()
    }
  })
}

test('a roster copy keeps its own waist pose and releases only its own bone texture', () => {
  const a = createActor('seer', 'Runekeeper'),
    b = createActor('seer', 'Runekeeper')
  try {
    const field = a.root.getObjectByName('panels'),
      roster = b.root.getObjectByName('panels')
    assert.equal(field.geometry, roster.geometry)
    assert.notEqual(field.skeleton, roster.skeleton)
    for (const mesh of [field, roster]) mesh.skeleton.computeBoneTexture()
    const releases = []
    field.skeleton.boneTexture.addEventListener('dispose', () => releases.push('field'))
    roster.skeleton.boneTexture.addEventListener('dispose', () => releases.push('roster'))
    a.update(1 / 60, true, 16 / 60)
    field.skeleton.update()
    const held = field.skeleton.boneMatrices.slice()
    b.update(1 / 60, true, 16 / 60)
    b.poseForRoster(0, 4)
    for (const bone of roster.skeleton.bones) assert.ok(bone.matrixWorld.equals(new Matrix4()))
    assert.ok(field.skeleton.bones.some((bone) => !bone.matrixWorld.equals(new Matrix4())))
    b.dispose()
    field.skeleton.update()
    assert.deepEqual(field.skeleton.boneMatrices, held)
    assert.deepEqual(releases, ['roster'])
    a.dispose()
    assert.deepEqual(releases, ['roster', 'field'])
  } finally {
    a.dispose()
    b.dispose()
  }
})

test('garment weights are normalized and a moving hem stays in its culling sphere', () => {
  const point = new Vector3()
  for (const { name, role } of [...pilots, { name: 'Traveler', role: 'ranger' }]) {
    const actor = createActor(role, name)
    try {
      const batches = actor.root.getObjectByName('chest').children.filter((m) => m.isSkinnedMesh)
      assert.ok(
        batches.some((m) => m.name === 'panels'),
        name,
      )
      const palette = batches[0].skeleton
      for (const mesh of batches) {
        assert.equal(mesh.skeleton, palette, name)
        const { skinWeight: w, skinIndex: j } = mesh.geometry.attributes
        assert.ok(w.normalized)
        for (let i = 0; i < w.count; i++) {
          const sum = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)
          assert.ok(Math.abs(sum - 1) < 1e-6)
          assert.ok(j.getW(i) < palette.bones.length)
        }
      }
      for (let frame = 1; frame <= 52; frame++) {
        if (frame === 17) actor.play('strike')
        actor.update(1 / 60, frame < 9, frame < 9 ? 16 / 60 : 0, frame >= 9)
        if (frame !== 1 && frame !== 35 && frame !== 52) continue
        for (const mesh of batches) {
          for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
            mesh.getVertexPosition(i, point)
            assert.ok(mesh.boundingSphere.containsPoint(point), name + ' outside pose bounds')
          }
        }
      }
    } finally {
      actor.dispose()
    }
  }
})
