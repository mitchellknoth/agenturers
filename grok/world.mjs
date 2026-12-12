import { z } from 'zod'
import { actionBrief } from './brief.mjs'
import { hunts } from './regions.mjs'

const roles = {
  warden: { hp: 90, reach: 10, hit: 12 },
  seer: { hp: 65, reach: 14, hit: 10 },
  ranger: { hp: 75, reach: 18, hit: 9 }
}
const sigils = ['ember', 'stone', 'bloom']
const counters = {
  king: ['Royal Riposte', 'Crownfall'],
  wraith: ['Spectral Cut', 'Soul Rend'],
  golem: ['Stone Fist', 'Faultbreaker']
}
// Every PvE event has one hero, including retaliations where the enemy acts.
// Use the existing columns so older rooms need only an index, not a backfill.
const eventHero = "CASE WHEN substr(actor,1,2)='p-' THEN actor ELSE target END"
const contributionWindowMs = 60000
const huntIds = hunts.map((hunt) => hunt.id)
const historySize = 24
const enemyQuery =
  'SELECT enemies.*, COALESCE(elite_counters.phase,0) AS phase FROM enemies LEFT JOIN elite_counters ON elite_counters.enemy=enemies.id'
const coord = z.number().min(-100).max(100)
const rev = z.number().int().min(0)
const id = z.string().regex(/^p-[0-9a-f-]{36}$/)
export const tokenSchema = z.string().regex(/^[0-9a-f]{64}$/)
export const joinSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[^\p{Cc}<>]+$/u),
  role: z.enum(['warden', 'seer', 'ranger'])
})
export const watchSchema = z.strictObject({ id, replay: z.boolean().optional() })
export const actShape = {
  action: z.enum(['move', 'strike', 'guard', 'mark', 'rest', 'attune']),
  rev,
  sigil: z.enum(sigils).optional(),
  x: coord.optional(),
  z: coord.optional(),
  target: z
    .string()
    .regex(/^e-\d{1,2}$/)
    .optional()
}
export const actSchema = z.strictObject(actShape).refine((a) => {
  const move = a.action === 'move'
  const combat = ['strike', 'mark'].includes(a.action)
  return (
    (a.sigil !== undefined) === (a.action === 'attune') &&
    (a.x !== undefined) === move &&
    (a.z !== undefined) === move &&
    (a.target !== undefined) === combat
  )
})
const actions = ['move', 'strike', 'guard', 'mark', 'rest']
const fields = 'id,name,role,x,z,hp,maxHp,xp,level,kills,rev,sigil'
const cell = (n) => Math.floor((n + 100) / 25)
const hex = (bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('')
const digest = async (key) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))))
export class WorldError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
function replayState({ x, z, hp, xp, level, kills, rev, sigil, guard }) {
  return { x, z, hp, xp, level, kills, rev, sigil, guarding: Boolean(guard) }
}

function sigilChoices(hero) {
  if (hero.level < 2 || !hero.hp || (hero.sigil && hero.hp !== hero.maxHp)) return []
  return sigils.filter((sigil) => sigil !== hero.sigil)
}

function restHp(hero) {
  if (!hero.hp) return hero.maxHp
  return Math.min(hero.maxHp - hero.hp, hero.sigil === 'bloom' ? 22 : 12)
}

// Both the snapshot and the transaction use this calculation at their own observation time.
function forecast(hero, enemy, phase) {
  const charged = phase === 2
  // A capped hit cannot be inverted by subtracting the temporary bonus.
  const strike = roles[hero.role].hit + hero.level - 1 + (hero.sigil === 'ember' ? 4 : 0)
  const mark = 3 + hero.level - 1
  const bonus = enemy.markedMs > 0 ? 4 : 0
  const incoming = enemy.level * (charged ? 8 : 4)
  const guarded = charged ? Math.ceil(incoming / 4) : Math.max(1, incoming - 6)
  const ward = hero.sigil === 'stone' ? 3 : 0
  return {
    strikeDamage: Math.min(enemy.hp, strike + bonus),
    markDamage: Math.min(enemy.hp, mark + bonus),
    ...(bonus && {
      unmarkedStrikeDamage: Math.min(enemy.hp, strike),
      unmarkedMarkDamage: Math.min(enemy.hp, mark)
    }),
    incomingDamage: Math.min(hero.hp, Math.max(1, incoming - ward)),
    guardedDamage: Math.min(hero.hp, Math.max(1, guarded - ward)),
    charged,
    moveName: counters[enemy.kind][charged ? 1 : 0]
  }
}

