import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Matrix4 } from 'three'
import { crosses, surfaces } from './clearance-probe.mjs'
import { createActor } from '../actors.mjs'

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
