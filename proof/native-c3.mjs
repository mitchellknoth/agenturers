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

test('a missed slot preserves the next legal move on the real room',async t=>{
  const worker=await startNativeWorker(t)
  const originalFetch=globalThis.fetch
  const conflicts=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const response=await originalFetch(url,options)
    if (url===worker.origin+'/matches' && options.method==='POST') {
      // Hold the creation response beyond the next same-room deadline.
      await new Promise(resolve=>setTimeout(resolve,650))
    }
    if (response.status===409) conflicts.push(await response.clone().json())
    return response
  })
  const r=await measure({origin:worker.origin,region:'loopback',matches:1,rate:4,
    waveSize:1,maxInFlight:1,settleMs:0})
  assert.ok(r.load.notStarted>=1)
  assert.deepEqual(conflicts,[])
  assert.ok(r.load.accepted>1)
  assert.equal(r.load.accepted+r.load.notStarted,11)
  assert.equal(r.completedMatches,0)
  assert.equal(r.requests.retry.count,1)
  assert.equal(r.requests.reconnect.count,1)
  assert.equal(r.acceptance.correct,false)
})

test('an unconfirmed move stops further dispatch to that room',async t=>{
  const worker=await startNativeWorker(t)
  const originalFetch=globalThis.fetch
  let sent=0
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const response=await originalFetch(url,options)
    if (url.endsWith('/commands')) {
      sent++
      assert.equal(response.status,200)
      await response.arrayBuffer()
      throw new Error('lost command response')
    }
    return response
  })
  const r=await measure({origin:worker.origin,region:'loopback',matches:1,rate:10,
    waveSize:1,maxInFlight:1,settleMs:0})
  assert.equal(sent,1)
  assert.equal(r.load.accepted,0)
  assert.ok(r.load.failureKinds['prior operation unconfirmed']>0)
  assert.equal(r.acceptance.correct,false)
})
