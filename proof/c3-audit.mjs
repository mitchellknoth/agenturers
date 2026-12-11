// Read-only operator traffic for the completed, explicitly selected staging run.
import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { summarizeEvidence } from './c3-settlement.mjs'

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
export function validateManifest(report) {
  if (!Number.isSafeInteger(report.completedMatches) || report.completedMatches<0 ||
      report.completedMatches>report.envelope?.matches || report.origin!=='https://agenturers-c1-staging.mitchellknoth.workers.dev' ||
      !Array.isArray(report.outcomes) || report.outcomes.length<1 || report.outcomes.length>10000 ||
      report.outcomes.length!==report.envelope.matches ||
      report.outcomes.some(r=>!uuid.test(r.matchId)||!uuid.test(r.playerId)||![0,1].includes(r.expectedAward)) ||
      new Set(report.outcomes.map(r=>r.matchId)).size!==report.outcomes.length ||
      new Set(report.outcomes.map(r=>r.playerId)).size!==report.outcomes.length) throw Error('invalid staging run manifest')
}

export function costPerCompletion(usd,completed) {
  if (usd===undefined || !completed) return null
  if (typeof usd!=='number' || !Number.isFinite(usd) || usd<0) throw Error('invalid attributed run cost')
  return usd/completed
}

export async function audit(report,usd,{account=process.env.CLOUDFLARE_ACCOUNT_ID,
  token=process.env.CLOUDFLARE_API_TOKEN,request=fetch,pause=delay}={}) {
  validateManifest(report)
  if (!/^[0-9a-f]{32}$/.test(account??'') || !token) throw Error('Cloudflare staging operator credentials required')
  let requests=0
  async function api(path,body) {
    if (requests++) await pause(500)
    const r=await request('https://api.cloudflare.com/client/v4/accounts/'+account+path,{
      method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)})
    if (!r.ok) throw Error('staging operator API returned HTTP '+r.status)
    const result=await r.json()
    if (!result.success) throw Error('staging operator query failed')
    return result.result
  }
  const {bindings}=await api('/workers/scripts/agenturers-c1-staging/settings')
  const namespace=(name,type)=>{
    const b=bindings.find(b=>b.name===name && b.type==='durable_object_namespace' && b.class_name===type)
    if (!b || !/^[0-9a-f]{32}$/.test(b.namespace_id) || b.script_name && b.script_name!=='agenturers-c1-staging') {
      throw Error('staging binding mismatch')
    }
    return '/workers/durable_objects/namespaces/'+b.namespace_id+'/query/v2'
  }
  const rooms=namespace('MATCHES','MatchRoom'),passports=namespace('PASSPORTS','Passport')
  async function rows(path,name,sql,id) {
    const r=await api(path,{durable_object_name:name,jurisdiction:'none',queries:[{sql,params:[id]}]})
    if (r.error || r.results.length!==1) throw Error('incomplete staging SQL result')
    return r.results[0].rows
  }
  const observations=new Map()
  const startedAt=new Date().toISOString()
  for (const {matchId,playerId} of report.outcomes) {
    const id='match-'+matchId
    const outbox=await rows(rooms,matchId,'SELECT delivered,committedAt FROM outbox WHERE id=?',id)
    const observedAt=Date.now()
    const receipts=await rows(passports,playerId,'SELECT awarded FROM receipts WHERE outcomeId=?',id)
    observations.set(id,{observedAt,outbox:outbox.map(([delivered,committedAt])=>({delivered,committedAt})),
      receipts:receipts.map(([awarded])=>awarded)})
  }
  return {runStartedAt:report.startedAt,startedAt,finishedAt:new Date().toISOString(),requests,
    settlement:summarizeEvidence(report.outcomes,observations),completedMatches:report.completedMatches,
    attributedCostUsd:usd??null,costPerCompletedMatchUsd:costPerCompletion(usd,report.completedMatches)}
}

if (import.meta.main) {
  const [file,dollars,...extra]=process.argv.slice(2)
  if (!file || extra.length) throw Error('usage: node proof/c3-audit.mjs RUN.json [ATTRIBUTED_USD]')
  const report=JSON.parse(readFileSync(file,'utf8'))
  const result=await audit(report,dollars===undefined?undefined:Number(dollars))
  console.log(JSON.stringify(result,null,2))
  if (result.settlement.pending || result.settlement.mismatches) process.exitCode=1
}
