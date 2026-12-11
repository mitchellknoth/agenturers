import assert from 'node:assert/strict'
import test from 'node:test'
import { startNativeWorker } from './native-worker.mjs'
import { measure } from './c3-load.mjs'

test('mixed workload reconciles unique moves, retries, wins and losses under workerd',async t => {
  const worker=await startNativeWorker(t)
  const r=await measure({origin:worker.origin,matches:4,rate:4,waveSize:2,maxInFlight:4,
    region:'loopback',state:worker.stateDirectory})
  assert.equal(r.load.accepted,44)
  assert.equal(r.requests.command.count,44)
  for (const kind of ['create','retry','reconnect','background']) assert.equal(r.requests[kind].count,4)
  assert.equal(r.httpCount,76)
  assert.equal(r.completedMatches,4)
  assert.equal(r.reconciliationErrors,0)
  assert.equal(r.settlement.final.rewarded,2)
  assert.equal(r.settlement.final.unrewarded,2)
  assert.equal(r.settlement.final.pending,0)
  assert.equal(r.settlement.final.mismatches,0)
  if (r.settlement.afterLoad.pending) assert.ok(r.settlement.afterLoad.oldestPending.ageMs>=0)
  t.diagnostic(JSON.stringify({...r,outcomes:undefined}))
  assert.equal(r.acceptance.correct,true)
  assert.equal(r.costPerCompletedMatchUsd,null)
  assert.ok(!JSON.stringify(r).includes('__Host-agenturers'))
})
