// Only the dedicated guest beta installs this policy on the shared match ingress.
import {handle} from '../match-server/ingress.mjs'
import {Passport as BasePassport} from '../passport-server/durable-object.mjs'
export {MatchRoom} from '../match-server/worker.mjs'

const sessionLifetime = 7 * 24 * 60 * 60 * 1000
const denied = (status,error,retry) => Response.json({error},{status,headers:{
  'cache-control':'no-store',...(retry && {'retry-after':String(retry)})
}})

export class Passport extends BasePassport {
  initialize(digest, definitions) {
    return this.store.initialize(digest,definitions,Date.now()+sessionLifetime)
  }
  authenticate(digest) {
    return this.store.authenticate(digest,Date.now(),sessionLifetime)
  }

  // Only called on the reserved, non-player object. One persisted high-water mark per beta.
  reserveAdmission(cap) {
    return this.ctx.storage.transactionSync(() => {
      const sql = this.ctx.storage.sql
      sql.exec('CREATE TABLE IF NOT EXISTS admissions (singleton INTEGER PRIMARY KEY, used INTEGER NOT NULL)')
      sql.exec('INSERT OR IGNORE INTO admissions VALUES(1,0)')
      return sql.exec('UPDATE admissions SET used=used+1 WHERE used<? RETURNING used',cap).toArray().length === 1
    })
  }
}

async function limit(binding,key) {
  const {success} = await binding.limit({key})
  return success ? null : denied(429,'Request limit reached. Try again in a minute.',60)
}

const policy = {
  async admit(env) {
    const cap = Number(env.GUEST_ADMISSION_CAP)
    if (env.GUEST_ADMISSIONS !== 'open' || !Number.isSafeInteger(cap) || cap < 1)
      return denied(503,'New guest admissions are paused.')
    const busy = await limit(env.SIGNUP_RATE,'beta-signup')
    if (busy) return busy
    const reserved = await env.PASSPORTS.getByName('beta-admissions-v1').reserveAdmission(cap)
    return reserved ? null : denied(503,'Guest beta is full.')
  },
  async authenticated(env,owner,create) {
    const busy = await limit(env.PLAYER_RATE,owner)
    if (busy || !create) return busy
    return limit(env.MATCH_CREATE_RATE,owner)
  }
}

export default {
  async fetch(request,env) {
    const source = request.headers.get('CF-Connecting-IP') || 'unknown'
    const busy = await limit(env.SOURCE_RATE,source)
    return busy || handle(request,env,undefined,policy)
  }
}
