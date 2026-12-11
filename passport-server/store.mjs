const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value)
const boss = 'hollow-meridian'

export function normalize(event) {
  if (!event || Object.keys(event).sort().join(',') !== 'encounterId,outcomeId,playedCopyIds,version,won' ||
      event.version !== 1 || event.encounterId !== boss || !id(event.outcomeId) ||
      typeof event.won !== 'boolean' || !Array.isArray(event.playedCopyIds) ||
      event.playedCopyIds.length > 32 || !Array.from(event.playedCopyIds).every(id)) {
    throw new TypeError('invalid terminal result')
  }
  return {won:event.won, copies:[...new Set(event.playedCopyIds)]}
}

export function reward(won, hasSeal) { return won && !hasSeal ? 1 : 0 }

export class PassportStore {
  constructor(db) {
    this.db = db
    db.atomic(() => {
      db.exec('CREATE TABLE IF NOT EXISTS player (singleton INTEGER PRIMARY KEY CHECK(singleton=1), digest TEXT NOT NULL, xp INTEGER NOT NULL CHECK(xp BETWEEN 0 AND 1))')
      db.exec('CREATE TABLE IF NOT EXISTS guest_session (singleton INTEGER PRIMARY KEY, expiresAt INTEGER NOT NULL)')
      db.exec('CREATE TABLE IF NOT EXISTS copies (copyId TEXT PRIMARY KEY, definitionId TEXT NOT NULL, xp INTEGER NOT NULL CHECK(xp BETWEEN 0 AND 1))')
      db.exec('CREATE TABLE IF NOT EXISTS imported_cards (revision TEXT PRIMARY KEY, copyId TEXT UNIQUE NOT NULL, combatRevision TEXT NOT NULL, card TEXT NOT NULL)')
      db.exec('CREATE TABLE IF NOT EXISTS badges (id TEXT PRIMARY KEY, outcomeId TEXT NOT NULL, featuredCopyId TEXT)')
      db.exec('CREATE TABLE IF NOT EXISTS receipts (outcomeId TEXT PRIMARY KEY, payload TEXT NOT NULL, awarded INTEGER NOT NULL CHECK(awarded IN (0,1)))')
    })
  }

  initialize(digest, definitions, expiresAt) {
    if (typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest) ||
        !Array.isArray(definitions) || definitions.length < 1 || definitions.length > 32 ||
        !Array.from(definitions).every(id)) throw new TypeError('invalid starter inventory')
    return this.db.atomic(() => {
      this.db.exec('INSERT INTO player VALUES(1,?,0)', digest)
      if (expiresAt !== undefined) this.db.exec('INSERT INTO guest_session VALUES(1,?)',expiresAt)
      for (const definition of definitions) {
        this.db.exec('INSERT INTO copies VALUES(?,?,0)', crypto.randomUUID(), definition)
      }
      return this.progress()
    })
  }

  authenticate(digest, now=Date.now(), legacyLifetime) {
    if (!this.db.exec('SELECT 1 FROM player WHERE singleton=1 AND digest=?',digest).length) return null
    const [session] = this.db.exec('SELECT expiresAt FROM guest_session WHERE singleton=1')
    if (session && now >= session.expiresAt) return null
    if (!session && legacyLifetime) this.db.exec('INSERT INTO guest_session VALUES(1,?)',now+legacyLifetime)
    return this.progress()
  }

  progress() {
    const [player] = this.db.exec('SELECT xp FROM player WHERE singleton=1')
    if (!player) throw new Error('unknown guest')
    return {playerXp:player.xp, badges:this.db.exec('SELECT * FROM badges ORDER BY id'),
      copies:this.db.exec('SELECT * FROM copies ORDER BY rowid')}
  }

  // The authenticated ingress supplies a server-derived card. One copy per recipe revision per guest.
  approveCard(card) {
    return this.db.atomic(() => {
      const [prior] = this.db.exec('SELECT copyId,combatRevision FROM imported_cards WHERE revision=?',card.revision)
      if (prior) return prior.combatRevision === card.combatRevision ? {status:200,...prior} :
        {status:409,error:'revision already bound to another projection'}
      const [{count}] = this.db.exec('SELECT COUNT(*) AS count FROM imported_cards')
      if (count >= 32) return {status:409,error:'guest card inventory full'}
      const copyId = crypto.randomUUID()
      this.db.exec('INSERT INTO copies VALUES(?,?,0)',copyId,'import-'+card.revision)
      this.db.exec('INSERT INTO imported_cards VALUES(?,?,?,?)',card.revision,copyId,card.combatRevision,JSON.stringify(card))
      return {status:200,copyId,combatRevision:card.combatRevision}
    })
  }

  ownedCard(copyId, combatRevision) {
    const [row] = this.db.exec('SELECT card FROM imported_cards WHERE copyId=? AND combatRevision=?',copyId,combatRevision)
    return row ? {...JSON.parse(row.card),copyId} : null
  }

  settle(event) {
    const result = normalize(event)
    const payload = JSON.stringify(result)
    const db = this.db
    return db.atomic(() => {
      const [prior] = db.exec('SELECT payload,awarded FROM receipts WHERE outcomeId=?', event.outcomeId)
      if (prior) {
        if (prior.payload !== payload) throw new Error('conflicting terminal result')
        return {outcomeId:event.outcomeId, awarded:prior.awarded}
      }
      const progress = this.progress()
      const owned = new Set(progress.copies.map(copy => copy.copyId))
      if (!result.copies.every(copy => owned.has(copy))) throw new Error('unowned copy')
      const awarded = reward(result.won, progress.badges.length > 0)
      if (awarded) {
        db.exec('INSERT INTO badges VALUES(?,?,?)', boss, event.outcomeId, result.copies[0] ?? null)
        db.exec('UPDATE player SET xp=xp+1 WHERE singleton=1')
        for (const copy of result.copies) db.exec('UPDATE copies SET xp=xp+1 WHERE copyId=?', copy)
      }
      db.exec('INSERT INTO receipts VALUES(?,?,?)', event.outcomeId, payload, awarded)
      return {outcomeId:event.outcomeId, awarded}
    })
  }
}