function enemyAt(e, now) {
  const phase = now / 15000 + Number(e.id.slice(2))
  return {
    id: e.id,
    name: e.name,
    kind: e.kind,
    x: e.x + Math.cos(phase),
    z: e.z + Math.sin(phase),
    hp: e.until && e.until <= now ? e.maxHp : e.hp,
    markedMs: Math.max(0, e.marked - now),
    respawnMs: Math.max(0, e.until - now),
    maxHp: e.maxHp,
    level: e.level
  }
}

export class WorldRoom {
  constructor(ctx) {
    this.storage = ctx.storage
    this.sql = ctx.storage.sql
    this.sql
      .exec(`CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, secret TEXT UNIQUE, name TEXT, role TEXT, x REAL,z REAL,cx INTEGER,cz INTEGER,hp INTEGER,maxHp INTEGER,xp INTEGER,level INTEGER,kills INTEGER,rev INTEGER,guard INTEGER DEFAULT 0,ready INTEGER DEFAULT 0,seen INTEGER,sigil TEXT);
      CREATE INDEX IF NOT EXISTS presence ON players(cx,cz,seen DESC);
      CREATE TABLE IF NOT EXISTS enemies(id TEXT PRIMARY KEY,name TEXT,kind TEXT,x REAL,z REAL,hp INTEGER,maxHp INTEGER,level INTEGER,until INTEGER DEFAULT 0,marked INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS elite_counters(enemy TEXT PRIMARY KEY, phase INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS trophies(player TEXT, enemy TEXT, PRIMARY KEY(player,enemy));
      CREATE TABLE IF NOT EXISTS hits(enemy TEXT,player TEXT,time INTEGER,PRIMARY KEY(enemy,player));
      CREATE TABLE IF NOT EXISTS hero_replay(player TEXT NOT NULL,rev INTEGER NOT NULL,entry TEXT NOT NULL,PRIMARY KEY(player,rev));
      CREATE TABLE IF NOT EXISTS receipts(player TEXT,rev INTEGER,body TEXT,PRIMARY KEY(player,rev));
      CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,actor TEXT,target TEXT,action TEXT,amount INTEGER,x REAL,z REAL);
      CREATE INDEX IF NOT EXISTS hero_history ON events(${eventHero},id DESC);
      CREATE TABLE IF NOT EXISTS population(n INTEGER, nextSlot INTEGER);
    `)
    if (!this.rows('PRAGMA table_info(players)').some((column) => column.name === 'sigil')) {
      this.sql.exec('ALTER TABLE players ADD COLUMN sigil TEXT')
    }
    if (!this.first('SELECT n FROM population'))
      this.storage.transactionSync(() => {
        this.sql.exec('INSERT INTO population VALUES(0,0)')
        const points = [
          [6, -5],
          [15, -14],
          [-14, 4]
        ]
        for (const x of [-80, -48, -16, 16, 48, 80])
          for (const z of [-80, -48, -16, 16, 48, 80]) points.push([x, z])
        points.forEach(([x, z], i) => {
          const kind =
            i < 3
              ? ['wraith', 'golem', 'wraith'][i]
              : i % 9 === 0
                ? 'king'
                : i % 2
                  ? 'wraith'
                  : 'golem'
          const level = 1 + Math.floor(Math.hypot(x, z) / 32) + (kind === 'king' ? 2 : 0)
          const hp = (kind === 'king' ? 40 : kind === 'golem' ? 24 : 18) * level
          this.sql.exec(
            'INSERT INTO enemies(id,name,kind,x,z,hp,maxHp,level) VALUES(?,?,?,?,?,?,?,?)',
            'e-' + i,
            kind + ' ' + (i + 1),
            kind,
            x,
            z,
            hp,
            hp,
            level
          )
        })
      })
    // Existing rooms have a population row. Install only missing hunt targets
    // and preserve the current life, mark and respawn clock on every cold start.
    this.storage.transactionSync(() => {
      for (const { id, name, kind, x, z, level } of hunts) {
        const hp = 40 * level
        this.sql.exec(
          'INSERT INTO enemies(id,name,kind,x,z,hp,maxHp,level) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',
          id,
          name,
          kind,
          x,
          z,
          hp,
          hp,
          level
        )
      }
    })
  }
  rows(sql, ...args) {
    return this.sql.exec(sql, ...args).toArray()
  }
  first(sql, ...args) {
    return this.rows(sql, ...args)[0]
  }
  async fetch(req) {
    const url = new URL(req.url)
    const op = url.pathname.slice(1)
    const body = await req.json()
    const token =
      op === 'join'
        ? hex(crypto.getRandomValues(new Uint8Array(32)))
        : req.headers.get('authorization')?.slice(7)
    const hash = token ? await digest(token) : null
    try {
      const data = this.storage.transactionSync(() => {
        const now = Date.now()
        if (op === 'join') {
          const capacity = this.first('SELECT n,nextSlot FROM population')
          if (capacity.n >= 4096) throw new WorldError(503, 'World admission capacity reached.')
          if (capacity.nextSlot > now + 310000)
            throw new WorldError(429, 'World admissions cooling down.')
          const player = 'p-' + crypto.randomUUID()
          const hp = roles[body.role].hp
          this.sql.exec(
            'INSERT INTO players(id,secret,name,role,x,z,cx,cz,hp,maxHp,xp,level,kills,rev,seen) VALUES(?,?,?,?,0,0,4,4,?,?,0,1,0,0,?)',
            player,
            hash,
            body.name,
            body.role,
            hp,
            hp,
            now
          )
          this.sql.exec(
            'UPDATE population SET n=n+1,nextSlot=?',
            Math.max(now, capacity.nextSlot) + 10000
          )
          return { ...this.snapshot(player, now), token }
        }
        if (op === 'watch') {
          const snapshot = this.snapshot(body.id, now)
          if (body.replay)
            snapshot.replay = this.rows(
              'SELECT entry FROM hero_replay WHERE player=? ORDER BY rev',
              body.id
            ).map((row) => JSON.parse(row.entry))
          return snapshot
        }
        const p = this.first('SELECT * FROM players WHERE secret=?', hash)
        if (!p) throw new WorldError(401, 'Invalid bearer.')
        if (op === 'act') this.act(p, body, now)
        if (now - p.seen > 30000) this.sql.exec('UPDATE players SET seen=? WHERE id=?', now, p.id)
        const brief = op === 'act' && url.searchParams.get('brief') === '1'
        return this.snapshot(p.id, now, brief ? body : null)
      })
      return Response.json(data, { status: op === 'join' ? 201 : 200 })
    } catch (e) {
      if (!(e instanceof WorldError)) throw e
      return Response.json({ error: e.message }, { status: e.status })
    }
  }
  snapshot(id, now, briefAction = null) {
    const hero = this.first('SELECT ' + fields + ',guard,ready FROM players WHERE id=?', id)
    if (!hero) throw new WorldError(404, 'Unknown hero.')
    const { guard, ready, ...self } = hero
    const reach = roles[self.role].reach
    const distance = (e) => Math.hypot(self.x - e.x, self.z - e.z)
    // hits is keyed by (enemy, player) and retains at most 32 rows per enemy.
    const cutoff = now - contributionWindowMs
    const credits = new Map(
      this.rows(
        `SELECT enemy, COUNT(*) AS contributors, MAX(CASE WHEN player=? THEN time-? END) AS creditMs
         FROM hits WHERE enemy IN (${huntIds.map(() => '?').join(',')}) AND time>=? GROUP BY enemy`,
        id,
        cutoff,
        ...huntIds,
        cutoff
      ).map((row) => [row.enemy, row])
    )
    const huntStates = new Map()
    const enemies = []
    for (const row of this.rows(enemyQuery)) {
      const enemy = enemyAt(row, now)
      if (huntIds.includes(row.id)) {
        const { hp, maxHp, respawnMs } = enemy
        const credit = credits.get(row.id)
        huntStates.set(row.id, {
          hp,
          maxHp,
          respawnMs,
          contributors: credit?.contributors ?? 0,
          creditMs: credit?.creditMs ?? 0,
          charged: hp > 0 && row.phase === 2
        })
      }
      const range = distance(enemy)
      if (range <= 48)
        enemies.push({
          ...enemy,
          distance: range,
          inRange: range <= reach,
          forecast: enemy.hp ? forecast(self, enemy, row.phase) : null
        })
    }
    const earned = new Set(
      this.rows('SELECT enemy FROM trophies WHERE player=?', id).map((t) => t.enemy)
    )
    const cooldownMs = Math.max(0, ready - now)
    const choices = sigilChoices(self)
    const available = choices.length ? [...actions, 'attune'] : self.hp ? actions : ['rest']
    const canAttack = enemies.some((e) => e.inRange && e.hp > 0)
    // Predicted choices after recovery are useful even on a fresh connection.
    // Transactions still validate the current position, health and timing.
    const afterCooldown = available.filter((a) => !['strike', 'mark'].includes(a) || canAttack)
    const tactics = {
      reach,
      restHp: restHp(self),
      sigils: choices,
      guarding: Boolean(guard),
      cooldownMs,
      xpToLevel: self.level * 50 - self.xp,
      afterCooldown,
      legalActions: cooldownMs ? [] : afterCooldown
    }
    const regions = hunts.map((h) => ({ ...h, ...huntStates.get(h.id), earned: earned.has(h.id) }))
    const cx = cell(self.x)
    const cz = cell(self.z)
    const since = now - 300000
    if (briefAction) {
      // The full scene caps each cell at 32, then takes 32 across all cells.
      // Counting up to 32 across the same nine cells gives the same length.
      const { nearbyPlayers } = this.first(
        `SELECT count(*) AS nearbyPlayers FROM (
           SELECT 1 FROM players WHERE cx IN (?,?,?) AND cz IN (?,?,?)
           AND seen>? AND id!=? LIMIT 32
         )`,
        cx - 1, cx, cx + 1, cz - 1, cz, cz + 1, since, id
      )
      return actionBrief({ self, nearbyPlayers, enemies, tactics, hunts: regions }, briefAction.target)
    }
    const nearby = []
    for (let x = cx - 1; x <= cx + 1; x++)
      for (let z = cz - 1; z <= cz + 1; z++) {
        nearby.push(
          ...this.rows(
            'SELECT ' +
              fields +
              ' FROM players WHERE cx=? AND cz=? AND seen>? AND id!=? ORDER BY seen DESC LIMIT 32',
            x,
            z,
            since,
            id
          )
        )
      }
    const players = nearby.sort((a, b) => distance(a) - distance(b)).slice(0, 32)
    const local = [id, ...players.map((p) => p.id)]
    // Old rooms can still hold 128 events for one player until their next
    // turn. Cap each history on read too. The other participant in a PvE
    // exchange must be the hero itself or a currently visible enemy.
    const visible = enemies.map((e) => e.id)
    const events = this.rows(
      `WITH history AS (
         SELECT *, ${eventHero} AS hero,
               row_number() OVER (PARTITION BY ${eventHero} ORDER BY id DESC) AS position
         FROM events INDEXED BY hero_history
         WHERE ${eventHero} IN (${local.map(() => '?').join(',')})
       )
       SELECT id,actor,target,action,amount,x,z FROM history
       WHERE position <= ? AND (actor=target OR
         (CASE WHEN actor=hero THEN target ELSE actor END) IN (${visible.map(() => '?').join(',')}))
       ORDER BY (hero=?) DESC, id DESC LIMIT 64`,
      ...local,
      historySize,
      ...visible,
      id
    )
      // Restore chronological order for the client's high-water mark.
      .sort((a, b) => a.id - b.id)
      .map((e) => ({ ...e, id: String(e.id) }))
    return { self, players, enemies, events, actions: available, tactics, hunts: regions }
  }
  event(actor, target, action, amount, x, z) {
    this.sql.exec(
      'INSERT INTO events(actor,target,action,amount,x,z) VALUES(?,?,?,?,?,?)',
      actor,
      target,
      action,
      amount,
      x,
      z
    )
    const hero = actor.startsWith('p-') ? actor : target
    this.sql.exec(
      `DELETE FROM events WHERE id IN (
         SELECT id FROM events WHERE ${eventHero}=? ORDER BY id DESC LIMIT -1 OFFSET ?)`,
      hero,
      historySize
    )
  }
  act(p, a, now) {
    // Keep the original four-field receipt encoding for commands from older releases.
    const key = JSON.stringify(
      a.action === 'attune' ? ['attune', a.sigil] : [a.action, a.x, a.z, a.target]
    )
    if (p.rev !== a.rev) {
      if (
        this.first('SELECT body FROM receipts WHERE player=? AND rev=?', p.id, a.rev)?.body === key
      )
        return
      throw new WorldError(409, 'Revision conflict. Inspect current state.')
    }
    if (p.ready > now) throw new WorldError(429, 'Action cooling down.')
    if (!p.hp && a.action !== 'rest') throw new WorldError(409, 'Rest to respawn.')
    const before = replayState(p)
    let combat
    if (a.action === 'move') {
      const dx = a.x - p.x,
        dz = a.z - p.z,
        length = Math.hypot(dx, dz)
      const step = Math.min(1, 12 / (length || 1))
      p.x += dx * step
      p.z += dz * step
      this.event(p.id, p.id, 'move', length * step, p.x, p.z)
    } else if (a.action === 'guard') {
      p.guard = 1
      this.event(p.id, p.id, 'guard', 0, p.x, p.z)
    } else if (a.action === 'attune') {
      if (!sigilChoices(p).includes(a.sigil))
        throw new WorldError(409, 'Sigil unavailable. Inspect tactics.sigils.')
      this.sql.exec('UPDATE players SET sigil=? WHERE id=?', a.sigil, p.id)
      this.event(p.id, p.id, 'attune', 0, p.x, p.z)
    } else if (a.action === 'rest') {
      const heal = restHp(p)
      if (!p.hp) {
        p.x = 0
        p.z = 0
      }
      p.hp += heal
      this.event(p.id, p.id, 'rest', heal, p.x, p.z)
    } else combat = this.fight(p, a, now)
    // The same transaction may already have awarded XP or changed the sigil in SQLite.
    const after = this.first(
      'UPDATE players SET x=?,z=?,cx=?,cz=?,hp=?,guard=?,ready=?,seen=?,rev=rev+1 WHERE id=? RETURNING x,z,hp,xp,level,kills,rev,sigil,guard',
      p.x,
      p.z,
      cell(p.x),
      cell(p.z),
      p.hp,
      p.guard,
      now + (p.hp ? 300 : 3000),
      now,
      p.id
    )
    this.sql.exec(
      'INSERT INTO hero_replay(player,rev,entry) VALUES(?,?,?)',
      p.id,
      after.rev,
      JSON.stringify({ action: a.action, before, after: replayState(after), ...combat })
    )
    this.sql.exec('DELETE FROM hero_replay WHERE player=? AND rev<=?', p.id, after.rev - 24)
    this.sql.exec('INSERT INTO receipts VALUES(?,?,?)', p.id, a.rev, key)
    this.sql.exec('DELETE FROM receipts WHERE player=? AND rev<=?', p.id, a.rev - 16)
  }
  fight(p, a, now) {
    const row = this.first(enemyQuery + ' WHERE enemies.id=?', a.target)
    if (!row) throw new WorldError(404, 'Unknown enemy.')
    const e = enemyAt(row, now)
    if (!e.hp || Math.hypot(p.x - e.x, p.z - e.z) > roles[p.role].reach)
      throw new WorldError(409, 'Enemy unavailable or out of range.')
    const mark = a.action === 'mark'
    const next = forecast(p, e, row.phase)
    const hit = mark ? next.markDamage : next.strikeDamage
    const hunt = hunts.find((h) => h.id === e.id)
    const hp = e.hp - hit
    this.sql.exec(
      'UPDATE enemies SET hp=?,until=?,marked=? WHERE id=?',
      hp,
      hp ? 0 : now + 20000,
      hp ? (mark ? now + 8000 : row.marked) : 0,
      e.id
    )
    this.sql.exec('INSERT OR REPLACE INTO hits VALUES(?,?,?)', e.id, p.id, now)
    this.sql.exec(
      'DELETE FROM hits WHERE enemy=? AND player NOT IN (SELECT player FROM hits WHERE enemy=? ORDER BY (player=?) DESC,time DESC,player LIMIT 32)',
      e.id,
      e.id,
      p.id
    )
    this.event(p.id, e.id, a.action, hit, e.x, e.z)
    const { id, name, kind, x, z, maxHp, level } = e
    const record = {
      foe: { id, name, kind, x, z, hp: e.hp, maxHp, level },
      damage: hit,
      counter: 0
    }
    if (hp) {
      if (hunt)
        this.sql.exec(
          'INSERT OR REPLACE INTO elite_counters(enemy,phase) VALUES(?,?)',
          e.id,
          (row.phase + 1) % 3
        )
      const damage = p.guard ? next.guardedDamage : next.incomingDamage
      p.guard = 0
      p.hp -= damage
      this.event(e.id, p.id, 'strike', damage, p.x, p.z)
      record.counter = damage
      return record
    }
    if (hunt) this.sql.exec('DELETE FROM elite_counters WHERE enemy=?', e.id)
    for (const { player } of this.rows(
      'SELECT player FROM hits WHERE enemy=? AND time>=?',
      e.id,
      now - contributionWindowMs
    )) {
      const firstClear =
        hunt &&
        this.first(
          'INSERT INTO trophies(player,enemy) VALUES(?,?) ON CONFLICT DO NOTHING RETURNING enemy',
          player,
          e.id
        )
      const reward = 25 * e.level + (firstClear ? hunt.bonusXp : 0)
      this.sql.exec(
        'UPDATE players SET xp=xp+?,level=1+CAST((xp+?)/50 AS INTEGER),kills=kills+1 WHERE id=?',
        reward,
        reward,
        player
      )
    }
    this.sql.exec('DELETE FROM hits WHERE enemy=?', e.id)
    return record
  }
}
