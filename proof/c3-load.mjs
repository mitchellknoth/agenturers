import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { performance } from 'node:perf_hooks'
import { percentile, runLoad } from './load.mjs'
import { initial, transition } from '../match-server/rules.mjs'
import { audit } from './c3-audit.mjs'
import { localEvidence, summarizeEvidence } from './c3-settlement.mjs'

const staging='https://agenturers-c1-staging.mitchellknoth.workers.dev'
const win=['mark','strike','end','guard','strike','end','guard','strike','end','mark','strike']
const loss=['guard','end','guard','end','guard','end','guard','end','end','strike','end']

export function dispatchSummary(offsets, envelope) {
  const buckets=new Map()
  const deadline=envelope.offerSeconds*1000
  let inWindow=0
  for (const offset of offsets) {
    const second=Math.floor(offset/1000)
    buckets.set(second,(buckets.get(second)??0)+1)
    if (offset<deadline) inWindow++
  }
  return {inWindow,late:offsets.length-inWindow,offeredPerSecond:inWindow/envelope.offerSeconds,
    seconds:[...buckets].map(([second,count])=>({second,count})),
    achieved:inWindow===envelope.uniqueMoves}
}

export function plan({matches,rate,waveSize,maxInFlight,background=true}) {
  for (const [n,limit] of [[matches,10000],[rate,2500],[waveSize,matches],[maxInFlight,2048]]) {
    if (!Number.isSafeInteger(n) || n<1 || n>limit) throw Error('invalid C3 envelope')
  }
  return {matches,rate,waveSize,maxInFlight,background,uniqueMoves:matches*win.length,
    offerSeconds:matches*win.length/rate,maxWorkerRequests:(background?19:18)*matches,
    operatorAuditRequests:1+2*matches,expectedWins:Math.ceil(matches/2),expectedLosses:Math.floor(matches/2)}
}

function allowedOrigin(origin) {
  const url=new URL(origin)
  if (url.origin!==origin || !(origin===staging || url.protocol==='http:' && url.hostname==='127.0.0.1')) {
    throw Error('C3 accepts only IPv4 loopback or the dedicated C1 staging origin')
  }
}

