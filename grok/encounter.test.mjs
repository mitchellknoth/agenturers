import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Object3D, PerspectiveCamera, Vector3 } from 'three'
import { elevation } from './terrain-surface.mjs'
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

test('the lead fills the near plane without losing the rest of the party under the HUD', () => {
  // Sizes measured from the command bar, wrapped enemy forecast and party
  // portraits. Include the compact, charged counter with a trained companion.
  for (const [width, height, bar, warning, strip] of [
    [1280, 720, 135, 96, 103],
    [1280, 720, 181, 118, 103],
    [1024, 768, 137, 96, 100],
    [768, 1024, 129, 108, 70],
    [390, 844, 165, 151, 48],
    [320, 568, 220, 170, 45],
    [560, 320, 97, 67, 85],
    [560, 320, 132, 98, 85],
    [844, 390, 97, 64, 47],
  ]) {
    for (const king of [true, false])
      for (const size of [1, 2, 3, 4]) {
        const camera = new PerspectiveCamera(45, width / height, 0.08, 300)
        for (const axis of [-2.8, -0.7, 0, 1.05, 2.2])
          for (const stage of [hero, { x: -45, z: 34 }, { x: 71, z: -64 }]) {
            const field = Array.from({ length: size + 1 }, (_, seat) => {
              const enemy = seat === size
              const root = new Object3D()
              const { x, z } = stagePosition(
                stage,
                axis,
                enemy ? 4 : seat,
                true,
                width / height < 0.9,
                king,
              )
              root.position.set(x, elevation(x, z), z)
              if (enemy) root.scale.setScalar(king ? 1.28 : 1.12)
              return {
                root,
                data: enemy ? { kind: king ? 'king' : 'wraith' } : {},
                height: enemy && king ? 4.9 : undefined,
              }
            })
            encounterCamera(camera, field, axis, width, height, bar, { warning, company: strip })
            camera.updateMatrixWorld()
            for (const a of field) {
              const crown = (a.data.kind ? (a.height ?? 2.65) : 2.06) * a.root.scale.y
              const feet = a.root.position.clone().project(camera)
              const head = a.root.position
                .clone()
                .add(new Vector3(0, crown, 0))
                .project(camera)
              assert.ok(((1 - head.y) * height) / 2 > warning)
              assert.ok(((1 - feet.y) * height) / 2 < height - bar)
              for (const point of [feet, head]) {
                const x = ((1 + point.x) * width) / 2
                assert.ok(x > 0 && x < width - strip)
              }
              if (a === field[0] && stage === hero && width === 1280 && bar === 135)
                assert.ok(((head.y - feet.y) * height) / 2 >= (king ? 140 : 226))
            }
          }
      }
  }
})
