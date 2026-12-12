import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Matrix3, Matrix4, Object3D, PerspectiveCamera, Vector3 } from 'three'
import { createActor } from './actors.mjs'
import { beatLength, timing } from './actors/combat.mjs'
import { encounterCamera, encounterSeats, stagePosition, sweepRoom } from './encounter.mjs'
import { vistaProjection } from './sky-projection.mjs'
import { turnTrack } from './turn-track.mjs'

function beat(a, style, action, linked, start = 0) {
  return {
    a,
    action,
    style,
    linked,
    start,
    counter: style === 'rend',
    until: start + beatLength(style, action),
  }
}

test('each action can recover on its own or pass focus to the answering hit without a cut', () => {
  const a = {}
  assert.equal(turnTrack(null, 0), undefined)
  for (const [style, action] of [
    ['sweep', 'strike'],
    ['flight', 'strike'],
    ['spell', 'strike'],
    ['brand', 'mark'],
    [null, 'guard'],
    [null, 'rest'],
    ['rend', 'strike'],
  ]) {
    const solo = beat(a, style, action, false, 4)
    assert.equal(turnTrack(solo, 3.99), undefined)
    assert.equal(turnTrack(solo, solo.start), undefined)
    assert.equal(turnTrack(solo, solo.until), undefined)
    assert.ok(turnTrack(solo, solo.until - 0.0001).amount < 0.001)
    let peak = 0
    for (let t = solo.start + 0.001; t < solo.until; t += 0.003) {
      const { amount, gaze, actor } = turnTrack(solo, t)
      assert.equal(actor, a)
      assert.ok(amount > 0 && amount <= 1 && Math.abs(gaze) <= 1)
      peak = Math.max(peak, amount)
    }
    assert.ok(peak >= 0.77)
    if (style) {
      const { windup, travel } = timing(style)
      const atLaunch = turnTrack(solo, solo.start + windup)
      const atContact = turnTrack(solo, solo.start + windup + travel)
      assert.ok(atLaunch.gaze * atContact.gaze < 0, 'cross the frame on the projectile clock')
      assert.ok(atContact.amount > 0.8)
    }
    if (solo.counter) continue
    const cast = { ...solo, linked: true }
    const answer = beat(a, 'rend', 'strike', true, cast.until)
    const before = turnTrack(cast, cast.until - 0.0001)
    const after = turnTrack(answer, answer.start)
    assert.ok(after.amount > 0.5 && Math.abs(before.amount - after.amount) < 0.001)
    assert.equal(before.gaze, after.gaze)
  }
})

test('a single advancing counter follows the previously active seat and never a stale seat', () => {
  const hero = 'p-1'
  const target = 'e-45'
  const previous = { target, turn: 3, slot: 2 }
  const reported = { target, turn: 4, slot: 3 }
  const strike = { actor: hero, target, action: 'strike' }
  const counter = { actor: target, target: hero, action: 'strike' }
  const guard = { actor: hero, target: hero, action: 'guard' }
  const field = [{ name: 'Marshal' }, {}, { name: 'Pathfinder' }, {}]
  const unrelated = { ...counter, target: 'p-2' }
  for (const events of [[counter], [strike, unrelated, counter], [guard, counter]]) {
    const seats = encounterSeats(events, hero, 4, previous, reported)
    const recipient = field[seats.get(counter)]
    assert.equal(recipient.name, 'Pathfinder')
    assert.equal(
      turnTrack(beat(recipient, 'rend', 'strike', events.length > 1), 0.22).actor,
      field[2],
    )
    assert.equal(seats.has(unrelated), false)
  }
  for (const [events, prior, after] of [
    [[counter], null, reported],
    [[counter], previous, previous],
    [[counter], previous, null],
    [[counter], previous, { ...reported, slot: 0 }],
    [[counter], previous, { ...reported, turn: 8 }],
    [[counter], { ...previous, target: 'e-39' }, reported],
    [[{ actor: hero, action: 'engage' }, counter], previous, reported],
    [[{ ...counter }, counter], previous, reported],
  ])
    assert.equal(encounterSeats(events, hero, 4, prior, after).get(counter), null)
  const paired = encounterSeats([strike, { ...counter }, counter], hero, 4, previous, reported)
  assert.equal(paired.get(counter), null)
  assert.equal(
    encounterSeats(
      [counter],
      hero,
      4,
      { target, turn: 4, slot: 3 },
      { target, turn: 5, slot: 0 },
    ).get(counter),
    3,
  )
})

