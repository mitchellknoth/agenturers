import assert from 'node:assert/strict'
import { hunts } from '../regions.mjs'
import { createActor } from '../actors.mjs'

// Exercise the public actor API with the same catalog IDs sent in world snapshots.
for (const hunt of hunts) {
  const a = createActor(hunt.kind, 'unrelated label', hunt.id)
  const b = createActor(hunt.kind, hunt.name, hunt.id)
  const motif = a.root.getObjectByName('guardianMotif')
  const twin = b.root.getObjectByName('guardianMotif')
  assert.ok(motif && twin, hunt.name)
  assert.notEqual(motif, twin)
  assert.equal(motif.children[0].geometry, twin.children[0].geometry)
  assert.equal(a.height, b.height)
  assert.equal(a.reach, b.reach)
  a.root.updateMatrixWorld(true)
  const pose = motif.matrix.clone()
  a.update(0)
  a.root.updateMatrixWorld(true)
  assert.ok(motif.matrix.equals(pose), 'reduced-motion frame moved')
  let moved = false,
    radius = 0,
    highest = 0
  for (let i = 0; i < 48; i++) {
    a.update(0.125)
    a.root.updateMatrixWorld(true)
    moved ||= !pose.equals(motif.matrix)
    a.root.traverseVisible((n) => {
      if (!n.isMesh) return
      // A rotated halo's bounding box has corners beyond the circular mesh.
      const points = n.geometry.attributes.position
      const m = n.matrixWorld.elements
      for (let j = 0; j < points.count; j++) {
        const y = m[1] * points.getX(j) + m[5] * points.getY(j) + m[9] * points.getZ(j) + m[13]
        const x = m[0] * points.getX(j) + m[4] * points.getY(j) + m[8] * points.getZ(j) + m[12]
        const z = m[2] * points.getX(j) + m[6] * points.getY(j) + m[10] * points.getZ(j) + m[14]
        highest = Math.max(highest, y)
        radius = Math.max(radius, Math.hypot(x, z))
      }
    })
  }
  assert.ok(a.reach >= radius && a.reach < radius + 0.5, hunt.name + ' reach ' + a.reach + ' / ' + radius)
  assert.ok(moved, 'motif never animated')
  assert.ok(a.height >= highest && a.height < highest + 0.65, hunt.name + ' ' + a.height + ' / ' + highest)
  let releases = 0
  twin.children[0].geometry.addEventListener('dispose', () => releases++)
  a.dispose()
  assert.equal(releases, 0)
  b.dispose()
  assert.equal(releases, 1)
  console.log(hunt.id, hunt.name, hunt.kind, a.height)
  for (const [kind, id] of [
    [hunt.kind, undefined],
    [hunt.kind, hunt.id + ' '],
    [hunt.kind, hunt.id.toUpperCase()],
    [hunt.kind === 'king' ? 'wraith' : 'king', hunt.id],
  ]) {
    const fallback = createActor(kind, hunt.name, id)
    assert.equal(fallback.height, undefined)
    assert.equal(fallback.root.getObjectByName('guardianMotif'), undefined)
    fallback.dispose()
  }
}
const pilot = createActor('warden', 'Marshal', 'e-39')
const original = createActor('warden', 'Marshal')
function firstMesh(a) {
  let first
  a.root.traverseVisible((n) => {
    if (n.isMesh && !first) first = n
  })
  return first
}
assert.equal(firstMesh(pilot).geometry, firstMesh(original).geometry)
pilot.dispose()
original.dispose()
