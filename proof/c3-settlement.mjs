import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { visitObjects } from './settlement-report.mjs'

// The native proof owns its temporary directory. Read both namespaces once per observation.
export function localEvidence(state, outcomes) {
  const observations=new Map(outcomes.map(({matchId})=>['match-'+matchId,{outbox:[],receipts:[]}]))
  const dirs=readdirSync(join(state,'v3/do'))
  const scripts=['agenturers-match-local','agenturers-c1-staging'].filter(name=>dirs.includes(name+'-MatchRoom'))
  if (scripts.length!==1) throw Error('use a state directory containing exactly one Agenturers runtime')
  visitObjects(state,'MatchRoom',db=>{
    const columns=db.prepare('PRAGMA table_info(outbox)').all()
    if (!columns.length) return
    const timestamp=columns.some(c=>c.name==='committedAt')?'committedAt':'NULL'
    for (const row of db.prepare('SELECT id,'+timestamp+' AS committedAt,delivered FROM outbox').iterate()) {
      observations.get(row.id)?.outbox.push(row)
    }
  },scripts[0])
  visitObjects(state,'Passport',db=>{
    if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='receipts' AND type='table'").get()) return
    for (const row of db.prepare('SELECT outcomeId,awarded FROM receipts').iterate()) {
      observations.get(row.outcomeId)?.receipts.push(row.awarded)
    }
  },scripts[0])
  return observations
}

export function summarizeEvidence(outcomes, observations, now=Date.now()) {
  let pending=0, rewarded=0, unrewarded=0, mismatches=0, oldestPending=null, oldestPendingReward=null
  for (const {matchId,expectedAward} of outcomes) {
    const id='match-'+matchId
    const evidence=observations.get(id)
    if (evidence?.outbox.length!==1) { mismatches++; continue }
    const {delivered,committedAt}=evidence.outbox[0]
    if (![0,1].includes(delivered) || !Number.isSafeInteger(committedAt) || committedAt<0) { mismatches++; continue }
    if (delivered===0) {
      pending++
      const entry={outcomeId:id,committedAt,ageMs:Math.max(0,(evidence.observedAt??now)-committedAt)}
      if (!oldestPending || committedAt<oldestPending.committedAt) oldestPending=entry
      if (expectedAward && (!oldestPendingReward || committedAt<oldestPendingReward.committedAt)) {
        oldestPendingReward=entry
      }
    }
    if (evidence.receipts.length===1 && evidence.receipts[0]===expectedAward) {
      if (expectedAward===1) rewarded++
      else unrewarded++
    } else mismatches++
  }
  return {pending,oldestPending,oldestPendingReward,rewarded,unrewarded,mismatches}
}