const sizes = [
  // Width, height, action bar, enemy forecast and portrait strip in CSS pixels.
  [320, 568, 140, 153, 43],
  [375, 667, 164, 151, 48],
  [390, 844, 165, 151, 48],
  [560, 320, 97, 67, 85],
  [844, 390, 97, 64, 47],
  [768, 1024, 129, 108, 70],
  [1024, 768, 137, 96, 100],
  [1280, 720, 135, 96, 103],
  [1920, 1080, 127, 113, 116],
]
const axis = Math.PI + 1.03

function formation(w, h, foe, count = 4) {
  const field = Array.from({ length: count }, () => ({ root: new Object3D(), data: {} }))
  field.push(foe)
  const origin = { x: 32, z: -67 }
  for (const [i, a] of field.entries()) {
    const { x, z } = stagePosition(
      origin,
      axis,
      a === foe ? 4 : i,
      true,
      w / h < 0.9,
      foe.data.kind === 'king',
    )
    a.root.position.set(x, 2, z)
  }
  return field
}

test('a moving encounter keeps heads and the sky inside the shot and returns to the same lens', () => {
  for (const [w, h, bar, warning, company] of sizes)
    for (const kind of ['king', 'wraith'])
      for (const count of [1, 4]) {
        const camera = new PerspectiveCamera(45, w / h, 0.08, 300)
        const foe = { data: { kind }, root: new Object3D(), height: kind === 'king' ? 4.9 : 2.65 }
        foe.root.scale.setScalar(kind === 'king' ? 1.28 : 1.12)
        const field = formation(w, h, foe, count)
        function shoot(shot) {
          const pitch = encounterCamera(camera, field, axis, w, h, bar, { warning, company }, shot)
          camera.updateMatrixWorld()
          return pitch
        }
        const pitch = shoot()
        const vista = vistaProjection(new Matrix3(), axis, pitch, 45, w / h, 1672 / 941)
        const first = camera.matrixWorld.clone()
        for (const actor of field.slice(0, -1))
          for (const amount of [0.12, 0.5, 1])
            for (const gaze of [-1, 0, 1]) {
              assert.equal(shoot({ actor, amount, gaze }), pitch)
              assert.ok(camera.zoom > 1)
              for (const a of field) {
                const p = a.root.position.clone()
                p.y += a === foe ? a.height * a.root.scale.y : 1.94
                p.project(camera)
                const px = ((p.x + 1) * w) / 2
                const py = ((1 - p.y) * h) / 2
                assert.ok(
                  px > 0 && px < w - company && py > warning && py < h - bar,
                  [kind, w, h, px, py].join(' '),
                )
              }
              for (const x of [-1, 1])
                for (const y of [-1, 1]) {
                  const ray = new Vector3(x, y, 0.5)
                    .unproject(camera)
                    .sub(camera.position)
                    .applyMatrix3(vista)
                  assert.ok(
                    Math.abs(ray.x / ray.z) < 0.5 && Math.abs(ray.y / ray.z) < 0.5,
                    'the turn must not expose the edges of the fixed sky ' +
                      [w, h, gaze, amount, ray.x / ray.z, ray.y / ray.z],
                  )
                }
            }
        shoot()
        assert.equal(camera.zoom, 1)
        assert.ok(first.equals(camera.matrixWorld))
      }
})

