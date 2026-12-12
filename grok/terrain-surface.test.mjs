import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PlaneGeometry, Triangle, Vector3 } from 'three'
import { towns, townAt } from './settlements.mjs'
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

test('each service square is level through the threshold stones and blends into the slope', () => {
  for (const town of towns) {
    const center = elevation(town.x, town.z)
    for (let i = 0; i < 60; i++) {
      const at = (r) => ({
        x: town.x + r * Math.cos((i * Math.PI) / 30),
        z: town.z + r * Math.sin((i * Math.PI) / 30),
      })
      assert.equal(townAt(at(5.999)), town)
      assert.equal(townAt(at(6.001)), undefined)
      let previous = center
      for (let r = 0.25; r <= 20; r += 0.25) {
        const { x, z } = at(r)
        const y = elevation(x, z)
        if (r <= 8.5) assert.ok(Math.abs(y - center) < 1e-5)
        assert.ok(Math.abs(y - previous) < 0.22, town.name + ' terrace step at ' + r)
        previous = y
      }
    }
  }
})
