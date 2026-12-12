import assert from 'node:assert/strict'
import test from 'node:test'
import { crossings, nearestPass } from './crossings.mjs'
import { firstContact } from './encounters.mjs'
import { encounter } from './replay.mjs'

const start = { x: 20, z: 0, hp: 50 }, end = { x: 32, z: 0 }
const hunt = {id:'e-43', x:64, z:0, hp:150}
const enemy = (z, id='e-24') => ({id, hp:50, x:26, z})
const plan = (enemies, goal=hunt) => crossings(start,{},10,[goal],enemies)?.[goal.id]

test('one stride distinguishes contact, thin clearance, an open lane and no alternative', () => {
  for (const [z,kind] of [[3.5,'contact'],[3.51,'close'],[4,'close']]) {
    const e = enemy(z)
    const route = plan([e])
    assert.equal(route.kind,kind)
    assert.equal(route.foe,e.id)
    assert.deepEqual(route.direct,end)
    assert.ok(route.alternative.x > start.x && route.alternative.z < 0)
    assert.equal(firstContact(start,route.alternative,[e],4),null)
  }
  assert.equal(plan([enemy(4.01)]),undefined)
  assert.equal(plan([{...enemy(0),hp:0}]),undefined)
  assert.equal(plan([{...enemy(0),x:20}]).alternative,null)
  assert.equal(plan([enemy(0),{...hunt,inRange:true}]),undefined)
  assert.equal(plan([enemy(0)],{...hunt,hp:0}),undefined)
  for (const [hero,mode] of [[{...start,hp:0},{}],[start,null],[start,{battle:{target:hunt.id}}]]) {
    assert.equal(crossings(hero,mode,10,[hunt],[enemy(0)]),undefined)
  }
  const near = plan([enemy(3.51)],{...hunt,x:36})
  assert.equal(near.direct.x,27) // stop reach minus one from home
  assert.equal(crossings({x:0,z:0,hp:1},{},10,[{...hunt,x:11}],[{...enemy(0),x:1}]),undefined)
})

test('nearest pass uses the interior of the accepted segment and unrounded distance', () => {
  const pass = (...foes) => nearestPass(start,end,foes)
  assert.deepEqual(pass(enemy(6)),{id:'e-24',distance:6})
  assert.equal(pass(enemy(6.001),enemy(3.5),{...enemy(4),x:20},{...enemy(4),x:32}),undefined)
  assert.deepEqual(pass(enemy(5.72,'e-1'),enemy(5.71,'e-2')),{id:'e-2',distance:5.7})
  assert.deepEqual(pass(enemy(5,'e-2'),enemy(5,'e-1')),{id:'e-1',distance:5})
  assert.equal(nearestPass(start,start,[enemy(5)]),undefined)
  assert.equal(nearestPass({x:-5,z:0},{x:5,z:0},[{...enemy(5),x:0}]),undefined)
  assert.equal(pass({...enemy(5),hp:0}),undefined)
})

test('only accepted travel describes a pass, and encounters have priority', () => {
  const e = {action:'move',before:{...start,xp:0},after:{...end,hp:50,xp:0},pass:{id:'e-24',distance:5.7}}
  const summary = entry => encounter({id:'cap',name:'Hero',role:'warden'},entry).summary
  assert.equal(summary(e),'Travel · 12 m · Passed Golem 25 at 5.7 m')
  assert.equal(summary({...e,pass:undefined}),'Travel · 12 m')
  assert.equal(summary({...e,battle:{target:'e-43'}}),'Travel · 12 m · Encounter Kiln Regent')
  assert.doesNotMatch(summary({...e,action:'flee'}),/Passed/)
  assert.doesNotMatch(summary({...e,action:'rest',before:{...start,hp:0}}),/Passed/)
})
