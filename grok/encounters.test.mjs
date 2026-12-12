import assert from 'node:assert/strict'
import test from 'node:test'
import { firstContact, townAt, refuge } from './encounters.mjs'

test('swept contact stops at the earliest living foe even if both endpoints miss it', () => {
  const a = { x: 40, z: -40 },
    b = { x: 52, z: -40 }
  const foe = (x, hp, id) => ({ x, z: -40, hp, id })
  const result = firstContact(a, b, [foe(48, 1, 'e-2'), foe(43, 0, 'e-0'), foe(46, 1, 'e-1')])
  assert.deepEqual(result, { x: 42.5, z: -40, target: 'e-1', distance: 2.5 })
  assert.equal(firstContact(a, a, [foe(40, 1, 'e-0')]), null)
})

test('all three town disks include their boundary and suppress travel encounters inside', () => {
  for (const [x, z, name] of [
    [0, 0, 'Cinderwatch'],
    [-40, -32, "Wayfarer's Rest"],
    [40, 32, 'Dawnpost']
  ]) {
    const center = { x, z },
      edge = { x: x + 6, z },
      outside = { x: x + 7, z }
    const foes = [{ ...edge, id: 'e-0', hp: 1 }]
    assert.equal(townAt(edge).name, name)
    assert.equal(townAt(outside), undefined)
    assert.equal(refuge(outside).name, name)
    assert.equal(firstContact(center, edge, foes), null)
    const hit = firstContact(center, outside, foes)
    assert.ok(hit.x > edge.x && hit.x <= outside.x)
    assert.equal(townAt(hit), undefined)
  }
})
