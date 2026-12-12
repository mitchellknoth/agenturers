import assert from 'node:assert/strict'
import test from 'node:test'
import { roadChoice, sameRoadChoice } from './road-choice.mjs'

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
