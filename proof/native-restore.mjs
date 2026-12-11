import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {cp, mkdir, mkdtemp, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import test from 'node:test'
import {setTimeout as delay} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'
import {combatApproval} from '../client/portable/combat-v1.mjs'
import {previewTemplate} from '../client/portable/index.mjs'
import * as currentRules from '../match-server/rules.mjs'
import {startNativeWorker} from './native-worker.mjs'
import {settlementReport, visitObjects} from './settlement-report.mjs'

async function materialize(dir, revision, paths) {
  await mkdir(dir)
  const archive = execFileSync('git',['archive',revision,...paths])
  execFileSync('tar',['-x','-C',dir],{input:archive})
  return join(dir,'match-server/wrangler.jsonc')
}

function replay(snapshot, rules) {
  assert.equal(snapshot.version, 'hollow-meridian-v1')
  assert.equal(snapshot.events.length, snapshot.seq)
  let state = rules.initial(snapshot.pin)
  for (const [index, event] of snapshot.events.entries()) {
    assert.equal(event.seq, index+1)
    state = rules.transition(state,event.action,'step-'+index,snapshot.pin)
  }
  assert.deepEqual(state,snapshot.state)
}

function pinnedRoster(state, matchId) {
  const rows = []
  visitObjects(state,'MatchRoom',db => {
    rows.push(...db.prepare('SELECT roster FROM match_state WHERE id=?').all(matchId))
  })
  assert.equal(rows.length,1)
  return JSON.parse(rows[0].roster)
}

async function checkOutcome(state, matchId, won, copies) {
  const id = 'match-'+matchId
  const deadline = Date.now()+25_000
  let trace
  do {
    trace = settlementReport(state,id).trace
    if (trace.outbox?.acknowledged) break
    await delay(100)
  } while (Date.now()<deadline)
  assert.equal(trace.outbox?.acknowledged,true)
  assert.deepEqual(trace.receipts,[{awarded:Number(won)}])
  const payloads = []
  visitObjects(state,'Passport',db => {
    const rows = db.prepare('SELECT payload FROM receipts WHERE outcomeId=?').all(id)
    if (rows.length) {
      for (const copyId of copies) assert.ok(db.prepare('SELECT copyId FROM copies WHERE copyId=?').get(copyId))
      payloads.push(...rows)
    }
  })
  assert.equal(payloads.length,1)
  assert.deepEqual(JSON.parse(payloads[0].payload),{won,copies})
}

test('roll back application code and restore a consistent Match and Passport checkpoint', {timeout:110_000}, async t => {
  const scratch = await mkdtemp(join(tmpdir(),'agenturers-c4-'))
  let worker
  t.after(async () => {
    try { await worker?.stop() }
    finally { await rm(scratch,{recursive:true,force:true}) }
  })
  const prior = join(scratch,'previous')
  const serverPaths = ['match-server','passport-server','entitlements']
  const oldConfig = await materialize(prior,'44a07b41a365620962bacebafebb63fbfdd2daab',serverPaths)
  const c1Config = await materialize(join(scratch,'c1'),'f77a82538b3bf6d71e07f5bd7e4076dd5c520392',
    [...serverPaths,'client/portable'])
  const newConfig = resolve('match-server/wrangler.jsonc')
  const oldRules = await import(pathToFileURL(join(prior,'match-server/rules.mjs')))
  worker = await startNativeWorker(t,undefined,oldConfig)

  async function guest() {
    const r = await worker.request('/guest','POST')
    assert.equal(r.status,201)
    return r.headers.get('set-cookie').split(';')[0]
  }
  async function call(cookie,path,method='GET',body,expected=200) {
    const r = await worker.request(path,method,body,cookie)
    assert.equal(r.status,expected,method+' '+path)
    return r.json()
  }
  const move = (cookie,path,seq,action) => call(cookie,path+'/commands','POST',
    {commandId:'step-'+seq,expectedSeq:seq,action})
  const passport = async cookie => (await call(cookie,'/passport')).progress

  const starter = await guest()
  const baseline = await passport(starter)
  const match = await call(starter,'/matches','POST')
  const path = '/matches/'+match.matchId
  const roster = Object.fromEntries(baseline.copies.map(c => ['copy-'+c.definitionId,c.copyId]))
  assert.deepEqual(pinnedRoster(worker.stateDirectory,match.matchId),roster)
  const first = await move(starter,path,0,'guard')
  const beforeUpgrade = await call(starter,path)
  replay(beforeUpgrade,oldRules)

  const {card} = await previewTemplate({format:'paste',text:'Group notes.',summary:'Guard the party.'})
  const approval = combatApproval(card)
  await call(starter,'/cards','POST',approval,404)
  await worker.restart({config:c1Config})
  assert.deepEqual(await call(starter,path),beforeUpgrade)
  assert.deepEqual(await move(starter,path,0,'guard'),first)
  await move(starter,path,1,'strike')
  const beforeRollback = await call(starter,path)

  const owner = await guest()
  const owned = await call(owner,'/cards','POST',approval)
  const imported = await call(owner,'/matches','POST',{copyId:owned.copyId,combatRevision:owned.combatRevision})
  const importedPath = '/matches/'+imported.matchId
  assert.equal(imported.card.copyId,owned.copyId)
  assert.equal(imported.card.revision,card.revision)
  assert.equal(imported.card.combatRevision,owned.combatRevision)
  assert.equal(imported.card.primaryClass,approval.primaryClass)
  assert.equal(imported.card.rulesVersion,approval.rulesVersion)
  const actions = [...Array.from({length:6},()=>['guard','strike','end']).flat(),'strike']
  const importedFirst = await move(owner,importedPath,0,actions[0])
  const c1Snapshot = await call(owner,importedPath)
  await worker.restart({config:newConfig})
  assert.deepEqual(await call(owner,importedPath),c1Snapshot)
  assert.deepEqual(await move(owner,importedPath,0,actions[0]),importedFirst)
  const second = await move(owner,importedPath,1,actions[1])
  const latestSnapshot = await call(owner,importedPath)
  await worker.restart({config:c1Config})
  assert.deepEqual(await call(owner,importedPath),latestSnapshot)
  assert.deepEqual(await move(owner,importedPath,1,actions[1]),second)
  for (let seq=2;seq<actions.length;seq++) await move(owner,importedPath,seq,actions[seq])
  const win = await call(owner,importedPath)
  assert.equal(win.state.boss,0)
  replay(win,currentRules)
  const inventory = await passport(owner)
  const strikeId = inventory.copies.find(c=>c.definitionId==='cinderlance').copyId
  async function checkWin() {
    await checkOutcome(worker.stateDirectory,imported.matchId,true,[owned.copyId,strikeId])
    const progress = await passport(owner)
    assert.equal(progress.playerXp,1)
    assert.deepEqual(progress.badges,[{id:'hollow-meridian',outcomeId:'match-'+imported.matchId,featuredCopyId:owned.copyId}])
    assert.equal(progress.copies.length,4)
    for (const c of progress.copies) assert.equal(c.xp,Number([owned.copyId,strikeId].includes(c.copyId)))
  }
  await checkWin()

  await worker.restart({config:oldConfig})
  await call(owner,'/cards','POST',approval,404)
  // B4 preserves the stored row but cannot serve the imported-card read contract.
  assert.equal(Object.hasOwn(await call(owner,importedPath),'card'),false)
  assert.deepEqual(await call(starter,path),beforeRollback)
  assert.deepEqual(pinnedRoster(worker.stateDirectory,match.matchId),roster)
  await move(starter,path,2,'end')
  const atCut = await call(starter,path)
  replay(atCut,oldRules)
  assert.equal(atCut.state.turn,2)
  await worker.stop()
  const checkpoint = join(scratch,'checkpoint')
  await cp(worker.stateDirectory,checkpoint,{recursive:true,errorOnExist:true,force:false})

  // Advance the original volume past the cut, so a restart alone cannot satisfy restore.
  await worker.restart({config:newConfig})
  async function finishLoss() {
    await move(starter,path,3,'end')
    const receipt = await move(starter,path,4,'end')
    assert.deepEqual(await move(starter,path,4,'end'),receipt)
    const loss = await call(starter,path)
    assert.equal(loss.state.hp,0)
    replay(loss,oldRules)
    replay(loss,currentRules)
    await checkOutcome(worker.stateDirectory,match.matchId,false,[roster['copy-vaultback'],roster['copy-cinderlance']])
    assert.deepEqual(await passport(starter),baseline)
    return loss
  }
  const afterCut = await finishLoss()
  await worker.stop()
  // A mismatched cut has a loss receipt from the future with no terminal Match outbox.
  const mixed = join(scratch,'mixed')
  const namespace = (root,type) => join(root,'v3','do','agenturers-match-local-'+type)
  await mkdir(join(mixed,'v3','do'),{recursive:true})
  await cp(namespace(checkpoint,'MatchRoom'),namespace(mixed,'MatchRoom'),{recursive:true})
  await cp(namespace(worker.stateDirectory,'Passport'),namespace(mixed,'Passport'),{recursive:true})
  const orphan = settlementReport(mixed,'match-'+match.matchId).trace
  assert.equal(orphan.outbox,null)
  assert.deepEqual(orphan.receipts,[{awarded:0}])

  const restored = join(scratch,'restored')
  await cp(checkpoint,restored,{recursive:true,errorOnExist:true,force:false})
  await worker.restart({config:newConfig,stateDirectory:restored})
  assert.equal(worker.stateDirectory,restored)
  assert.deepEqual(await call(starter,path),atCut)
  assert.deepEqual(settlementReport(restored,'match-'+match.matchId).trace.receipts,[])
  assert.equal(settlementReport(restored,'match-'+match.matchId).trace.outbox,null)
  assert.deepEqual(pinnedRoster(restored,match.matchId),roster)
  assert.deepEqual(await call(owner,importedPath),win)
  assert.deepEqual(await call(owner,'/cards','POST',approval),owned)
  await checkWin()
  await call(owner,path,'GET',undefined,403)
  await call(owner,path+'/commands','POST',{commandId:'wrong-seat',expectedSeq:3,action:'end'},403)
  assert.deepEqual(await call(starter,path),atCut)
  assert.deepEqual(await finishLoss(),afterCut)
  await checkWin()
  assert.equal(settlementReport(restored).pendingCount,0)
  t.diagnostic('Older match resumed at sequence 2 on rollback and sequence 3 after restore. Win and loss reconciled with one receipt each, exact copy XP, and zero pending settlements.')
})
