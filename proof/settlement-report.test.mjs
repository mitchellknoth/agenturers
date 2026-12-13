import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { Match } from '../match-server/match.mjs'
import { settlementReport, visitObjects } from './settlement-report.mjs'

test('operator report joins only safe fields and finds the oldest pending room', t => {
  const state = mkdtempSync(join(tmpdir(), 'settlement-report-'))
  t.after(() => rmSync(state,{recursive:true,force:true}))
  const ids = [1,2,3,4].map(n => 'match-00000000-0000-4000-8000-00000000000'+n)
  function database(type, n) {
    const dir = join(state,'v3/do/agenturers-match-local-'+type)
    mkdirSync(dir,{recursive:true})
    return new DatabaseSync(join(dir,n.toString().padStart(64,'0')+'.sqlite'))
  }
  function outbox(n, delivered, committedAt) {
    const db = database('MatchRoom', n)
    try {
      db.exec('CREATE TABLE outbox(id TEXT, payload TEXT, delivered INTEGER'+
        (committedAt === null ? '' : ', committedAt INTEGER')+')')
      const args = [ids[n-1],'guest-secret and recipe text',delivered]
      if (committedAt !== null) args.push(committedAt)
      db.prepare('INSERT INTO outbox VALUES ('+args.map(() => '?').join(',')+')').run(...args)
    } finally { db.close() }
  }
  outbox(1,1,100)
  outbox(2,0,900)
  outbox(3,0,200)
  const db = database('Passport',1)
  db.exec('CREATE TABLE receipts(outcomeId TEXT, payload TEXT, awarded INTEGER)')
  db.prepare('INSERT INTO receipts VALUES (?,?,?)').run(ids[0],'private recipe',1)
  db.close()
  assert.deepEqual(settlementReport(state,ids[0],1000), {
    pendingCount:2, unknownAgeOutcomeIds:[],
    oldestPending:{outcomeId:ids[2],committedAt:200,ageMs:800},
    trace:{outcomeId:ids[0],outbox:{committedAt:100,acknowledged:true},receipts:[{awarded:1}]}
  })
  const script = fileURLToPath(new URL('./settlement-report.mjs',import.meta.url))
  const invoke = id => spawnSync(process.execPath,[script,state,id],{encoding:'utf8'})
  const result = invoke(ids[0])
  assert.equal(result.status,0)
  assert.deepEqual(JSON.parse(result.stdout).trace,settlementReport(state,ids[0]).trace)
  assert.doesNotMatch(result.stdout+result.stderr,/guest-secret|recipe/)
  const invalid = invoke('guest-secret')
  assert.equal(invalid.status,1)
  assert.doesNotMatch(invalid.stdout+invalid.stderr,/guest-secret/)
  outbox(4,0,null)
  const legacy = settlementReport(state,ids[3],1000)
  assert.equal(legacy.pendingCount,3)
  assert.deepEqual(legacy.unknownAgeOutcomeIds,[ids[3]])
  assert.deepEqual(legacy.trace,{outcomeId:ids[3],outbox:{committedAt:null,acknowledged:false},receipts:[]})
  assert.equal(legacy.oldestPending,null)
})

test('the read-only observer bounds lock waits and surfaces persistent contention', t => {
  const state = mkdtempSync(join(tmpdir(),'settlement-busy-'))
  t.after(() => rmSync(state,{recursive:true,force:true}))
  const dir = join(state,'v3/do/agenturers-match-local-MatchRoom')
  mkdirSync(dir,{recursive:true})
  const writer = new DatabaseSync(join(dir,'0'.repeat(64)+'.sqlite'))
  try {
    writer.exec('CREATE TABLE outbox(id TEXT, delivered INTEGER); BEGIN EXCLUSIVE')
    assert.throws(() => settlementReport(state), {code:'ERR_SQLITE_ERROR',errcode:5})
    writer.exec('ROLLBACK')
    visitObjects(state,'MatchRoom',db => {
      const {timeout} = db.prepare('PRAGMA busy_timeout').get()
      assert.ok(timeout > 0 && timeout <= 1000, 'expected a bounded SQLite busy wait')
      assert.throws(() => db.exec('DELETE FROM outbox'), {code:'ERR_SQLITE_ERROR',errcode:8})
    })
    assert.equal(settlementReport(state).pendingCount,0)
  } finally { writer.close() }
})

test('opening a pre-B4 Match preserves existing outbox rows with unknown commit time', () => {
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE outbox(id TEXT PRIMARY KEY,payload TEXT NOT NULL,delivered INTEGER NOT NULL DEFAULT 0)')
    db.prepare('INSERT INTO outbox(id,payload) VALUES (?,?)').run('legacy',JSON.stringify({owner:'old'}))
    const exec = (query,...args) => db.prepare(query).all(...args)
    const open = () => new Match(exec, fn => {
      db.exec('BEGIN')
      try { const value = fn(); db.exec('COMMIT'); return value }
      catch (error) { db.exec('ROLLBACK'); throw error }
    })
    open()
    const reopened = open()
    assert.deepEqual(reopened.pending(),[{owner:'old'}])
    assert.equal(exec('SELECT committedAt FROM outbox')[0].committedAt,null)
  } finally { db.close() }
})
