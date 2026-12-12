import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, Vector3 } from 'three'
import { strikePoint, traceWake, wakeGeometry } from './wake.mjs'

test('the tapered afterimage follows release through contact and retires at the target', () => {
  const from = new Vector3(-2, 1.5, 3), to = new Vector3(1, 1.1, -4)
  const mesh = new Mesh(wakeGeometry())
  const attr = mesh.geometry.attributes.position
  const tip = new Vector3(), expected = new Vector3()
  try {
    for (const style of ['sweep', 'flight', 'spell']) {
      for (const progress of [0.06, 0.52, 0.95, 1.08]) {
        traceWake(mesh, from, to, style, progress)
        assert.ok(mesh.visible)
        strikePoint(expected, from, to, style, Math.min(1, progress))
        for (let i = attr.count - 4; i < attr.count; i++) {
          assert.ok(tip.fromBufferAttribute(attr, i).distanceTo(expected) < 1e-6)
        }
        if (progress > 1) assert.ok(expected.distanceTo(to) < 1e-6)
      }
      traceWake(mesh, from, to, style, 1.5)
      assert.equal(mesh.visible, false)
    }
  } finally {
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
})
