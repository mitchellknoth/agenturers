import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {initial,transition} from '../../match-server/rules.mjs'

const load=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)))
test('hosted checkpoint, undo and recovered win reconcile offline',()=>{
  const e=load('evidence.json'),inactive=load('inactive.json')
  const step=name=>e.journal.find(s=>s.step===name).data
  const ids=[...e.isolation.rehearsal,...e.isolation.study].map(b=>b.id)
  assert.equal(new Set(ids).size,5)
  const checkpoints=Object.values(step('quiet-cut').bookmarksSha256)
  const undo=Object.values(step('undo').undoSha256)
  assert.equal(new Set([...checkpoints,...undo]).size,4)
  assert.ok([...checkpoints,...undo].every(s=>/^[0-9a-f]{64}$/.test(s)))
  const restored=step('restored'), before=step('before-restore'), final=step('reconciled')
  assert.equal(restored.seq,step('quiet-cut').seq)
  assert.equal(restored.erasedMoves,final.seq-restored.seq)
  assert.deepEqual([restored.receipts,restored.outbox,restored.progress.badges],[[],[],[]])
  assert.equal(restored.progress.playerXp,0)
  assert.ok(restored.progress.copies.every(c=>c.xp===0))
  assert.equal(restored.recoveryMs,restored.verified-step('undo').started)
  const [row]=e.finalSql.MATCHES[0].rows
  const [owner,version,roster,pin,seq,state]=row
  assert.equal(owner,step('old-match').owner)
  assert.equal(version,step('old-match').version)
  assert.deepEqual(JSON.parse(roster),step('old-match').roster)
  let board=initial(JSON.parse(pin))
  for(const [index,[sequence,commandId,action]] of e.finalSql.MATCHES[1].rows.entries()){
    assert.equal(sequence,index+1)
    board=transition(board,action,commandId,JSON.parse(pin))
  }
  assert.equal(seq,19)
  assert.deepEqual(board,JSON.parse(state))
  assert.equal(board.boss,0)
  assert.deepEqual(before.receipts,final.receipts)
  assert.deepEqual(before.progress,final.progress)
  assert.equal(final.progress.playerXp,1)
  assert.equal(final.progress.badges.length,1)
  const outcome='match-'+step('old-match').matchId
  const copies=JSON.parse(roster)
  assert.deepEqual(final.receipts.map(r=>[r.outcomeId,r.awarded,JSON.parse(r.payload)]),
    [[outcome,1,{won:true,copies:[copies['copy-vaultback'],copies['copy-cinderlance']]}]])
  assert.deepEqual(e.finalSql.PASSPORTS[0].rows,final.receipts.map(r=>[r.outcomeId,r.awarded,r.payload]))
  assert.deepEqual(e.finalSql.PASSPORTS[2].rows.map(([id,def,xp])=>[id,xp]),[
    [copies['copy-giltwing'],0],[copies['copy-vaultback'],1],[copies['copy-cinderlance'],1]])
  assert.deepEqual(e.finalSql.MATCHES[2].rows.map(([id,delivered])=>[id,delivered]),[[outcome,1]])
  assert.ok(e.workflowInstances.every(w=>w.status==='complete'))
  assert.deepEqual(inactive.readback.retainedWorkerSchedules,[])
  assert.equal(inactive.readback.driverWorkflowAbsent,true)
  assert.equal(inactive.readback.driverWorkerAbsent,true)
})
