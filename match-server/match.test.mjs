import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { Match } from './match.mjs'

function fixture(t) {
  const dir = mkdtempSync('./.match-test-')
  let db, match
  function open() {
    db = new DatabaseSync(dir + '/state.db')
    match = new Match((sql, ...args) => db.prepare(sql).all(...args), fn => {
      db.exec('BEGIN IMMEDIATE')
      try { const result = fn(); db.exec('COMMIT'); return result }
      catch (err) { db.exec('ROLLBACK'); throw err }
    })
  }
  open()
  t.after(() => { db.close(); rmSync(dir, { recursive:true }) })
  match.create('quest','alice',{'copy-giltwing':'owned-g','copy-vaultback':'owned-v','copy-cinderlance':'owned-c'})
  return { get m(){return match}, restart(){db.close(); open()} }
}
const cmd=(seq,action='end')=>({commandId:'command-'+seq, expectedSeq:seq, action})
test('another principal cannot act or reconnect', t=>{
  const {m}=fixture(t)
  assert.equal(m.command('bob',cmd(0)).status,403)
  assert.equal(m.read('bob',0).status,403)
  assert.equal(m.read('alice',0).seq,0)
})
test('duplicate after reopening returns original receipt',t=>{
  const f=fixture(t), first=f.m.command('alice',cmd(0))
  assert.equal(first.seq,1)
  f.restart()
  assert.deepEqual(f.m.command('alice',cmd(0)),first)
  assert.equal(f.m.command('alice',cmd(0,'mark')).status,409)
})
test('stale sequence and injected fields leave replay intact',t=>{
  const {m}=fixture(t)
  m.command('alice',cmd(0))
  assert.equal(m.command('alice',{...cmd(0),commandId:'another'}).status,409)
  assert.equal(m.command('alice',{...cmd(1),won:true}).status,400)
  assert.equal(m.read('alice',0).events.length,1)
})
test('lost reply after commit recovers using same id',t=>{
  const f=fixture(t)
  assert.throws(()=>{f.m.command('alice',cmd(0)); throw Error('transport closed')})
  f.restart()
  assert.equal(f.m.command('alice',cmd(0)).seq,1)
  assert.equal(f.m.read('alice',1).events.length,0)
})
test('winning replay produces one durable terminal event',t=>{
  const f=fixture(t)
  const actions=['mark','strike','end','guard','strike','end','guard','strike','end','mark','strike']
  actions.forEach((a,i)=>assert.equal(f.m.command('alice',cmd(i,a)).seq,i+1))
  f.restart()
  assert.equal(f.m.command('alice',cmd(10,'strike')).seq,11)
  assert.equal(f.m.command('alice',cmd(11)).status,409)
  const [event]=f.m.pending()
  assert.equal(f.m.pending().length,1)
  assert.equal(event.body.won,true)
  assert.deepEqual(event.body.playedCopyIds,['owned-g','owned-c','owned-v'])
  f.m.ack(event.body.outcomeId)
  assert.deepEqual(f.m.pending(),[])
})