for (const [id, name, parts] of [
  ['e-39', 'Ivory Castellan', ['hand1']],
  ['e-45', 'Rook Sovereign', ['guardianMotif', 'guardianMirror']],
]) {
  test(name + ' clears the portraits while answering each party member', (t) => {
    t.mock.method(Math, 'random', () => 0.37)
    const foe = createActor('king', name, id)
    t.after(() => foe.dispose())
    foe.data = { kind: 'king' }
    foe.root.scale.setScalar(1.28)
    const meshes = []
    for (const part of parts) {
      const before = meshes.length
      foe.root.getObjectByName(part).traverseVisible((m) => {
        if (m.isMesh) meshes.push(m)
      })
      assert.ok(meshes.length > before)
    }
    const point = new Vector3(),
      projection = new Matrix4(),
      screen = new Matrix4()
    for (const [w, h, bar, warning, company] of sizes.filter(([w]) =>
      [390, 1024, 1280].includes(w),
    )) {
      const field = formation(w, h, foe)
      const camera = new PerspectiveCamera(45, w / h, 0.08, 300)
      for (const [seat, actor] of field.slice(0, 4).entries()) {
        const delta = actor.root.position.clone().sub(foe.root.position)
        foe.root.rotation.y = Math.atan2(delta.x, delta.z)
        // A delayed spectator poll can deliver the counter by itself.
        for (const [dt, linked] of [
          [0.016, true],
          [0.016, false],
          [0.09, false],
        ]) {
          const answer = beat(actor, 'rend', 'strike', linked)
          answer.start -= dt
          foe.play('strike')
          let gap = Infinity
          for (let time = 0; time < answer.until; time += dt) {
            foe.update(dt, false, 0, true)
            foe.root.updateMatrixWorld(true)
            encounterCamera(
              camera,
              field,
              axis,
              w,
              h,
              bar,
              { warning, company },
              turnTrack(answer, time),
            )
            camera.updateMatrixWorld()
            projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
            for (const mesh of meshes) {
              screen.multiplyMatrices(projection, mesh.matrixWorld)
              for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
                mesh.getVertexPosition(i, point).applyMatrix4(screen)
                gap = Math.min(gap, ((1 - point.x) * w) / 2 - company)
              }
            }
          }
          assert.ok(
            Number.isFinite(gap) && gap >= 0,
            `${w}×${h}, seat ${seat}, step ${dt}, linked ${linked}, gap ${gap}`,
          )
        }
      }
    }
  })
}

test('a Warden can pass the camera to the enemy without crossing the next portrait or the sky edge', (t) => {
  t.mock.method(Math, 'random', () => 0.37)
  const pilot = createActor('warden', 'Marshal')
  const head = pilot.root.getObjectByName('head')
  t.after(() => pilot.dispose())
  for (const [w, h, bar, warning, company] of sizes.filter(([w]) => [390, 560, 1280].includes(w))) {
    for (const kind of ['king', 'wraith']) {
      const camera = new PerspectiveCamera(45, w / h, 0.08, 300)
      const foe = {
        data: { kind },
        root: new Object3D(),
        height: kind === 'king' ? 4.9 : 3.3,
        reach: kind === 'king' ? 2.29 : 1.41,
      }
      foe.root.scale.setScalar(1.28)
      const field = formation(w, h, foe)
      const pitch = encounterCamera(camera, field, axis, w, h, bar, { warning, company })
      const vista = vistaProjection(new Matrix3(), axis, pitch, 45, w / h, 1672 / 941)
      for (const actor of field.slice(0, -1)) {
        const span = sweepRoom(actor, field, axis, w / h < 0.9)
        assert.ok(span > 0)
        const toward = foe.root.position.clone().sub(actor.root.position)
        pilot.root.position.copy(actor.root.position)
        pilot.root.rotation.y = Math.atan2(toward.x, toward.z)
        const turn = beat(actor, 'sweep', 'strike', true)
        pilot.play('strike')
        for (let frame = 0; frame <= 36; frame++) {
          pilot.update(frame ? 0.02 : 0, false, 0, true, span)
          encounterCamera(
            camera,
            field,
            axis,
            w,
            h,
            bar,
            { warning, company },
            turnTrack(turn, 0.02 * frame),
          )
          camera.updateMatrixWorld()
          const face = head.getWorldPosition(new Vector3()).project(camera)
          const label = [w, kind, field.indexOf(actor), frame].join('/')
          assert.ok(
            (1 - face.x) * w * 0.5 > company &&
              (1 - face.y) * h * 0.5 > warning &&
              (1 + face.y) * h * 0.5 > bar,
            label,
          )
          for (const ally of field.slice(0, -1)) {
            if (ally === actor) continue
            // Compare with the vertical line from the ally's waist to eyes.
            const at = (y) =>
              ally.root.position
                .clone()
                .add(new Vector3(0, y, 0))
                .project(camera)
            const top = at(1.62),
              bottom = at(0.92)
            const y = Math.max(bottom.y, Math.min(face.y, top.y))
            assert.ok(
              Math.hypot(((face.x - top.x) * w) / h, face.y - y) > 0.44 * (top.y - bottom.y),
              label,
            )
          }
          for (const x of [-1, 1])
            for (const y of [-1, 1]) {
              const ray = new Vector3(x, y, 0.5)
                .unproject(camera)
                .sub(camera.position)
                .applyMatrix3(vista)
              assert.ok(Math.max(Math.abs(ray.x / ray.z), Math.abs(ray.y / ray.z)) < 0.5, label)
            }
        }
      }
    }
  }
})
