import assert from 'node:assert/strict'
import { createActor } from '../actors.mjs'

const first = createActor('warden', 'Marshal')
const twin = createActor('warden', 'Marshal')
const meshes = (root) => {
  const list = []
  root.traverseVisible((node) => {
    if (node.isMesh) list.push(node)
  })
  return list
}
const before = meshes(first.root).length
const resources = new Set()
for (const type of ['ember', 'stone', 'bloom']) {
  first.setSigil(type)
  twin.setSigil(type)
  const equipped = first.root.getObjectByName('sigil-' + type)
  assert.ok(equipped)
  const motif = equipped.getObjectByName('sigil-motif')
  const motifs = []
  twin.root.traverse((n) => {
    if (n.name === 'sigil-motif') motifs.push(n)
  })
  assert.equal(motifs.length, 1, 'direct switch removes the old sigil')
  const [twinMotif] = motifs
  assert.notEqual(motif, twinMotif)
  for (const [i, m] of meshes(equipped).entries()) {
    assert.equal(m.geometry, meshes(twin.root.getObjectByName('sigil-' + type))[i].geometry)
    resources.add(m.geometry)
    resources.add(m.material)
  }
  first.setSigil(type)
  assert.equal(first.root.getObjectByName('sigil-' + type), equipped)
  assert.ok(meshes(first.root).length - before <= 4)
  const pose = () => {
    motif.updateMatrix()
    return motif.matrix.toArray()
  }
  const original = pose()
  first.update(0)
  assert.deepEqual(pose(), original)
  first.update(0.28)
  assert.notDeepEqual(pose(), original)
  first.setSigil(null)
  assert.equal(meshes(first.root).length, before)
}
let released = 0
for (const asset of resources) asset.addEventListener('dispose', () => released++)
first.dispose()
assert.equal(released, 0)
twin.dispose()
assert.equal(released, resources.size)
const mob = createActor('king', 'Ivory Castellan', 'e-39')
mob.setSigil('ember')
assert.equal(mob.root.getObjectByName('sigil-ember'), undefined)
mob.dispose()
console.log('Three sigils passed equip, switch, clear, motion, batch and disposal checks.')
