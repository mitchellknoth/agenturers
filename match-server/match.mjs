import { initial, transition } from './rules.mjs'

const version = 'hollow-meridian-v1'
const actions = ['mark','guard','strike','end']
const error = (status, message) => ({status, error:message})
const missing = () => error(404,'match missing')
const forbidden = () => error(403,'seat required')

export class Match {
  constructor(sql, transaction) {
    this.sql = sql
    this.transaction = transaction
    transaction(() => {
      sql('CREATE TABLE IF NOT EXISTS match_state (slot INTEGER PRIMARY KEY CHECK(slot=1), id TEXT UNIQUE, owner TEXT NOT NULL, version TEXT NOT NULL, roster TEXT NOT NULL, pin TEXT NOT NULL, seq INTEGER NOT NULL, state TEXT NOT NULL)')
      sql('CREATE TABLE IF NOT EXISTS match_card (slot INTEGER PRIMARY KEY CHECK(slot=1), card TEXT NOT NULL)')
      sql('CREATE TABLE IF NOT EXISTS moves (seq INTEGER PRIMARY KEY, commandId TEXT UNIQUE NOT NULL, action TEXT NOT NULL)')
      sql('CREATE TABLE IF NOT EXISTS outbox (id TEXT PRIMARY KEY, payload TEXT NOT NULL, delivered INTEGER NOT NULL DEFAULT 0, committedAt INTEGER)')
      if (!sql('PRAGMA table_info(outbox)').some(column => column.name === 'committedAt')) {
        sql('ALTER TABLE outbox ADD COLUMN committedAt INTEGER')
      }
    })
  }

  create(id, owner, roster, pin=null, card=null) {
    const cards=['copy-giltwing','copy-vaultback','copy-cinderlance']
    if (!roster || !cards.every(card=>typeof roster[card]==='string' && /^[A-Za-z0-9_-]{1,80}$/.test(roster[card])) ||
        new Set(cards.map(card=>roster[card])).size!==3) return error(400,'invalid pinned roster')
    if(pin && (pin.matchId!==id || pin.playerId!==owner)) return error(400,'invalid entitlement pin')
    return this.transaction(() => {
      const inserted = this.sql('INSERT OR IGNORE INTO match_state VALUES (1,?,?,?,?,?,0,?) RETURNING slot',id,owner,version,JSON.stringify(roster),JSON.stringify(pin),JSON.stringify(initial(pin)))
      if (inserted.length && card) this.sql('INSERT INTO match_card VALUES (1,?)',JSON.stringify(card))
      return this.read(owner,0)
    })
  }

  read(owner, after) {
    const [row] = this.sql('SELECT * FROM match_state')
    if (!row) return missing()
    if (row.owner !== owner) return forbidden()
    if (!Number.isSafeInteger(after) || after < 0 || after > row.seq) return error(400,'invalid cursor')
    const events = this.sql('SELECT seq,action FROM moves WHERE seq>? ORDER BY seq LIMIT 100',after)
    const [imported] = this.sql('SELECT card FROM match_card WHERE slot=1')
    return {status:200,...(imported && {card:JSON.parse(imported.card)}),matchId:row.id,pin:JSON.parse(row.pin),version:row.version,seq:row.seq,state:JSON.parse(row.state),events}
  }

  command(owner, input) {
    return this.transaction(() => {
      const [row] = this.sql('SELECT * FROM match_state')
      if (!row) return missing()
      if (row.owner !== owner) return forbidden()
      if (!input || Object.keys(input).sort().join(',') !== 'action,commandId,expectedSeq') return error(400,'invalid fields')
      const {expectedSeq,action,commandId} = input
      if (!Number.isSafeInteger(expectedSeq) || expectedSeq < 0 || !actions.includes(action) ||
          typeof commandId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(commandId)) return error(400,'invalid command')
      const [previous] = this.sql('SELECT seq,action FROM moves WHERE commandId=?',commandId)
      if (previous) {
        if (previous.action !== action || previous.seq !== expectedSeq+1) return error(409,'commandId reused')
        return {status:200,seq:previous.seq,commandId}
      }
      if (expectedSeq !== row.seq) return {...error(409,'sequence mismatch'),seq:row.seq}
      if (row.version !== version) return error(503,'rules unavailable')
      const state = JSON.parse(row.state)
      const next = transition(state,action,commandId,JSON.parse(row.pin))
      if (next === state) return error(409,'illegal move')
      const seq = row.seq+1
      this.sql('INSERT INTO moves VALUES (?,?,?)',seq,commandId,action)
      this.sql('UPDATE match_state SET seq=?,state=? WHERE slot=1',seq,JSON.stringify(next))
      if (next.hp === 0 || next.boss === 0) {
        const outcomeId = 'match-'+row.id
        const body = {version:1,encounterId:'hollow-meridian',outcomeId,won:next.boss===0,playedCopyIds:[...new Set(next.played)].map(card => JSON.parse(row.roster)[card])}
        this.sql('INSERT INTO outbox(id,payload,committedAt) VALUES (?,?,?)',outcomeId,JSON.stringify({owner,body}),Date.now())
      }
      return {status:200,seq,commandId}
    })
  }

  pending() {
    return this.sql('SELECT payload FROM outbox WHERE delivered=0').map(row=>JSON.parse(row.payload))
  }
  ack(id) {
    this.sql('UPDATE outbox SET delivered=1 WHERE id=?',id)
  }
}
