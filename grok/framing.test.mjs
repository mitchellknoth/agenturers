import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { combatView, stageOpponent } from './framing.mjs'

test('fit the whole encounter between the top HUD and action bar, including a steep Crowspire orbit', () => {
  for (const [width, height, bar] of [
    [1440, 850, 124],
    [1280, 720, 220],
    [390, 844, 208],
    [520, 560, 130],
    [320, 550, 200],
  ]) {
    for (const pitch of [0.08, 0.34, 0.994, 1.22]) {
      for (const ground of [-1.6, 0, 1.7]) {
        const camera = new PerspectiveCamera(45, width / height, 0.08, 300)
        const player = new Vector3(0, 0, 0)
        const foe = new Vector3(-1.8, ground, -8)
        const { distance, pan, lift } = combatView({
          player,
          foe,
          crown: 5.4,
          yaw: 0,
          pitch,
          zoom: 10,
          width,
          height,
          bar,
        })
        const target = new Vector3(pan, 1.07 + lift * Math.cos(pitch), -lift * Math.sin(pitch))
        camera.position
          .copy(target)
          .add(new Vector3(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(distance))
        camera.lookAt(target)
        camera.updateMatrixWorld()
        for (const [base, top] of [
          [player, 2.5],
          [new Vector3(0, 0, 0.8), 0],
          [foe, 5.4],
        ]) {
          for (const h of [0, top]) {
            const p = base
              .clone()
              .add(new Vector3(0, h, 0))
              .project(camera)
            const y = (height * (1 - p.y)) / 2
            assert.ok(
              y >= 84 && y <= height - bar - 8 && Math.abs(p.x) < 0.95 && p.z < 1,
              JSON.stringify({ width, height, bar, pitch, ground, h, p, y }),
            )
          }
        }
      }
    }
  }
})

test('free orbit and zoom remain available when looking away from a guardian', () => {
  const player = new Vector3()
  for (const foe of [null, new Vector3(0, 0, 8), new Vector3(0, 0, -42)]) {
    const view = combatView({
      player,
      foe,
      crown: 5,
      yaw: 0,
      pitch: 0.4,
      zoom: 6,
      width: 1280,
      height: 780,
      bar: 180,
    })
    assert.deepEqual(view, { distance: 6, pan: 0, lift: 0 })
  }
})

test('close fighters keep their bearing and separate on screen without moving the real enemy', () => {
  const hero = { x: 1, z: 4 }
  const king = Object.freeze({ kind: 'king', ...hero })
  const overlap = stageOpponent(hero, king)
  assert.equal(overlap.x, hero.x)
  assert.ok(overlap.z < hero.z - 3)
  const close = stageOpponent(hero, { ...king, x: 1.4, z: 4.3 })
  assert.ok(Math.abs(Math.hypot(close.x - hero.x, close.z - hero.z) - 3.6) < 1e-6)
  assert.ok(Math.abs((close.x - hero.x) / (close.z - hero.z) - 4 / 3) < 1e-6)
  const far = { ...king, x: 5 }
  assert.equal(stageOpponent(hero, far), far)
})
