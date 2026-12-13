// Read local Wrangler state using only the columns needed for operator evidence.
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const outcomePattern = /^match-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

export function visitObjects(root, type, visit, script='agenturers-match-local') {
  const dir = join(root,'v3','do',script+'-'+type)
  for (const entry of readdirSync(dir,{withFileTypes:true})) {
    if (!entry.isFile() || !/^[0-9a-f]{64}\.sqlite$/.test(entry.name)) continue
    // Allow brief WAL recovery without replaying a visitor that may have counted rows.
    const db = new DatabaseSync(join(dir,entry.name),{readOnly:true,timeout:500})
    try { visit(db) } finally { db.close() }
  }
}

export function settlementReport(root, outcomeId, now=Date.now()) {
  if (outcomeId !== undefined && !outcomePattern.test(outcomeId)) throw new Error('Invalid outcome ID')
  let pendingCount = 0
  let oldestPending = null
  const unknownAgeOutcomeIds = []
  const trace = outcomeId ? {outcomeId,outbox:null,receipts:[]} : null
  visitObjects(root,'MatchRoom', db => {
    const columns = db.prepare('PRAGMA table_info(outbox)').all()
    if (!columns.length) return // An object can exist before its first match.
    const timestamp = columns.some(column => column.name === 'committedAt') ? 'committedAt' : 'NULL'
    const rows = db.prepare('SELECT id, delivered, '+timestamp+' AS committedAt FROM outbox WHERE delivered=0 OR id=?')
    for (const {id,delivered,committedAt} of rows.iterate(outcomeId ?? null)) {
      if (!outcomePattern.test(id) || ![0,1].includes(delivered) ||
          (committedAt !== null && (!Number.isSafeInteger(committedAt) || committedAt < 0))) {
        throw new Error('Invalid outbox evidence')
      }
      if (trace && id === outcomeId) trace.outbox = {committedAt,acknowledged:delivered === 1}
      if (delivered) continue
      pendingCount++
      if (committedAt === null) unknownAgeOutcomeIds.push(id)
      else if (!oldestPending || committedAt < oldestPending.committedAt ||
          (committedAt === oldestPending.committedAt && id < oldestPending.outcomeId)) {
        oldestPending = {outcomeId:id,committedAt,ageMs:Math.max(0,now-committedAt)}
      }
    }
  })
  if (trace) visitObjects(root,'Passport', db => {
    if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='receipts' AND type='table'").get()) return
    for (const {awarded} of db.prepare('SELECT awarded FROM receipts WHERE outcomeId=?').iterate(outcomeId)) {
      if (![0,1].includes(awarded)) throw new Error('Invalid receipt evidence')
      trace.receipts.push({awarded})
    }
  })
  return {pendingCount,unknownAgeOutcomeIds:unknownAgeOutcomeIds.sort(),
    oldestPending:unknownAgeOutcomeIds.length ? null : oldestPending,trace}
}

if (import.meta.main) {
  const [root,outcomeId,...extra] = process.argv.slice(2)
  try {
    if (!root || extra.length) throw new Error()
    console.log(JSON.stringify(settlementReport(root,outcomeId),null,2))
  } catch {
    console.error('Cannot read settlement evidence. Supply the local Wrangler state directory and an optional match outcome ID.')
    process.exitCode = 1
  }
}
