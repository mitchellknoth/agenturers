import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { stagePosition } from './encounter.mjs'
import { beaconScale } from './beacons.mjs'
import {
  homeYaw, aimYaw, approachingRally, combatView, stageOpponent, stageParty, travelOffset, travelPitch, watchedOpponent, watchedRally,
} from './framing.mjs'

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

test('the hunt camera frames a distant signal on the road without overriding a low orbit', () => {
  for (const aspect of [320 / 680, 390 / 844, 1280 / 720]) {
    for (const range of [32, 45, 80, 140]) {
      const yaw = aimYaw({ x: 0, z: 0 }, { x: 0, z: -range, kind: 'king' }, aspect, true)
      assert.equal(yaw, travelOffset(aspect))
      const camera = new PerspectiveCamera(45, aspect, 0.08, 300)
      const pitch = travelPitch(0.34, range)
      const center = new Vector3(0, 1.07, 0)
      camera.position.copy(center).add(new Vector3(
        Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)
      ).multiplyScalar(10))
      camera.lookAt(center)
      camera.updateMatrixWorld()
      const signal = new Vector3(0, 17 * beaconScale(range), -range).project(camera)
      assert.ok(Math.abs(signal.x) < 0.5 && signal.y < 0.78 && signal.y > 0.1, JSON.stringify(signal))
    }
  }
  assert.equal(travelPitch(0.34, 16), 0.34)
  assert.equal(travelPitch(0.02, 60), 0.02)
})

test('spectator framing follows an active approach and ignores unrelated travel', () => {
  const start = { x: 0, z: 0 }
  const north = { x: 0, z: -12 }
  const live = { x: 1, z: -45, hp: 12, contributors: 1 }
  assert.equal(approachingRally(start, north, [live]), live)
  assert.equal(approachingRally(north, start, [live]), undefined)
  assert.equal(approachingRally(start, north, [{ ...live, x: 2 }]), undefined)
  assert.equal(approachingRally(start, north, [{ ...live, hp: 0 }]), undefined)
  assert.equal(approachingRally(start, north, [{ ...live, contributors: 0 }]), undefined)
  assert.equal(approachingRally(start, { x: 0, z: -34 }, [live]), undefined)
})

test('the last hero step in a watch poll determines the rally and a stop clears it', () => {
  const before = { id: 'p-1', x: -5, z: 0 }
  const keep = { x: 0, z: -45, hp: 56, contributors: 1 }
  const step = (x, z) => ({ actor: before.id, target: before.id, action: 'move', x, z })
  const corner = [step(0, 0), step(0, -5)]
  assert.equal(watchedRally(before, corner, [keep]), keep)
  const guard = { ...step(0, 5), action: 'guard' }
  assert.equal(watchedRally(before, [step(0, 5), guard], [keep]), undefined)
  // An attack carries the enemy's position, even if the attacker hasn't moved.
  const strike = { ...step(8, -3), target: 'e-0', action: 'strike' }
  assert.equal(watchedRally(before, [step(0, 0), strike, step(0, -5)], [keep]), keep)
})

test('spectators find the active opponent on arrival, guard and fresh Mark', () => {
  const hero = 'p-1'
  const regent = { id: 'e-43', hp: 197, maxHp: 200, inRange: true }
  const mark = { actor: hero, target: regent.id, action: 'mark' }
  const hit = { actor: regent.id, target: hero, action: 'strike' }
  const peer = { ...mark, actor: 'p-2' }
  const guard = { actor: hero, target: hero, action: 'guard' }
  const history = [mark, hit, guard, peer]
  assert.equal(watchedOpponent(hero, history, [regent]), regent)
  // An ally can wound the next incarnation before the viewer joins.
  const hunt = { id: regent.id, contributors: 1, creditMs: 0 }
  assert.equal(watchedOpponent(hero, history, [regent], [hunt]), undefined)
  assert.equal(watchedOpponent(hero, history, [regent], [{ ...hunt, creditMs: 1 }]), regent)
  assert.equal(watchedOpponent(hero, [guard, peer], [regent]), undefined)
  assert.equal(watchedOpponent(hero, [peer, mark, hit], [regent]), regent)
  assert.equal(watchedOpponent(hero, [...history, { ...guard, action: 'move' }], [regent]), undefined)
  for (const change of [{ hp: 0 }, { hp: 200 }, { inRange: false }])
    assert.equal(watchedOpponent(hero, history, [{ ...regent, ...change }]), undefined)
  assert.equal(watchedOpponent(hero, [...history, { ...mark, target: 'e-1' }], [regent]), undefined)
})

test('coincident allies keep their positions across activity changes and leave the fight clear', () => {
  const self = { x: 5, z: 4 }
  const peers = Array.from({ length: 32 }, (_, i) => Object.freeze({ ...self, id: 'p-' + i }))
  const far = { id: 'away', x: 7, z: 10 }
  for (const axis of [null, 0, 1.3, -2.2]) {
    const party = stageParty(self, [...peers, far], axis)
    assert.equal(party.pop(), far)
    assert.deepEqual(party, stageParty(self, peers.toReversed(), axis).reverse())
    for (const p of party) {
      if (axis != null) {
        const side = (p.x - self.x) * Math.cos(axis) - (p.z - self.z) * Math.sin(axis)
        assert.ok(side < -2 || side > 4)
      }
      for (const q of party)
        if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 1.5)
    }
  }
})

test('first arrivals at the same point stand beyond the leader and clear the opening formation', () => {
  const self = { x: 0, z: 0 }
  const visitors = stageParty(self, [1, 2, 3].map(id => ({ ...self, id })))
  const allies = [1, 2, 3].map(i => stagePosition(self, homeYaw, i, false, false))
  for (const p of visitors) {
    const forward = -p.x * Math.sin(homeYaw) - p.z * Math.cos(homeYaw)
    assert.ok(forward > 2, 'visitor stands between the opening camera and the captain')
    for (const { x, z } of allies)
      assert.ok(Math.hypot(p.x - x, p.z - z) > 1.15, 'visitor intersects a party seat')
  }
})
