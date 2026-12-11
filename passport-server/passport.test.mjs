import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize } from './store.mjs'
const event = {version:1, encounterId:'hollow-meridian', outcomeId:'match-1', won:true, playedCopyIds:[]}
test('closed settlement schema rejects a caller-selected reward', () => {
  assert.throws(() => normalize({...event, playerXp:500}))
})

import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { PassportStore } from './store.mjs'
import { issueGuest, authenticateGuest } from './ingress.mjs'

function open(path=':memory:') {
  const db = new DatabaseSync(path)
  const store = new PassportStore({
    exec: (sql, ...args) => db.prepare(sql).all(...args),
    atomic(fn) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const value = fn()
        db.exec('COMMIT')
        return value
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    }
  })
  return {db, store}
}

test('server-generated bearer authenticates its own inventory only', async t => {
  const objects = new Map()
  const env = {PASSPORTS:{ getByName(id) {
    if (!objects.has(id)) objects.set(id,open())
    return objects.get(id).store
  }}}
  t.after(() => { for (const {db} of objects.values()) db.close() })
  const a = await issueGuest(env,['guard','guard'])
  const b = await issueGuest(env,['guard'])
  assert.equal(new Set(a.progress.copies.map(c => c.copyId)).size,2)
  assert.deepEqual((await authenticateGuest(env,a.credential)).progress,a.progress)
  assert.equal(await authenticateGuest(env,a.playerId),null)
  assert.equal(await authenticateGuest(env,b.playerId + '.' + a.credential.split('.')[1]),null)
  const record = objects.get(a.playerId).db.prepare('select * from player').get()
  assert.notEqual(record.digest,a.credential.split('.')[1])
  assert.throws(() => objects.get(a.playerId).store.settle({...event,playedCopyIds:[b.progress.copies[0].copyId]}),/unowned/)
})

test('rollback, restart, repeated delivery and independent replay preserve exact XP', t => {
  const dir = mkdtempSync('./.passport-test-')
  const path = dir+'/db'
  let {db,store} = open(path)
  t.after(() => { db.close(); rmSync(dir,{recursive:true}) })
  const initial = store.initialize('0'.repeat(64),['guard','guard'])
  const copy = initial.copies[0].copyId
  const win = {...event,playedCopyIds:[copy,copy]}
  const loss = {...win,outcomeId:'loss',won:false}
  assert.equal(store.settle(loss).awarded,0)
  assert.throws(() => store.settle({...loss,won:true}),/conflicting/)
  db.exec("CREATE TRIGGER interrupt BEFORE INSERT ON receipts BEGIN SELECT RAISE(ABORT,'interrupted'); END")
  assert.throws(() => store.settle(win),/interrupted/)
  assert.deepEqual(store.progress(),initial)
  db.exec('DROP TRIGGER interrupt')
  const receipt = store.settle(win)
  assert.equal(receipt.awarded,1)
  db.close()
  ;({db,store} = open(path))
  assert.deepEqual(store.settle(win),receipt)
  assert.equal(store.settle({...win,outcomeId:'next'}).awarded,0)
  assert.throws(() => store.settle({...win,playedCopyIds:[]}),/conflicting/)
  const final = store.progress()
  assert.equal(final.playerXp,1)
  assert.deepEqual(final.copies.map(c => c.xp),[1,0])
  assert.equal(final.badges[0].featuredCopyId,copy)
  assert.deepEqual(store.settle(loss),{outcomeId:'loss',awarded:0})
})

test('plain seal and bounded closed requests', t => {
  const {db, store} = open()
  t.after(() => db.close())
  assert.throws(() => store.settle(event),/unknown guest/)
  store.initialize('1'.repeat(64),['guard'])
  for (const change of [{won:1},{version:2},{encounterId:'other'},{outcomeId:'x'.repeat(81)},
    {playedCopyIds:Array(33).fill('x')},{playedCopyIds:[null]}]) {
    assert.throws(() => store.settle({...event,...change}),/invalid/)
  }
  store.settle(event)
  assert.equal(store.progress().badges[0].featuredCopyId,null)
  assert.equal(store.progress().copies[0].xp,0)
})

test('beta expiry is absolute and only the real credential can start legacy grace', t => {
  const {db,store} = open()
  t.after(()=>db.close())
  const digest = 'a'.repeat(64)
  const progress = store.initialize(digest,['starter'],120)
  assert.deepEqual(store.authenticate(digest,119,30),progress)
  assert.equal(store.authenticate(digest,120,30),null)
  assert.equal(store.authenticate(digest,121,30),null)
  db.exec('DELETE FROM guest_session') // storage shape before beta session control
  assert.equal(store.authenticate('b'.repeat(64),200,30),null)
  assert.deepEqual(db.prepare('SELECT * FROM guest_session').all(),[])
  assert.deepEqual(store.authenticate(digest,210,30),progress)
  assert.deepEqual(store.authenticate(digest,239,30),progress)
  assert.equal(store.authenticate(digest,240,30),null)
})
