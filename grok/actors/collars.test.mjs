import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Ray, Raycaster, Vector3, Triangle } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

// The collar, the lining and the clasps are batched with the rest of the jacket.
// Keep just the triangles high enough to reach the jaw in the deepest nod.
function upperChest(chest) {
  const pieces = []
  for (const m of chest.children) {
    if (!m.isMesh) continue
    const { attributes, index } = m.geometry
    const p = attributes.position
    const read = (i) => new Vector3().fromBufferAttribute(p, index ? index.getX(i) : i)
    for (let i = 0; i < (index?.count ?? p.count); i += 3) {
      const a = read(i),
        b = read(i + 1),
        c = read(i + 2)
      if (Math.max(a.y, b.y, c.y) > 0.5) pieces.push(new Triangle(a, b, c))
    }
  }
  return pieces
}

test('collars stay behind the visible jaw through roster turns, guards and deep rests', (t) => {
  t.mock.method(Math, 'random', () => 0.25)
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    try {
      const chest = actor.root.getObjectByName('chest')
      const head = chest.getObjectByName('head')
      const face = head.getObjectByName('facePaint').clone()
      const pieces = upperChest(chest)
      assert.ok(pieces.length > 0, name)
      const rays = []
      // Start on the sculpt rather than an idealized cone. Cast outward
      // through the center of the chin and either side of the lower jaw.
      for (const x of [-0.04, 0, 0.04]) {
        const caster = new Raycaster(new Vector3(x, x ? -0.122 : -0.142, 1), new Vector3(0, 0, -1))
        const [hit] = caster.intersectObject(face, false)
        assert.ok(hit, name + ' chin')
        for (const side of [-0.62, 0, 0.62]) {
          rays.push(new Ray(hit.point, new Vector3(side, 0, 1).normalize()))
        }
      }
      const sample = new Ray(),
        cross = new Vector3()
      for (const pose of ['roster', 'guard', 'rest', 'strike', 'mark']) {
        if (pose !== 'roster') actor.play(pose)
        for (let i = 0; i < 16; i++) {
          actor.update(1 / 15, false, 0, pose !== 'roster')
          if (pose === 'roster') actor.poseForRoster(i % 4, 4)
          head.updateMatrix()
          for (const ray of rays) {
            sample.copy(ray).applyMatrix4(head.matrix)
            const covered = pieces.some((p) =>
              sample.intersectTriangle(p.a, p.b, p.c, false, cross),
            )
            assert.equal(covered, false, name + ' ' + pose + ' sample ' + i)
          }
        }
      }
    } finally {
      actor.dispose()
    }
  }
})
