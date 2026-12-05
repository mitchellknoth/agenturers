import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { PassportStore } from '../passport-server/store.mjs'
import { issueGuest } from '../passport-server/ingress.mjs'
import { createLoadoutService } from '../entitlements/index.mjs'
import { initial,transition } from './rules.mjs'
import { Match } from './match.mjs'
import { handle,definitions } from './ingress.mjs'

function database(t) {
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  return {
    exec:(sql,...args)=>db.prepare(sql).all(...args),
    atomic(fn){
      db.exec('BEGIN')
      try {const value=fn();db.exec('COMMIT');return value}
      catch(err){db.exec('ROLLBACK');throw err}
    }
  }
}
function namespace(make){
  const map=new Map()
  return {getByName(id){if(!map.has(id))map.set(id,make());return map.get(id)}}
}
test('authenticated HTTP play settles actual Passport copies and retries safely',async t=>{
  const env={PASSPORTS:namespace(()=>new PassportStore(database(t))),MATCHES:namespace(()=>{
    const db=database(t)
    return new Match(db.exec,db.atomic)
  })}
  const guest=await issueGuest(env,definitions)
  const other=await issueGuest(env,definitions)
  const call=(path,method='GET',body,credential=guest.credential)=>handle(new Request('https://game.test'+path,{
    method,body,headers:{authorization:'Bearer '+credential,'x-owner':guest.playerId}}),env)
  assert.equal((await call('/matches','POST',undefined,'fake')).status,401)
  assert.equal((await call('/matches','POST','x'.repeat(4097))).status,413)
  const start=await (await call('/matches','POST')).json()
  assert.equal(start.seq,0)
  const path='/matches/'+start.matchId
  assert.equal((await call(path,'GET',undefined,other.credential)).status,403)
  const actions=['mark','strike','end','guard','strike','end','guard','strike','end','mark','strike']
  for(const [expectedSeq,action] of actions.entries()){
    const result=await call(path+'/commands','POST',JSON.stringify({action,expectedSeq,commandId:'a'+expectedSeq}))
    assert.equal(result.status,200)
  }
  assert.deepEqual((await (await call(path+'?after=9')).json()).events.map(x=>x.action),['mark','strike'])
  const room=env.MATCHES.getByName(start.matchId)
  const [event]=room.pending()
  const passport=env.PASSPORTS.getByName(event.owner)
  const receipt=passport.settle(event.body)
  assert.deepEqual(passport.settle(event.body),receipt)
  assert.equal(passport.progress().playerXp,1)
  assert.deepEqual(passport.progress().copies.map(c=>c.xp),[1,1,1])
  room.ack(receipt.outcomeId)
  assert.deepEqual(room.pending(),[])
})
test('pinned Guild loaner contributes once, casual contributes zero', async()=>{
  for (const [mode,bonus] of [['guild',2],['casual',0]]){
    const pin=await createLoadoutService().pin({matchId:'m',playerId:'p',agentId:'a',revision:'v',mode,now:1})
    let state=transition(initial(pin),'guard','one',pin)
    assert.equal(state.shield,5+bonus)
    state=transition(state,'end','two',pin)
    assert.equal(transition(state,'guard','three',pin).shield,5)
  }
})
