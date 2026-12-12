import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Object3D, PerspectiveCamera, Vector3 } from 'three'
import { company, stagePosition, encounterCamera, turnSlots } from './encounter.mjs'

const hero = { id: 'p-a', name: 'Marshal', role: 'warden', x: 2, z: -4, hp: 56, level: 2 }
const party = [
  hero,
  { name: 'Pathfinder', role: 'ranger' },
  { name: 'Glasswing', role: 'seer' },
  { name: 'Ironwright', role: 'warden' },
]
test('party rigs retain seat identity without duplicating slot zero; legacy has only self', () => {
  assert.deepEqual(company({ self: hero }), [hero])
  const cast = company({ self: hero, party })
  assert.deepEqual(
    cast.map((p) => p.name),
    party.map((p) => p.name),
  )
  assert.equal(cast[0], hero)
  assert.equal(new Set(cast.map((p) => p.id)).size, 4)
  assert.notEqual(company({ self: hero, party: [hero, party[2]] })[1].id, cast[1].id)
})
test('batched move, guard, mark, counter and final hit keep the accepted party order', () => {
  const foe = 'e-0'
  const turn = (action, target = foe) => ({ actor: hero.id, target, action })
  const guard = turn('guard', hero.id),
    mark = turn('mark'),
    rest = turn('rest', hero.id),
    hit = turn('strike')
  const stream = [
    turn('rest', hero.id),
    turn('move', hero.id),
    guard,
    mark,
    { actor: foe, target: hero.id, action: 'strike' },
    rest,
    hit,
  ]
  const map = turnSlots(stream, hero.id, foe, 4, { slot: 2, turn: 7 })
  assert.deepEqual(
    [...map],
    [
      [guard, 2],
      [mark, 3],
      [rest, 0],
      [hit, 1],
    ],
  )
  assert.deepEqual(
    [...turnSlots([mark, hit], hero.id, foe, 4, null, 3)],
    [
      [mark, 3],
      [hit, 0],
    ],
  )
})
test('a four-member encounter fits the HUD opening on phone and desktop after rotation', () => {
  for (const [w, h] of [
    [320, 680],
    [390, 844],
    [1280, 720],
  ])
    for (const axis of [-2, 0.7, 2.6]) {
      const field = Array.from({ length: 5 }, (_, i) => {
        const root = new Object3D()
        const p = stagePosition(hero, axis, i, true, w / h < 0.9)
        root.position.set(p.x, Math.sin(p.z) * 1.3, p.z)
        return { root, height: i === 4 ? 5.8 : 2.66, data: i === 4 ? { kind: 'king' } : {} }
      })
      const camera = new PerspectiveCamera(45, w / h, 0.08, 300)
      encounterCamera(camera, field, axis, w, h, 190)
      camera.updateMatrixWorld()
      for (const a of field)
        for (const lift of [0, a.height]) {
          const p = new Vector3().copy(a.root.position)
          p.y += lift
          p.project(camera)
          const y = ((1 - p.y) * h) / 2
          assert.ok(y >= (w < 900 ? 150 : 107) && y <= h - 203)
          assert.ok(Math.abs(p.x) < 0.96)
        }
    }
})
