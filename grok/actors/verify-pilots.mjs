import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createActor } from '../actors.mjs'

const roster = {
  warden: ['Marshal', 'Ironwright', 'Watchtower', 'Aegis', 'Oathkeeper'],
  seer: ['Runekeeper', 'Glasswing', 'Astrolabe', 'Augur'],
  ranger: ['Pathfinder', 'Thorn', 'Goldveil', 'Herald'],
}
function buffers(actor) {
  const result = []
  actor.root.traverseVisible((node) => {
    if (node.isMesh) result.push(node.geometry)
  })
  return result
}
function signature(geometry, attribute) {
  const hash = createHash('sha256')
  for (const g of geometry) hash.update(Buffer.from(g.attributes[attribute].array.buffer))
  return hash.digest('hex')
}
for (const [role, aliases] of Object.entries(roster)) {
  const base = createActor(role),
    geometry = buffers(base)
  const accent = (actor) => actor.root.getObjectByName('slash').children[0].material.color.getHex()
  const silhouettes = new Set([signature(geometry, 'position')]),
    palettes = new Set([accent(base)])
  for (const alias of aliases) {
    const a = createActor(role, alias),
      twin = createActor(role, alias.toLowerCase())
    const parts = buffers(a)
    assert.notEqual(parts[0], geometry[0], alias)
    const shared = buffers(twin)
    assert.equal(parts.length, shared.length)
    parts.forEach((part, i) => assert.equal(part, shared[i]))
    silhouettes.add(signature(parts, 'position'))
    palettes.add(accent(a))
    let released = 0
    parts[0].addEventListener('dispose', () => released++)
    a.dispose()
    assert.equal(released, 0)
    twin.play('strike')
    twin.update(0.25, true)
    assert.ok(
      twin.root.getObjectByName(role === 'ranger' ? 'nock' : role === 'seer' ? 'seal' : 'slash').visible,
    )
    twin.dispose()
    assert.equal(released, 1)
  }
  assert.equal(silhouettes.size, 1 + aliases.length)
  assert.equal(palettes.size, 1 + aliases.length)
  for (const alias of ['unknown', '__proto__', role === 'warden' ? 'Glasswing' : 'Marshal', null]) {
    const fallback = createActor(role, alias)
    assert.deepEqual(buffers(fallback), geometry)
    fallback.dispose()
  }
  base.dispose()
}
console.log('13 role-specific pilot rigs passed alias, palette, geometry, animation and cache checks.')
