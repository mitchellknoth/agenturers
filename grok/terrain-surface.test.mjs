import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PlaneGeometry, Triangle, Vector3 } from 'three'
import { terrainWidth, terrainSteps, elevation } from './terrain-surface.mjs'

test('contact height lies on each rendered hillside triangle, including across its diagonal', () => {
  const mesh = new PlaneGeometry(terrainWidth, terrainWidth, terrainSteps, terrainSteps)
  mesh.rotateX(-Math.PI / 2)
  const pos = mesh.attributes.position
  const vertex = (index) => {
    const p = new Vector3().fromBufferAttribute(pos, index)
    p.y = elevation(p.x, p.z)
    return p
  }
  // The rendered indices are the oracle for which three samples support a foot.
  for (const [i, j] of [
    [5, 27],
    [57, 83],
    [117, 24],
    [terrainSteps - 1, terrainSteps - 1],
  ]) {
    for (const face of [0, 1]) {
      const first = (j * terrainSteps + i) * 6 + face * 3
      const tri = new Triangle(...[0, 1, 2].map((k) => vertex(mesh.index.getX(first + k))))
      const p = tri.getMidpoint(new Vector3())
      assert.ok(Math.abs(elevation(p.x, p.z) - p.y) < 0.00001)
    }
  }
  mesh.dispose()
})
