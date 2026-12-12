import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { elevation } from './terrain-surface.mjs'
import { groundCover, vegetationShapes } from './understory.mjs'

function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

test('ground cover keeps the planting layout, terrain contact and downstream random streams', () => {
  const scatter = random(19), detail = random(7351)
  const layout = createHash('sha256')
  const shapes = vegetationShapes()
  const roots = {}
  for (const [name, shape] of Object.entries(shapes)) {
    const p = shape.attributes.position
    let lowest = 0
    for (let i = 1; i < p.count; i++) if (p.getY(i) < p.getY(lowest)) lowest = i
    roots[name] = [p.getX(lowest), p.getY(lowest), p.getZ(lowest)]
  }
  groundCover((type, color, x, y, z, w, h, d, a) => {
    assert.equal(y, elevation(x, z) - (type === 'flowers' ? 0 : .018))
    layout.update([type, ...[x,z,w,h,d,a].map(v => Math.round(v * 1000))].join(',') + '\n')
    const [rx, ry, rz] = roots[type]
    const u = x + rx*w*Math.cos(a) + rz*d*Math.sin(a)
    const v = z - rx*w*Math.sin(a) + rz*d*Math.cos(a)
    assert.ok(y + ry*h <= elevation(u,v), type + ' root above ground')
  }, elevation, scatter, detail)
  // Plan coordinates from #147 before leveling the squares. Heights follow
  // the current ground exactly, with roots sunk by the amount checked above.
  // The next scatter draw is consumed by non-vegetation dressing.
  assert.equal(layout.digest('hex'), 'fa54c80431516e2fa20b5ae716001273f83a8bcd0b7f4220a8c5a7af291fab7d')
  assert.equal(scatter() * 4294967296, 2646417238)
  assert.equal(detail() * 4294967296, 3896646465)
  for (const shape of Object.values(shapes)) shape.dispose()
})

test('spring silhouettes fit the existing culling envelopes and R23 triangle budgets', () => {
  const limits = { spruce: 222, crown: 798, sedge: 40, fern: 55, rosette: 28 }
  const shapes = vegetationShapes()
  try {
    for (const [type, limit] of Object.entries(limits)) {
      const g = shapes[type], positions = g.attributes.position
      assert.ok((g.index?.count ?? positions.count) / 3 <= limit, type)
      const { center, radius } = g.boundingSphere
      for (let i = 0; i < positions.count; i++) {
        assert.ok(Math.hypot(positions.getX(i) - center.x, positions.getY(i) - center.y,
          positions.getZ(i) - center.z) <= radius, type + ' outside its planting envelope')
      }
    }
  } finally {
    for (const g of Object.values(shapes)) g.dispose()
  }
})
