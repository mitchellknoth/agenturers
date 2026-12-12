import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Matrix4, Triangle, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { timing, technique } from './combat.mjs'
import { crosses, surfaces } from './clearance-probe.mjs'

const models = [
  ['e-1', undefined, 14, 3100],
  ['e-42', 4.1, 16, 9500],
  ['e-44', 3.9, 15, 3700],
]

test('the golems have lit, non-collapsed facets within their battle framing and mesh budgets', () => {
  const triangle = new Triangle()
  for (const [id, height, meshBudget, triangleBudget] of models) {
    const actor = createActor('golem', 'unrelated', id)
    try {
      actor.update(0)
      assert.equal(actor.height, height)
      let meshes = 0,
        count = 0
      actor.root.traverseVisible((part) => {
        if (!part.isMesh) return
        meshes++
        const { position, normal } = part.geometry.attributes
        for (let i = 0; i < normal.count; i++) {
          assert.ok(new Vector3().fromBufferAttribute(normal, i).lengthSq() > 0.98, id + ' normal')
        }
        const index = part.geometry.index
        const at = (i) => (index ? index.getX(i) : i)
        for (let i = 0; i < (index?.count ?? position.count); i += 3) {
          triangle.setFromAttributeAndIndices(position, at(i), at(i + 1), at(i + 2))
          assert.ok(triangle.getArea() > 1e-10, id + ' collapsed triangle')
          count++
        }
      })
      assert.ok(meshes && meshes <= meshBudget, id + ' meshes ' + meshes)
      assert.ok(count && count <= triangleBudget, id + ' triangles ' + count)
    } finally {
      actor.dispose()
    }
  }
})

test('a golem exposes its own core before the punch, retracts on contact and settles independently', () => {
  const { windup, travel, recover } = timing(technique('golem', 'strike'))
  for (const [id] of models) {
    const a = createActor('golem', '', id)
    const b = createActor('golem', 'other', id)
    const core = a.root.getObjectByName('faultHeart')
    const other = b.root.getObjectByName('faultHeart')
    const start = other.position.z
    const restingAngle = other.rotation.z
    const step = (duration) => {
      const frames = Math.ceil(duration * 60)
      for (let i = 0; i < frames; i++) a.update(duration / frames)
    }
    try {
      assert.notEqual(core, other)
      assert.equal(core.children[0].geometry, other.children[0].geometry)
      a.play('strike')
      step(windup)
      assert.ok(core.position.z > start + 0.03 && core.rotation.z > 0.1)
      const drawn = core.position.z
      a.update(0)
      assert.equal(core.position.z, drawn)
      step(travel)
      assert.ok(core.position.z < start - 0.01 && core.rotation.z < -0.05)
      step(recover + 0.6)
      assert.ok(Math.abs(core.position.z - start) < 0.001)
      a.play('guard')
      step(0.4)
      assert.ok(core.position.z < start - 0.035)
      assert.equal(other.position.z, start)
      assert.equal(other.rotation.z, restingAngle)
    } finally {
      a.dispose()
      b.dispose()
    }
  }
})

for (const id of ['e-42', 'e-44']) {
  test(id + ' head ornament clears the face and moving limbs during counters', (t) => {
    // Different initial phases put the bob or swing at different points
    // during the same shoulder and hand motion.
    let phase = 0
    t.mock.method(Math, 'random', () => phase)
    for (phase of [0, 0.36, 0.75]) {
      const actor = createActor('golem', '', id)
      const motif = actor.root.getObjectByName('guardianMotif')
      const moving = surfaces(motif)
      const fixed = ['head', 'chest', 'arm-1', 'arm1', 'hand-1', 'hand1'].map((name) => {
        const joint = actor.root.getObjectByName(name)
        return { joint, faces: surfaces(joint) }
      })
      try {
        assert.ok(moving.length && fixed.every((body) => body.faces.length))
        for (let i = 0; i < 150; i++) {
          if (i === 53) actor.play('hit')
          if (i === 10 || i === 52 || i === 114) actor.play('strike')
          actor.update(1 / 60)
          actor.root.updateMatrixWorld(true)
          for (const { joint, faces } of fixed) {
            const transform = new Matrix4()
              .copy(joint.matrixWorld)
              .invert()
              .multiply(motif.matrixWorld)
            // Only the actual pin can contact the hanger. Do not exempt the
            // stem, which can cut through a cheek on the return swing.
            const hinge =
              id === 'e-42' && joint.name === 'head'
                ? { center: new Vector3().setFromMatrixPosition(transform), radius: 0.027 }
                : undefined
            assert.ok(
              !crosses(moving, faces, transform, hinge),
              id + ' hit ' + joint.name + ' at frame ' + i + ' phase ' + phase,
            )
          }
        }
      } finally {
        actor.dispose()
      }
    }
  })
}