export async function measure({origin,matches,rate,waveSize,maxInFlight,region,state,settleMs=8000,background=true,hostedAudit=false}) {
  allowedOrigin(origin)
  const envelope=plan({matches,rate,waveSize,maxInFlight,background})
  if (hostedAudit && origin!==staging) throw Error('hosted audit requires the staging origin')
  if (state && origin===staging) throw Error('Local state cannot verify a hosted run')
  if (typeof region!=='string' || !region.trim() || !Number.isFinite(settleMs) || settleMs<0 || settleMs>120000) {
    throw Error('region and bounded settlement grace required')
  }
  const sessions=[], metrics={}, ingressColos={}, commandDispatchLag=[], dispatchOffsets=[]
  let reconciliationErrors=0, completedMatches=0, httpCount=0
  async function request(kind,path,session,method='GET',input) {
    if (++httpCount>envelope.maxWorkerRequests) throw Error('run request budget exceeded')
    const m=metrics[kind]??={count:0,errors:0,times:[],statuses:{}}
    m.count++
    const start=performance.now()
    try {
      const r=await fetch(origin+path,{method,body:JSON.stringify(input),redirect:'error',
        headers:{origin,...(session.cookie && {cookie:session.cookie})},signal:AbortSignal.timeout(10000)})
      m.statuses[r.status]=(m.statuses[r.status]??0)+1
      const colo=r.headers.get('cf-ray')?.match(/-([A-Z]{3})$/)?.[1]
      if (colo) ingressColos[colo]=(ingressColos[colo]??0)+1
      if (!r.ok) { await r.body?.cancel(); throw Error('unexpected HTTP status') }
      if (kind==='guest') session.cookie=r.headers.get('set-cookie').split(';')[0]
      const body=await r.json()
      m.times.push(performance.now()-start)
      return body
    } catch(error) { m.errors++; throw error }
  }
  const startedAt=new Date().toISOString()
  function requestReport() {
    const requests={}
    let errors=0
    for (const [kind,metric] of Object.entries(metrics)) {
      const {count,times,statuses}=metric
      errors+=metric.errors
      times.sort((a,b)=>a-b)
      requests[kind]={count,errors:metric.errors,statuses,p95Ms:percentile(times,.95),p99Ms:percentile(times,.99)}
    }
    return {requests,httpCount,httpErrorRate:errors/httpCount}
  }
  let setupComplete=false
  let load
  try {
    load=await runLoad({matches,actionsPerMatch:11,actionsPerSecond:rate,waveSize,maxInFlight,
      mode:origin===staging?'staging':'loopback',
      async createMatch(i) {
        const session={actions:i%2?loss:win,expectedAward:i%2?0:1,accepted:[]}
        const guest=await request('guest','/guest',session,'POST')
        session.playerId=guest.playerId
        session.startProgress=guest.progress
        const {copyId,combatRevision}=await request('card','/cards',session,'POST',{
          revision:'c'.repeat(64),primaryClass:'Defense',rulesVersion:'hollow-card-v1'})
        session.selection={copyId,combatRevision}
        session.backgroundSequence=i%win.length
        sessions.push(session)
        setupComplete=sessions.length===matches
        return session
      },
      async perform(s,{commandId},due,started) {
        // A skipped offer never reached the room. Advance from its confirmed head.
        const sequence=s.accepted.length
        if (s.unconfirmed) return {accepted:false,failure:'prior operation unconfirmed'}
        s.unconfirmed=true
        if (!s.matchId) s.matchId=(await request('create','/matches',s,'POST',s.selection)).matchId
        const path='/matches/'+s.matchId
        const cmd={action:s.actions[sequence],expectedSeq:sequence,commandId}
        const dispatch=performance.now()
        commandDispatchLag.push(Math.max(0,dispatch-due))
        dispatchOffsets.push(dispatch-started)
        const receipt=await request('command',path+'/commands',s,'POST',cmd)
        if (receipt.seq!==sequence+1 || receipt.commandId!==commandId) return {accepted:false,failure:'receipt mismatch'}
        s.accepted.push({seq:receipt.seq,action:cmd.action})
        s.unconfirmed=false
        // Count the unique commit independently of secondary operation failures.
        try {
          if (sequence===1) {
            const retry=await request('retry',path+'/commands',s,'POST',cmd)
            assert.deepEqual(retry,receipt)
            const reconnected=await request('reconnect',path+'?after=1',s)
            assert.deepEqual(reconnected.events,[s.accepted.at(-1)])
            assert.equal(reconnected.seq,receipt.seq)
          }
          if (background && sequence===s.backgroundSequence) await request('background','/passport',sessions[0])
        } catch { reconciliationErrors++ }
        return {accepted:true}
      }
    })
  } catch (error) {
    if (setupComplete) throw error
    return {origin,startedAt,finishedAt:new Date().toISOString(),region,ingressColos,envelope,
      phase:'setup-incomplete',preparedGuests:sessions.length,...requestReport(),load:null,
      completedMatches:0,outcomes:[],settlement:null,costPerCompletedMatchUsd:null,acceptance:{correct:false}}
  }
  const outcomes=sessions.filter(s=>s.matchId).map(({matchId,playerId,expectedAward})=>({matchId,playerId,expectedAward}))
  async function observe() {
    if (state) return summarizeEvidence(outcomes,localEvidence(state,outcomes))
    if (!hostedAudit || outcomes.length!==matches) return null
    try {
      const result=await audit({origin,startedAt,envelope,completedMatches,outcomes})
      return {...result.settlement,scanStartedAt:result.startedAt,scanFinishedAt:result.finishedAt,
        operatorRequests:result.requests}
    } catch {
      // Keep the measured window and safe manifest available for a later operator audit.
      return {error:'operator scan incomplete'}
    }
  }
  const commandWindowEndedAt=Date.now()
  const afterLoad=await observe()
  await delay(Math.max(0,commandWindowEndedAt+settleMs-Date.now()))
  // Bound verification concurrency separately from the measured command window.
  for (let i=0;i<sessions.length;i+=8) await Promise.all(sessions.slice(i,i+8).map(async s=>{
    try {
      assert.ok(s.matchId)
      const snapshot=await request('finalBoard','/matches/'+s.matchId,s)
      assert.equal(snapshot.version,'hollow-meridian-v1')
      assert.equal(snapshot.card.copyId,s.selection.copyId)
      assert.equal(snapshot.card.combatRevision,s.selection.combatRevision)
      assert.equal(snapshot.seq,s.accepted.length)
      assert.deepEqual(snapshot.events,s.accepted)
      assert.deepEqual(snapshot.events.map(e=>e.action),s.actions)
      const replay=s.actions.reduce((board,action)=>transition(board,action,'',null),initial(null))
      assert.deepEqual(snapshot.state,replay)
      assert.ok(s.expectedAward?snapshot.state.boss===0:snapshot.state.hp===0)
      completedMatches++
      const {progress}=await request('finalPassport','/passport',s)
      const expectedCopies=s.startProgress.copies.map(copy=>({...copy,
        xp:copy.definitionId==='vaultback'?0:s.expectedAward}))
      expectedCopies.push({copyId:s.selection.copyId,definitionId:'import-'+'c'.repeat(64),xp:s.expectedAward})
      const expectedBadges=s.expectedAward?[{id:'hollow-meridian',outcomeId:'match-'+s.matchId,
        featuredCopyId:expectedCopies.find(c=>c.definitionId==='giltwing').copyId}]:[]
      assert.deepEqual(progress,{playerXp:s.expectedAward,copies:expectedCopies,badges:expectedBadges})
    } catch { reconciliationErrors++ }
  }))
  const final=await observe()
  const http=requestReport()
  const {requests}=http
  const correct=completedMatches===matches && reconciliationErrors===0 && load.accepted===envelope.uniqueMoves
  commandDispatchLag.sort((a,b)=>a-b)
  const dispatch=dispatchSummary(dispatchOffsets,envelope)
  return {origin,startedAt,finishedAt:new Date().toISOString(),region,ingressColos,envelope,load,dispatch,
    commandDispatchLagMs:{p95:percentile(commandDispatchLag,.95),p99:percentile(commandDispatchLag,.99)},
    ...http,completedMatches,reconciliationErrors,
    settlement:{graceMs:settleMs,afterLoad,final},outcomes,costPerCompletedMatchUsd:null,
    acceptance:{correct,storageVerified:final?!afterLoad?.error && final.pending===0 && final.mismatches===0 && outcomes.length===matches:null,
      latency:Number.isFinite(requests.command?.p95Ms) && requests.command.p95Ms<250 && requests.command?.p99Ms<750,
      generatorComplete:load.notStarted===0,offeredRateAchieved:dispatch.achieved,
      unexpectedCommandsBelowTarget:load.unexpected/Math.max(1,load.offered-load.notStarted)<.001,
      unexpectedHttpBelowTarget:http.httpErrorRate<.001}}
}

if (import.meta.main) {
  const [mode,origin,region,n,q,w,c,mix='contended',...extra]=process.argv.slice(2)
  if (!['plan','run'].includes(mode) || !origin || !region || !['baseline','contended'].includes(mix) || extra.length || !c) {
    throw Error('usage: node proof/c3-load.mjs plan|run ORIGIN GENERATOR_REGION MATCHES COMMANDS_PER_SECOND WAVE_SIZE MAX_IN_FLIGHT [baseline|contended]')
  }
  allowedOrigin(origin)
  const options={origin,region,background:mix==='contended',matches:Number(n),rate:Number(q),waveSize:Number(w),maxInFlight:Number(c)}
  if (mode==='plan') console.log(JSON.stringify(plan(options),null,2))
  else {
    const report=await measure({...options,state:process.env.AGENTURERS_NATIVE_STATE,
      hostedAudit:process.env.AGENTURERS_C3_AUDIT==='1'})
    console.log(JSON.stringify(report,null,2))
    if (Object.values(report.acceptance).includes(false)) process.exitCode=1
  }
}
