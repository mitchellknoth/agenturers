import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { startNativeWorker } from './native-worker.mjs'
import { settlementReport } from './settlement-report.mjs'

async function until(check, description, timeout) {
  const deadline = Date.now()+timeout
  do {
    if (await check()) return
    await delay(100)
  } while (Date.now() < deadline)
  assert.fail(description)
}

async function verifySettlement(t, worker, phase) {
  const guest = await worker.request('/guest','POST')
  assert.equal(guest.status, 201)
  const cookie = guest.headers.get('set-cookie').split(';')[0]
  const {playerId,progress:initial} = await guest.json()
  async function json(path, method, input) {
    const response = await worker.request(path, method, input, cookie)
    assert.equal(response.status, 200, path)
    return response.json()
  }
  const {matchId} = await json('/matches','POST')
  const path = '/matches/'+matchId
  const outcomeId = 'match-'+matchId
  const pending = () => json('/proof/pending/'+matchId)
  const inspect = () => json('/proof/inspect/'+playerId)
  async function control(operation) {
    const response = await worker.request('/proof/'+operation+'/'+playerId, 'POST')
    assert.equal(response.status, 204)
  }
  await control(phase)
  // Six defended turns leave Giltwing unplayed and the boss on two HP.
  let seq = 0
  function move(action) {
    const expectedSeq = seq++
    return json(path+'/commands','POST',{action, expectedSeq, commandId:'move-'+seq})
  }
  for (let turn=0; turn<6; turn++) {
    for (const action of ['guard','strike','end']) await move(action)
  }
  const receipts = [{outcomeId,awarded:1}]
  const playedIds = ['vaultback','cinderlance'].map(definition =>
    initial.copies.find(copy => copy.definitionId === definition).copyId)
  const rewarded = {
    playerXp:1, copies:initial.copies.map(copy => ({
      ...copy, xp:playedIds.includes(copy.copyId) ? 1 : 0
    })),
    badges:[{id:'hollow-meridian', outcomeId, featuredCopyId:playedIds[0]}]
  }
  let committedAt
  try {
    // Delivery cannot finish until release, regardless of when the alarm fires.
    const receipt = await Promise.race([move('strike'), delay(15_000, null, {ref:false})])
    assert.deepEqual(receipt, {status:200, seq:19, commandId:'move-19'},
      'terminal command returns while settlement is gated')
    await until(async () => (await inspect()).held, 'alarm reached the armed Passport fault', 20_000)
    const board = await json(path)
    assert.equal(board.seq, 19)
    assert.equal(board.state.boss, 0)
    assert.deepEqual(await pending(), [outcomeId])
    const credited = phase === 'after-credit'
    assert.deepEqual((await inspect()).receipts, credited ? receipts : [])
    assert.deepEqual((await json('/passport')).progress, credited ? rewarded : initial)
    const report = settlementReport(worker.stateDirectory,outcomeId)
    committedAt = report.trace.outbox.committedAt
    assert.ok(Number.isSafeInteger(committedAt) && committedAt > 0)
    assert.equal(report.trace.outbox.acknowledged,false)
    assert.deepEqual(report.trace.receipts,credited ? [{awarded:1}] : [])
    assert.ok(report.oldestPending.committedAt <= committedAt)
    t.diagnostic('B3 held '+phase+' '+JSON.stringify(report))
  } finally {
    await control('release')
  }
  await until(async () => (await pending()).length === 0, 'real alarm retried and acknowledged the outcome', 85_000)
  const recovered = await inspect()
  assert.ok(recovered.attempts >= 2, 'Passport received the redelivered RPC')
  assert.deepEqual(recovered.receipts, receipts)
  assert.deepEqual((await json('/passport')).progress, rewarded)
  const report = settlementReport(worker.stateDirectory,outcomeId)
  assert.deepEqual(report.trace,{outcomeId,outbox:{committedAt,acknowledged:true},receipts:[{awarded:1}]})
  t.diagnostic('B3 recovered '+phase+' after redelivery, exact rewards verified '+JSON.stringify(report.trace))
}

test('native reward settlement', {concurrency:true, timeout:140_000}, async t => {
  const worker = await startNativeWorker(t, 'proof/settlement-worker.mjs')
  await Promise.all(['before-credit','after-credit'].map(phase =>
    t.test('real alarm recovers delivery interrupted '+phase, t => verifySettlement(t, worker, phase))))
})
