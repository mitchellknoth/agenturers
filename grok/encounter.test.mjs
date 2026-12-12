import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Matrix4, Object3D, PerspectiveCamera, Vector3 } from 'three'
import { createActor } from './actors.mjs'
import { elevation } from './terrain-surface.mjs'
import { company, stagePosition, encounterCamera, motionSeat, turnSlots } from './encounter.mjs'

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

test("both of the Rook Sovereign's moving wings clear the party portraits", (t) => {
  t.mock.method(Math, 'random', () => 0.5)
  const rook = createActor('king', 'Rook Sovereign', 'e-45')
  t.after(() => rook.dispose())
  rook.data = { kind: 'king' }
  rook.root.scale.setScalar(1.28)
  const stage = { x: 75, z: -89.5 },
    axis = Math.PI + 1.03
  const wings = ['guardianMotif', 'guardianMirror'].map((name) => rook.root.getObjectByName(name))
  const point = new Vector3()
  for (const [w, h, bar, warning, company] of [
    [320, 568, 140, 153, 43],
    [390, 844, 141, 153, 48],
    [560, 320, 78, 79, 79],
    [1280, 720, 111, 99, 105],
    [1920, 1080, 127, 113, 116],
  ])
    for (const count of [1, 4]) {
      const camera = new PerspectiveCamera(45, w / h, 0.08, 300)
      const field = Array.from({ length: count }, () => ({ root: new Object3D(), data: {} }))
      field.push(rook)
      for (const [i, a] of field.entries()) {
        const { x, z } = stagePosition(stage, axis, a === rook ? 4 : i, true, w / h < 0.9, true)
        a.root.position.set(x, elevation(x, z), z)
      }
      const { x, z } = field[0].root.position
      rook.root.rotation.y = Math.atan2(x - rook.root.position.x, z - rook.root.position.z)
      encounterCamera(camera, field, axis, w, h, bar, { warning, company })
      camera.updateMatrixWorld()
      const projection = new Matrix4().multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      )
      for (let j = 0; j <= 40; j++) {
        rook.update(j ? 0.1 : 0, false, 0, true)
        rook.root.updateMatrixWorld(true)
        let margin = Infinity
        for (const wing of wings)
          wing.traverseVisible((mesh) => {
            if (!mesh.isMesh) return
            const screen = new Matrix4().multiplyMatrices(projection, mesh.matrixWorld)
            for (let n = 0; n < mesh.geometry.attributes.position.count; n++) {
              mesh.getVertexPosition(n, point).applyMatrix4(screen)
              margin = Math.min(margin, ((1 - point.x) * w) / 2)
            }
          })
        assert.ok(
          Number.isFinite(margin) && margin >= company,
          `${w}×${h}, ${count} party, frame ${j}, margin ${margin}`,
        )
      }
    }
})

test('accepted seats survive a missed one-hit battle, a delayed counter and a changed lineup', () => {
  const cast = company({ self: hero, party })
  const hit = { actor: hero.id, target: 'e-0', companion: 'Glasswing' }
  assert.equal(motionSeat(hit, cast, undefined), 2)
  assert.equal(motionSeat({ ...hit, actor: 'e-0', target: hero.id }, cast, 1), 2)
  assert.equal(motionSeat(hit, cast.slice(0, 2), 1), null)
  assert.equal(motionSeat({ actor: hero.id, captainTurn: true }, cast, 2), 0)
  assert.equal(motionSeat({ actor: 'other', target: 'e-0', companion: 'Glasswing' }, cast, undefined), undefined)
})
