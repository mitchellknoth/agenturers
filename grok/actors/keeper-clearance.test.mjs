import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, Matrix4, Ray, Vector3 } from 'three'
import { createActor } from '../actors.mjs'

function surfaces(joint) {
  return joint.children
    .filter((child) => child.isMesh)
    .flatMap((mesh) => {
      const points = mesh.geometry.attributes.position
      const result = []
      for (let i = 0; i < points.count; i += 3) {
        const vertices = [i, i + 1, i + 2].map((index) =>
          new Vector3().fromBufferAttribute(points, index),
        )
        result.push({ vertices, box: new Box3().setFromPoints(vertices) })
      }
      return result
    })
}

// Work in the second joint's space so its triangle bounds can be reused for the entire turn.
function crosses(moving, fixed, transform) {
  const ray = new Ray(),
    hit = new Vector3()
  function cuts(a, b, tri) {
    ray.origin.copy(a)
    ray.direction.subVectors(b, a).normalize()
    return (
      ray.intersectTriangle(...tri, false, hit) && hit.distanceToSquared(a) < a.distanceToSquared(b)
    )
  }
  for (const source of moving) {
    const t = source.vertices.map((v) => v.clone().applyMatrix4(transform))
    const box = new Box3().setFromPoints(t)
    for (const target of fixed) {
      if (!target.box.intersectsBox(box)) continue
      const f = target.vertices
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3
        if (cuts(t[i], t[j], f) || cuts(f[i], f[j], t)) return true
      }
    }
  }
  return false
}

for (const phase of [0, 0.43, 0.88])
  test('Vigil Keeper counter clearance at starting phase ' + phase, (t) => {
    t.mock.method(Math, 'random', () => phase)
    const actor = createActor('wraith', '', 'e-46')
    const bone = (name) => actor.root.getObjectByName(name)
    const pairs = [
      ['hand-1', 'spiritWake'],
      ['hand-1', 'guardianMotif'],
      ['guardianMotif', 'head'],
      ['hand-1', 'head'],
    ]
    const checks = pairs.map(([a, b]) => ({
      a: bone(a),
      b: bone(b),
      first: surfaces(bone(a)),
      second: surfaces(bone(b)),
      failures: [],
    }))
    try {
      for (let i = 0; i < 100; i++) {
        if (i === 8) actor.play('hit')
        if (i === 30) actor.play('strike')
        actor.update(i === 0 ? 0 : 1 / 60)
        actor.root.updateMatrixWorld(true)
        for (const check of checks) {
          const matrix = new Matrix4()
            .copy(check.b.matrixWorld)
            .invert()
            .multiply(check.a.matrixWorld)
          if (crosses(check.first, check.second, matrix)) check.failures.push(i)
        }
      }
      for (const check of checks) {
        assert.ok(check.first.length && check.second.length)
        assert.deepEqual(
          check.failures,
          [],
          check.a.name + ' intersected ' + check.b.name + ' at these frames',
        )
      }
    } finally {
      actor.dispose()
    }
  })
