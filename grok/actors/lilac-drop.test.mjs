import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Matrix4, Mesh } from 'three'
import { createActor } from '../actors.mjs'
import { crosses, deformed } from './clearance-probe.mjs'
import { forge } from './forge.mjs'
import { lilacDrop } from './lilac-drop.mjs'

test('the two drops touch the ears, clear the cheeks and stay behind the moving locks', (t) => {
  t.mock.method(Math, 'random', () => 0.11)
  const actor = createActor('seer', 'Runekeeper')
  try {
    const head = actor.root.getObjectByName('head')
    const hair = head.getObjectByName('looseHair')
    const ears = deformed(
      head.children.find((m) => m.material?.isMeshStandardMaterial && !m.material.metalness),
    )
    const metal = head.children.find((m) => m.material?.metalness > 0).geometry.attributes.position
      .array
    const cheeks = deformed(head.getObjectByName('facePaint'))
    const fixedHair = deformed(head.getObjectByName('hairCrown'))
    const space = new Matrix4()

    // Collect the facets before batch merging. Check they also landed on the real head.
    const drops = [-1, 1].flatMap((side) => {
      const geo = lilacDrop(forge(), head, side)
      const vertices = geo.attributes.position.array
      const result = deformed(new Mesh(geo))
      geo.dispose()
      assert.ok(vertices.length > 0)
      const index = metal.findIndex(
        (x, i) =>
          i % 3 === 0 &&
          x === vertices[0] &&
          metal[i + 1] === vertices[1] &&
          metal[i + 2] === vertices[2],
      )
      assert.ok(index >= 0)
      assert.deepEqual(metal.slice(index, index + vertices.length), vertices)
      assert.ok(crosses(result, ears, space), 'stud must contact the earlobe')
      assert.ok(!crosses(result, cheeks, space))
      assert.ok(!crosses(result, fixedHair, space))
      return result
    })

    actor.poseForRoster()
    for (const move of ['walk', 'mark', 'guard', 'rest']) {
      const walking = move === 'walk'
      if (!walking) actor.play(move)
      for (let frame = 0; frame < 68; frame++) {
        actor.update(1 / 60, walking, walking ? 3 / 60 : 0, !walking)
        if (frame % 6) continue
        head.updateWorldMatrix(true, true)
        space.copy(head.matrixWorld).invert().multiply(hair.matrixWorld)
        const locks = deformed(hair).filter((t) => t.box.min.y < 0.1 && t.box.max.y > -0.2)
        assert.ok(locks.length)
        assert.ok(!crosses(locks, drops, space), move + ' frame ' + frame)
      }
    }
  } finally {
    actor.dispose()
  }
})
