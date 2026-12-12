import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

// Follow the baked trim through the glove's widening profile. The sleeve
// and trim share a bone, so a fit in this space holds through every pose.
// Sample triangle centres too. A chord between two clear corners can
// still disappear into the textured glove between them.
test('the embroidered cuffs clear the glove across the forearm', () => {
  const ray = new Raycaster()
  const probe = new Vector3()
  let arms = 0
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    try {
      for (const side of [-1, 1]) {
        const arm = actor.root.getObjectByName('arm' + side)
        if (arm.getObjectByName('sleeve')) continue
        const hand = arm.getObjectByName('hand' + side)
        const glove = hand.getObjectByName('bracer')
        let count = 0,
          min = Infinity,
          max = -Infinity
        const check = (point) => {
          if (point.y > -0.025 || point.y < -0.16) return
          ray.ray.origin.set(0, point.y, 0)
          ray.ray.direction.set(point.x, 0, point.z).normalize()
          const [hit] = ray.intersectObject(glove, false)
          assert.ok(hit, name + ' has no lining behind its cuff')
          const gap = point.distanceTo(ray.ray.origin) - hit.distance
          min = Math.min(min, gap)
          max = Math.max(max, gap)
          count++
        }
        for (const mesh of hand.children) {
          if (!mesh.isMesh || mesh === glove) continue
          const {
            index,
            attributes: { position },
          } = mesh.geometry
          const point = new Vector3()
          for (let i = 0; i < (index?.count ?? position.count); i++) {
            mesh.getVertexPosition(index ? index.getX(i) : i, point)
            check(point)
            probe.add(point)
            if (i % 3 === 2) {
              check(probe.divideScalar(3))
              probe.set(0, 0, 0)
            }
          }
        }
        const where = name + ' side ' + side
        assert.ok(count > 0, where + ' missing forearm trim')
        assert.ok(min > 0.0007, where + ' trim sinks into glove at ' + min)
        assert.ok(max < 0.01, where + ' trim floats off glove at ' + max)
        arms++
      }
    } finally {
      actor.dispose()
    }
  }
  assert.equal(arms, 12)
})
