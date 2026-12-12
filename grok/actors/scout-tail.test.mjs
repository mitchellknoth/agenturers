import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Ray, Triangle, Vector3 } from 'three'
import { scoutTail } from './scout-tail.mjs'

test('each outer lock starts inside the tessellated ponytail', () => {
  const grids = []
  scoutTail({ grid: (_parent, columns, rows, point) => grids.push({ columns, rows, point }) }, null)
  const [braid, ...locks] = grids
  const at = (i, j) => new Vector3(...braid.point(i / braid.columns, j / braid.rows))
  const surface = []
  for (let j = 0; j < braid.rows; j++) {
    for (let i = 0; i < braid.columns; i++) {
      const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1)
      surface.push(new Triangle(a, b, c), new Triangle(c, b, d))
    }
  }

  assert.equal(locks.length, 5)
  const direction = new Vector3(.37, .11, 1).normalize()
  for (const [i, lock] of locks.entries()) {
    const ray = new Ray(new Vector3(...lock.point(.5, 0)), direction)
    const hit = new Vector3()
    const crossings = surface.filter(t => ray.intersectTriangle(t.a, t.b, t.c, false, hit))
    assert.equal(crossings.length % 2, 1, 'detached strand root ' + i)
  }
})
