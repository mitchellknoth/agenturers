import assert from 'node:assert/strict'
import test from 'node:test'
import { roadChoice, sameRoadChoice, roadGestures } from './road-choice.mjs'

const id = 'e-43'
const state = {
  self:{id:'captain',rev:24,hp:74,xp:125,kills:5}, actions:['move'], party:[{name:'Watchtower',role:'warden'}],
  hunts:[{id,hp:120,name:'Kiln Regent'}], enemies:[{id:'e-24',name:'Golem 25',level:1,hp:24,x:16,z:16}],
  tactics:{xpToLevel:25,crossings:{[id]:{foe:'e-24',kind:'contact',direct:{x:16,z:17},alternative:{x:11,z:20}}}}
}

test('one-step review pins the save, formation, XP and both routes', () => {
  const opened = roadChoice(state,id)
  assert.equal(opened.baseXp,25)
  assert.equal(opened.needed,25)
  for (const change of [
    s => s.self.id='other', s => s.self.rev++, s => s.self.hp--, s=>s.self.xp++,
    s => s.party[0].controlled=true, s => s.enemies[0].hp--,
    s => s.tactics.crossings[id].alternative=null, s=>s.tactics.crossings[id].direct.z++,
    s => s.hunts[0].hp=0, s=>s.battle={target:'e-24'}, s => delete s.tactics.crossings
  ]) {
    const fresh = structuredClone(state)
    change(fresh)
    assert.equal(sameRoadChoice(opened,fresh,id),false)
  }
  const orbit = structuredClone(state)
  orbit.enemies[0].x += .1
  assert.ok(sameRoadChoice(opened,orbit,id))
})

test('thin clearance, no alternate, unknown foe and guardian rewards', () => {
  const s = structuredClone(state)
  s.tactics.crossings[id].kind='close'
  s.tactics.crossings[id].alternative=null
  s.hunts.push({id:'e-24',hp:24,name:'Another guardian'})
  const choice = roadChoice(s,id)
  assert.equal(choice.kind,'close')
  assert.equal(choice.alternative,null)
  assert.equal(choice.baseXp,null)
  s.enemies=[]
  assert.equal(roadChoice(s,id),undefined)
})

test('a queued second road tap cannot start field or hunt travel after a slow frame', (t) => {
  // Times from an emulated 390px phone. The 233 ms double tap reached the
  // handler 664 ms after dismissal under software rendering.
  const now = t.mock.method(performance, 'now', () => 12872)
  const { transition, repeated } = roadGestures()
  const point = { clientX: 195, clientY: 519, detail: 1, pointerId: 4, timeStamp: 12859 }
  transition(point)
  now.mock.mockImplementation(() => 13536)
  const second = { ...point, pointerId: 5, timeStamp: 13092 }
  for (const type of ['pointerdown', 'pointerup', 'click'])
    assert.equal(repeated({ ...second, type }), true, type)
  assert.equal(repeated({ ...point, type: 'pointerdown', timeStamp: 13536 }), false)
  assert.equal(repeated({ ...point, type: 'pointerup', timeStamp: 13536 }), false)
})

test('cancellation, keyboard activation and a different location remain intentional', () => {
  const { transition, repeated } = roadGestures()
  const point = { clientX: 160, clientY: 458, detail: 1, pointerId: 2, timeStamp: performance.now() }
  transition(point)
  assert.ok(repeated({ ...point, type: 'pointerdown' }))
  assert.ok(repeated({ ...point, type: 'pointercancel' }))
  assert.equal(repeated({ ...point, type: 'click' }), false)
  assert.equal(repeated({ ...point, type: 'pointerdown', clientX: 200 }), false)
  assert.equal(repeated({ ...point, type: 'pointerup', clientX: 200 }), false)
  transition(point)
  assert.ok(repeated({ ...point, type: 'pointerdown' }))
  assert.ok(repeated({ ...point, type: 'pointerup' }))
  assert.equal(repeated({ ...point, type: 'click', detail: 0 }), false)
  assert.ok(repeated({ ...point, type: 'click', pointerId: undefined }))
  assert.equal(repeated({ type: 'keydown' }), false)
  assert.equal(repeated({ ...point, type: 'pointerdown' }), false)
})

test('an interrupted story carries only the remaining time from the previous tap', (t) => {
  t.mock.method(performance, 'now', () => 9070)
  const { transition, repeated } = roadGestures()
  const point = { clientX: 297, clientY: 788, detail: 1, pointerId: 3, timeStamp: 9010 }
  transition(point, point.timeStamp)
  assert.ok(repeated({ ...point, type: 'pointerdown', timeStamp: 9195 }))
  assert.ok(repeated({ ...point, type: 'pointerup', timeStamp: 9210 }))
  assert.ok(repeated({ ...point, type: 'click', timeStamp: 9210 }))
  assert.equal(repeated({ ...point, type: 'pointerdown', timeStamp: 9460 }), false)
})
