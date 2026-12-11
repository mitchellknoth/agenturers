import assert from 'node:assert/strict'
import test from 'node:test'
import { dispatchSummary,measure,plan } from './c3-load.mjs'
import { summarizeEvidence } from './c3-settlement.mjs'
import { costPerCompletion,validateManifest } from './c3-audit.mjs'

test('C3 envelopes bound HTTP traffic and reject external targets before I/O',async()=>{
  const config={matches:20,rate:11,waveSize:4,maxInFlight:8}
  assert.equal(plan(config).offerSeconds,20)
  assert.equal(plan(config).maxWorkerRequests,380)
  assert.equal(plan({...config,background:false}).maxWorkerRequests,360)
  await assert.rejects(measure({...config,origin:'https://example.org',region:'test'}),/dedicated/)
  assert.throws(()=>plan({...config,matches:0}))
  assert.equal(costPerCompletion(undefined,2),null)
  assert.equal(costPerCompletion(0.20,4),0.05)
  assert.throws(()=>validateManifest({origin:'https://example.org',outcomes:[]}))
})

test('storage reconciliation detects missing and duplicate receipts and ranks pending commits',()=>{
  const outcomes=['a','b','c'].map(matchId=>({matchId,expectedAward:matchId==='b'?0:1}))
  const records=new Map([
    ['match-a',{outbox:[{delivered:0,committedAt:20}],receipts:[]}],
    ['match-b',{outbox:[{delivered:0,committedAt:10}],receipts:[0]}],
    ['match-c',{outbox:[{delivered:1,committedAt:5}],receipts:[1,1]}]
  ])
  assert.deepEqual(summarizeEvidence(outcomes,records,50),{pending:2,rewarded:0,unrewarded:1,mismatches:2,
    oldestPendingReward:{outcomeId:'match-a',committedAt:20,ageMs:30},
    oldestPending:{outcomeId:'match-b',committedAt:10,ageMs:40}})
})

test('operator audit reads one named room and Passport per outcome and attributes supplied cost',async()=>{
  const {audit}=await import('./c3-audit.mjs')
  const account='f'.repeat(32), room='a'.repeat(32), passport='b'.repeat(32)
  const matchId=crypto.randomUUID(), playerId=crypto.randomUUID(), calls=[]
  const report={origin:'https://agenturers-c1-staging.mitchellknoth.workers.dev',completedMatches:1,
    envelope:{matches:1},outcomes:[{matchId,playerId,expectedAward:0}]}
  const result=await audit(report,0.5,{account,token:'fixture',pause:async()=>{},request:async(url,options)=>{
    const path=new URL(url).pathname
    calls.push(path)
    let result
    if (options.method==='GET') {
      assert.ok(path.endsWith('/workers/scripts/agenturers-c1-staging/settings'))
      result={bindings:[
        {name:'MATCHES',class_name:'MatchRoom',type:'durable_object_namespace',namespace_id:room},
        {name:'PASSPORTS',class_name:'Passport',type:'durable_object_namespace',namespace_id:passport}]}
    } else {
      const isRoom=path.endsWith(room+'/query/v2'), body=JSON.parse(options.body)
      assert.ok(isRoom || path.endsWith(passport+'/query/v2'))
      assert.equal(body.durable_object_name,isRoom?matchId:playerId)
      assert.deepEqual(body.queries[0].params,['match-'+matchId])
      assert.match(body.queries[0].sql,/^SELECT /)
      result={results:[{rows:isRoom?[[1,123]]:[[0]]}]}
    }
    return Response.json({success:true,result})
  }})
  assert.equal(calls.length,3)
  assert.equal(result.settlement.mismatches,0)
  assert.equal(result.settlement.unrewarded,1)
  assert.equal(result.costPerCompletedMatchUsd,0.5)
})

test('offer window counts actual command dispatch independently of response drain',()=>{
  const envelope={offerSeconds:2,uniqueMoves:3}
  assert.equal(dispatchSummary([20,1000,1999],envelope).achieved,true)
  const late=dispatchSummary([20,1000,2000],envelope)
  assert.equal(late.achieved,false)
  assert.equal(late.offeredPerSecond,1)
  assert.equal(late.late,1)
})

test('a setup failure reports consumed traffic and starts zero matches',async t=>{
  const {createServer}=await import('node:http')
  const server=createServer((req,res)=>{
    if (req.url==='/guest') {
      res.writeHead(200,{'set-cookie':'guest=private'})
      res.end(JSON.stringify({playerId:'prepared'}))
    } else { res.writeHead(503); res.end() }
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const report=await measure({origin:'http://127.0.0.1:'+server.address().port,region:'test',
    matches:2,rate:1,waveSize:1,maxInFlight:1})
  assert.equal(report.phase,'setup-incomplete')
  assert.equal(report.acceptance.correct,false)
  assert.equal(report.httpCount,2)
  assert.deepEqual(report.requests.card.statuses,{'503':1})
  assert.equal(report.requests.create,undefined)
  assert.ok(!JSON.stringify(report).includes('private'))
})
