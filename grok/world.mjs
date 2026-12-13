import { sceneFragment } from './battle-index.mjs'
import { canSignal, eligibleOwner, guardBasis, guardSignal, openingForecast, watchfireKind, watchfireTrainingOpen } from './watchfire.mjs'
import { runeTrainingOpen } from './rune-rules.mjs'
import { regentId, hallAction, inHall, hallView, bellTurn, forfeitBell, settleBell } from './hunt-hall.mjs'
import { crossings, nearestPass, stride } from './crossings.mjs'
import { lodgeSurvey } from './survey.mjs'
import { lightTable, lightReview, placeLight, stand } from './keep-light.mjs'
import { PartyWaits } from './world-waits.mjs'
import { z } from 'zod'
import { assistTables, payGuests, readAssists, rememberTurn } from './assists.mjs'
import { readSigilRecord, rememberSigil } from './sigil-record.mjs'
import { actionBrief } from './brief.mjs'
import {
  firstContact,
  lessons,
  partyActions,
  partySchema,
  publicParty,
  refuge,
  townAt
} from './encounters.mjs'
import { pilots } from './pilots.mjs'
import { encounterXp, hunts, ordinaryKind } from './regions.mjs'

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
  'SELECT enemies.*, elite_counters.rowid AS exchange, elite_counters.shield, COALESCE(elite_counters.phase,0) AS phase FROM enemies LEFT JOIN elite_counters ON elite_counters.enemy=enemies.id'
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
  role: z.enum(['warden', 'seer', 'ranger']),
  party: partySchema.optional()
})
export const watchSchema = z.strictObject({ id, replay: z.boolean().optional() })
export const actShape = {
  delivery: z.enum(['measured', 'bold']).optional().describe(
    'Optional public style for your own battle Strike only. Pin expectedHero and match the active catalog name and role. No combat effect. Repeat the same choice on an exact retry.'
  ),
  action: z.enum(['move', 'strike', 'guard', 'mark', 'rest', 'attune', 'party', 'engage', 'flee', 'train', 'assign', 'pin_bell', 'mount_pennant', 'keep_light']),
  light: z.strictObject({
    choice: z.enum(['leave', 'answer']),
    generation: z.union([z.literal('initial'), z.uuidv4()])
  }).optional().describe('Only keep_light. Copy the exact reviewed tactics.keepLight.offer with the same expectedHero and rev. No expedition.'),
  party: partySchema.optional(),
  signal: guardSignal,
  watchfire: watchfireKind.optional().describe('Personal lesson in town. Only with train, expectedHero and rev. No member, skill, drill or expedition. Requires inspect_world tactics.watchfire.canTrain. Flare marks the guardian for all for 8s. Shelter prepares Cover against the next counter on Strike or Mark. Learn one or switch freely.'),
  guardCall: z.union([z.literal('ask'), z.uuid()]).optional().describe('Captain only, pin expectedHero. Attach ask to an eligible Strike/Mark, or the exact private answer key to Guard without a target.'),
  shieldQuote: z.strictObject({damage: z.number().int().nonnegative(), cost: z.number().int().nonnegative()}).optional().describe("Required with guardCall. Copy the reviewed damage and HP cost. Guard deals zero outgoing damage."),
  opener: z.enum(pilots.map(pilot => pilot.name)).optional().describe('On deliberate L4+ engage only, choose one active companion by alias. Pin expectedHero. Omit for captain first.'),
  member: z.enum(pilots.map((pilot) => pilot.name)).optional(),
  controller: id.nullable().optional(),
  skill: z.enum(Object.values(lessons).flat()).optional(),
  drill: z.strictObject({
    hero: id, rev, level: z.number().int().positive(), hp: z.number().int().positive(),
    sigil: z.enum(sigils).nullable()
  }).optional().describe('For confirmed Crownfall or First Command training, copy the basis from the private rehearsal.'),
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
  if (a.light || a.action === 'keep_light')
    return a.action === 'keep_light' && !!a.light && Object.keys(a).every(k => ['action','rev','light'].includes(k))
  const move = a.action === 'move'
  if (a.watchfire) return a.action === 'train' && Object.keys(a).every(k => ['action','rev','watchfire'].includes(k))
  const combat = ['strike', 'mark', 'engage'].includes(a.action)
  return (
    (!a.delivery || a.action === 'strike') &&
    (!a.signal || (a.action === 'guard' && !a.guardCall)) &&
    (!!a.guardCall === !!a.shieldQuote) &&
    (!a.guardCall || (a.guardCall === 'ask' ? ['strike','mark'].includes(a.action) : a.action === 'guard')) &&
    (!a.opener || a.action === 'engage') &&
    (a.party !== undefined) === (a.action === 'party') &&
    (a.sigil !== undefined) === (a.action === 'attune') &&
    (a.member !== undefined) === (a.action === 'assign' || a.action === 'train') &&
    (a.action !== 'train' || lessons[a.member]?.includes(a.skill)) &&
    (!a.drill || (a.action === 'train' && ['Ironwright', 'Marshal'].includes(a.member) && a.rev === a.drill.rev)) &&
    (a.action !== 'train' || a.member !== 'Marshal' || !!a.drill) &&
    (a.controller !== undefined) === (a.action === 'assign') &&
    (a.skill !== undefined) === (a.action === 'train') &&
    (a.x !== undefined) === move &&
    (a.z !== undefined) === move &&
    (a.target !== undefined) === combat
  )
})
export const companionShape = {
  captain: id,
  rev,
  action: z.enum(['strike', 'mark', 'guard', 'rest']),
  signal: guardSignal,
  delivery: actShape.delivery,
  target: actShape.target
}
export const companionSchema = z.strictObject(companionShape).refine(
  (a) => (!a.delivery || a.action === 'strike') &&
    (!a.signal || a.action === 'guard') &&
    (a.target !== undefined) === (a.action === 'strike' || a.action === 'mark')
)
const actions = ['move', 'strike', 'guard', 'mark', 'rest']
const expeditionActions = battle => battle ? ['strike', 'mark', 'guard', 'rest', 'flee'] : ['move', 'engage', 'attune', 'rest']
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
// Only explicitly unspent expedition decisions can ask the caller to reconsider.
class Replan extends WorldError {}

function receiptFields(a, grant) {
  if (a.signal) {
    const {kind,learnedRev,captain,rev,target,hp,cost,binding} = a.signal
    return ['watchfire',grant?.guest,grant?.granted,kind,learnedRev,captain,rev,target,hp,cost,binding]
  }
  if (a.watchfire) return ['watchfire-train',a.watchfire]
  if (grant) return ['companion', grant.guest, grant.granted, a.action, a.target]
  if (a.guardCall) return ['shield', a.guardCall, a.action, a.target, a.shieldQuote?.damage, a.shieldQuote?.cost]
  if (a.opener) return ['engage', a.target, a.opener]
  switch (a.action) {
    case 'keep_light': return ['keep_light', a.light.choice, a.light.generation]
    case 'assign': return ['assign', a.member, a.controller]
    case 'party': return ['party', a.party]
    case 'train': return a.drill
      ? ['train', a.member, a.skill, a.drill.hero, a.drill.rev, a.drill.level, a.drill.hp, a.drill.sigil]
      : ['train', a.member, a.skill]
    case 'attune': return ['attune', a.sigil]
    default: return [a.action, a.x, a.z, a.target] // Preserve legacy command receipts.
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
function forecast(hero, enemy, phase, activeRole, setup, skill) {
  const charged = phase === 2
  // A capped hit cannot be inverted by subtracting the temporary bonus.
  const strike =
    roles[activeRole ?? hero.role].hit + hero.level - 1 + (hero.sigil === 'ember' ? 4 : 0)
  const mark = 3 + hero.level - 1 + (activeRole === 'seer' ? 3 : 0)
  const marked = enemy.markedMs > 0
  const markedStrike = activeRole === 'ranger' ? 8 : 4
  const spring = setup === 'wellspring' ? 6 : 0
  const quarry = skill === 'quarry' && enemy.hp * 2 <= enemy.maxHp ? 4 : 0
  const strikeBase = strike + quarry + spring + (setup === 'challenge' ? 6 : 0)
  const strikeWithoutMark = strikeBase + (setup === 'trace' ? markedStrike : 0)
  const dawn = skill === 'dawn' && enemy.hp === enemy.maxHp ? 6 : 0
  const markWithoutMark = mark + dawn + spring + (setup === 'volley' ? 8 : 0)
  const incoming = enemy.level * (charged ? 8 : 4)
  const guarded = charged ? Math.ceil(incoming / 4) : Math.max(1, incoming - 6)
  const ward = hero.sigil === 'stone' ? 3 : 0
  const vanguard = skill === 'vanguard' && enemy.hp === enemy.maxHp
  const attack = hero.guard || vanguard ? guarded : incoming
  const normalRest = hero.guard ? guarded : incoming
  const rest = skill === 'regroup' && charged ? Math.min(normalRest, 4 * enemy.level) : normalRest
  const attackCost = Math.min(hero.hp, Math.max(1, attack - ward - (setup === 'cover' ? 6 : 0)))
  const ordinaryCost = Math.min(hero.hp, Math.max(1, normalRest - ward - (setup === 'cover' ? 6 : 0)))
  // Equal costs and guaranteed finishes must not identify an unused private lesson.
  const discounted = vanguard && attackCost < ordinaryCost &&
    Math.min(strikeWithoutMark, markWithoutMark) < enemy.hp
  const ordinaryMark = hero.guard ? Math.max(1, 4 * enemy.level - 6) : 4 * enemy.level
  const duskCost = Math.min(attackCost, Math.max(1, ordinaryMark - ward - (setup === 'cover' ? 6 : 0)))
  const prediction = {
    ...(skill === 'dusk' && charged && duskCost < attackCost && markWithoutMark < enemy.hp && { markCounterDamage: duskCost }),
    strikeDamage: Math.min(enemy.hp, marked ? strikeBase + markedStrike : strikeWithoutMark),
    markDamage: Math.min(enemy.hp, markWithoutMark + (marked ? 4 : 0)),
    ...(marked && {
      unmarkedStrikeDamage: Math.min(enemy.hp, strikeWithoutMark),
      unmarkedMarkDamage: Math.min(enemy.hp, markWithoutMark)
    }),
    incomingDamage: Math.min(hero.hp, Math.max(1, incoming - ward)),
    guardedDamage: Math.min(hero.hp, Math.max(1, guarded - ward)),
    ...(activeRole && {
      restCounterDamage: Math.min(
        hero.hp + restHp(hero),
        Math.max(1, rest - ward)
      )
    }),
    ...((setup === 'cover' || discounted) && { attackCounterDamage: discounted ? attackCost : ordinaryCost }),
    charged,
    moveName: counters[enemy.kind][charged ? 1 : 0]
  }
  const attackCounter = prediction.attackCounterDamage ?? (hero.guard ? prediction.guardedDamage : prediction.incomingDamage)
  if ((skill === 'trace' || skill === 'challenge') && enemy.hp > prediction.markDamage && hero.hp > attackCounter)
    prediction.prepares = { mark: skill }
  if (skill === 'volley' && (marked || setup === 'trace') && enemy.hp > prediction.strikeDamage && hero.hp > attackCounter)
    prediction.prepares = { strike: skill }
  if (skill === 'cover' && hero.hp > prediction.guardedDamage)
    prediction.prepares = { guard: skill }
  if (skill === 'wellspring' && hero.hp + restHp(hero) > prediction.restCounterDamage)
    prediction.prepares = { rest: skill }
  return prediction
}

function counterCost(f, action, guarding) {
  if (action === 'mark' && f.markCounterDamage !== undefined) return f.markCounterDamage
  if (action === 'rest') return f.restCounterDamage
  if (action === 'guard') return f.guardedDamage
  return f.attackCounterDamage ?? (guarding ? f.guardedDamage : f.incomingDamage)
}

function askMoves(p, e, phase, f) {
  if (phase !== 1) return []
  return ['strike', 'mark'].filter(action =>
    e.hp > f[action + 'Damage'] && p.hp > counterCost(f, action, p.guard))
}

function trainingBasis(hero) {
  return { hero: hero.id, rev: hero.rev, hp: hero.hp, level: hero.level, sigil: hero.sigil }
}

function firstCommand(hero, mode) {
  if (
    !mode?.town ||
    mode.battle ||
    !hero.hp ||
    !hero.sigil ||
    hero.level < 3 ||
    hero.xp < 100 ||
    !Object.hasOwn(mode.training, 'Marshal') ||
    (!mode.training.Marshal && mode.town !== 'Cinderwatch')
  )
    return
  const seats = mode.party.map(({ name, role }) => ({ name, role }))
  const chargedTurns = []
  for (let turn = 1; turn <= 12; turn += seats.length) if (turn % 3 === 0) chargedTurns.push(turn)

  function practice(lesson, opening, firstAction) {
    const captain = { ...hero, hp: opening ? hero.maxHp : 13, guard: 0 }
    const foe = { kind: 'wraith', level: 3, maxHp: 120, hp: opening ? 120 : 33, markedMs: 0 }
    const results = []
    let phase = opening ? 0 : 2,
      setup = null
    for (let turn = 0; turn < (opening ? 2 : 3); turn++) {
      const slot = turn % seats.length
      const actor = seats[slot]
      const action = turn === 0 ? firstAction : 'strike'
      const f = forecast(
        captain,
        foe,
        phase,
        actor.role,
        setup,
        slot === 0 ? lesson : mode.training[actor.name]
      )
      if (action === 'rest') captain.hp += restHp(captain)
      if (action === 'strike') foe.hp -= f.strikeDamage
      if (foe.hp) captain.hp -= counterCost(f, action, false)
      results.push([captain.hp, foe.hp])
      if (!foe.hp || !captain.hp) break
      setup = f.prepares?.[action]
      phase = (phase + 1) % 3
    }
    return results
  }
  return {
    basis: trainingBasis(hero),
    seats,
    chargedTurns,
    opening: {
      vanguard: practice('vanguard', true, 'strike'),
      regroup: practice('regroup', true, 'strike')
    },
    rescue: {
      vanguard: practice('vanguard', false, 'rest'),
      guard: practice(null, false, 'guard'),
      regroup: practice('regroup', false, 'rest')
    }
  }
}

// Timing, opponent and opening phase belong to this rehearsal, independent of the live hunt.
function crownfallDrill(hero, mode) {
  if (
    !mode ||
    mode.town !== 'Cinderwatch' ||
    mode.battle ||
    !hero.hp ||
    hero.level < 3 ||
    mode.party.length < 2 ||
    !Object.hasOwn(mode.training, 'Ironwright')
  )
    return
  const iron = mode.party.findIndex(m => m.name === 'Ironwright' && m.role === 'warden')
  if (iron < 0) return
  const seat = (iron + 1) % mode.party.length
  const partner = mode.party[seat]
  const start = { ...hero, guard: 0 }
  const foe = { kind: 'king', level: 2, hp: 26, maxHp: 80, markedMs: 0 }

  function practice(skill, elapsed) {
    const guarding = skill === 'cover'
    const first = forecast(start, foe, 1, 'warden', null, skill)
    const foeHp = foe.hp - (guarding ? 0 : first.markDamage)
    if (!foeHp) return [start.hp, 0]
    const hp = start.hp - (guarding ? first.guardedDamage : first.incomingDamage)
    if (!hp) return [0, foeHp]
    const setup = first.prepares?.[guarding ? 'guard' : 'mark']
    const next = forecast(
      { ...start, hp },
      { ...foe, hp: foeHp, markedMs: guarding ? 0 : 8000 - elapsed },
      2,
      partner.role,
      setup,
      mode.training[partner.name]
    )
    const remaining = foeHp - next.strikeDamage
    return [remaining ? hp - (next.attackCounterDamage ?? next.incomingDamage) : hp, remaining]
  }
  const rows = {}
  for (const skill of lessons.Ironwright) {
    rows[skill] = { early: practice(skill, 7999), late: practice(skill, 8000) }
  }
  function recommend(limit) {
    // Prefer more finishes among safe choices. Retain an existing lesson on equal finishes.
    const options = Object.entries(rows)
      .map(([skill, { early, late }]) => ({
        skill,
        hp: Math.min(early[0], late[0]),
        wins: Number(early[1] === 0) + Number(late[1] === 0)
      }))
      .filter(row => row.hp > 0 && start.hp - row.hp <= limit)
    const learned = mode.training.Ironwright
    options.sort(
      (a, b) =>
        b.wins - a.wins || Number(b.skill === learned) - Number(a.skill === learned) || b.hp - a.hp
    )
    return options[0]?.skill ?? null
  }
  return {
    seat,
    ...rows,
    recommend: { protect: recommend(10), press: recommend(Infinity) },
    basis: trainingBasis(hero)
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
    this.waits = new PartyWaits()
    this.storage = ctx.storage
    this.sql = ctx.storage.sql
    this.sql
      .exec(`CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, secret TEXT UNIQUE, name TEXT, role TEXT, x REAL,z REAL,cx INTEGER,cz INTEGER,hp INTEGER,maxHp INTEGER,xp INTEGER,level INTEGER,kills INTEGER,rev INTEGER,guard INTEGER DEFAULT 0,ready INTEGER DEFAULT 0,seen INTEGER,sigil TEXT);
      CREATE INDEX IF NOT EXISTS presence ON players(cx,cz,seen DESC);
      CREATE TABLE IF NOT EXISTS enemies(id TEXT PRIMARY KEY,name TEXT,kind TEXT,x REAL,z REAL,hp INTEGER,maxHp INTEGER,level INTEGER,until INTEGER DEFAULT 0,marked INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS parties(player TEXT PRIMARY KEY, companions TEXT NOT NULL, target TEXT, life INTEGER, turn INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS controllers(captain TEXT NOT NULL, member TEXT NOT NULL, hero TEXT NOT NULL, granted INTEGER NOT NULL, PRIMARY KEY(captain,member));
      CREATE TABLE IF NOT EXISTS elite_counters(enemy TEXT PRIMARY KEY, phase INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS bell_contract(player TEXT PRIMARY KEY,status TEXT NOT NULL,life INTEGER NOT NULL DEFAULT -1,guarded INTEGER NOT NULL DEFAULT 0,hit INTEGER,forfeited INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS trophies(player TEXT, enemy TEXT, PRIMARY KEY(player,enemy));
      CREATE TABLE IF NOT EXISTS hits(enemy TEXT,player TEXT,time INTEGER,PRIMARY KEY(enemy,player));
      CREATE TABLE IF NOT EXISTS companion_credit(enemy TEXT,life INTEGER,captain TEXT,guest TEXT,time INTEGER,PRIMARY KEY(enemy,life,captain,guest));
      ${assistTables}
      ${lightTable}
      CREATE TABLE IF NOT EXISTS sigil_record(player TEXT PRIMARY KEY,rev INTEGER NOT NULL,choice TEXT,moments TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS hero_replay(player TEXT NOT NULL,rev INTEGER NOT NULL,entry TEXT NOT NULL,PRIMARY KEY(player,rev));
      CREATE TABLE IF NOT EXISTS watchfire_room(id INTEGER PRIMARY KEY CHECK(id=1),salt TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS watchfire(player TEXT PRIMARY KEY, kind TEXT NOT NULL, learnedRev INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS rune_memory(player TEXT PRIMARY KEY,partyFact TEXT,personalFact TEXT);
      CREATE TABLE IF NOT EXISTS receipts(player TEXT,rev INTEGER,body TEXT,PRIMARY KEY(player,rev));
      CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,actor TEXT,target TEXT,action TEXT,amount INTEGER,x REAL,z REAL);
      CREATE INDEX IF NOT EXISTS hero_history ON events(${eventHero},id DESC);
      CREATE TABLE IF NOT EXISTS population(n INTEGER, nextSlot INTEGER);
    `)
    this.watchfireKey = (this.first('SELECT salt FROM watchfire_room WHERE id=1') ??
      this.first('INSERT INTO watchfire_room VALUES(1,hex(randomblob(32))) RETURNING salt')).salt
    if (!this.rows('PRAGMA table_info(players)').some((column) => column.name === 'sigil')) {
      this.sql.exec('ALTER TABLE players ADD COLUMN sigil TEXT')
    }
    if (!this.rows('PRAGMA table_info(enemies)').some((column) => column.name === 'life'))
      this.sql.exec('ALTER TABLE enemies ADD COLUMN life INTEGER NOT NULL DEFAULT 0')
    const partyColumns = this.rows('PRAGMA table_info(parties)').map((column) => column.name)
    for (const alias of Object.keys(lessons)) {
      const column = alias.toLowerCase()
      if (!partyColumns.includes(column)) this.sql.exec('ALTER TABLE parties ADD COLUMN ' + column + ' TEXT')
    }
    if (!partyColumns.includes('answeredRev')) this.sql.exec('ALTER TABLE parties ADD COLUMN answeredRev INTEGER')
    if (!this.rows('PRAGMA table_info(elite_counters)').some(column => column.name === 'shield'))
      this.sql.exec('ALTER TABLE elite_counters ADD COLUMN shield TEXT')
    if (!partyColumns.includes('runeRev')) this.sql.exec('ALTER TABLE parties ADD COLUMN runeRev INTEGER NOT NULL DEFAULT 0')
    if (!partyColumns.includes('openingSlot')) this.sql.exec('ALTER TABLE parties ADD COLUMN openingSlot INTEGER NOT NULL DEFAULT 0')
    if (!this.rows('PRAGMA table_info(events)').some(column => column.name === 'companion'))
      this.sql.exec('ALTER TABLE events ADD COLUMN companion TEXT')
    if (!this.rows('PRAGMA table_info(events)').some(column => column.name === 'signal'))
      this.sql.exec('ALTER TABLE events ADD COLUMN signal TEXT')
    if (!partyColumns.includes('setup')) this.sql.exec('ALTER TABLE parties ADD COLUMN setup TEXT')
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
          const kind = ordinaryKind(i)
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
  finishReason(p, startRev, startKills) {
    if (startRev > p.rev || startKills > p.kills) throw new WorldError(409, 'Baseline is in the future.')
    if (!p.hp) return 'captain_down'
    if (p.kills - startKills >= 2) return 'kill_limit'
    if (p.rev - startRev >= 24) return 'revision_limit'
    if (this.first('SELECT learnedRev FROM watchfire WHERE player=?', p.id)?.learnedRev > startRev) return 'training_changed'
    if (this.first('SELECT runeRev FROM parties WHERE player=?', p.id)?.runeRev > startRev) return 'rune_changed'
    if (this.first('SELECT placedRev FROM keep_lights WHERE player=? AND placedRev>?', p.id, startRev)) return 'light_changed'
    // At most 23 accepted actions since the baseline, all within replay retention.
    const stop = this.first(
      `SELECT json_extract(entry,'$.action') AS action FROM hero_replay
       WHERE player=? AND rev>? AND (json_extract(entry,'$.action') IN ('party','assign','train')
       OR json_extract(entry,'$.after.hp')=0) ORDER BY rev LIMIT 1`, p.id, startRev
    )
    if (stop?.action === 'party') return 'party_changed'
    if (stop?.action === 'assign') return 'assignment_changed'
    if (stop?.action === 'train') return 'training_changed'
    return stop ? 'captain_down' : null
  }
  waitForTurn(hash, caller, { captain, startRev, startKills, waitMs = 15000 }) {
    const hero = this.first('SELECT id FROM players WHERE secret=?', hash)
    if (!hero) throw new WorldError(401, 'Invalid bearer.')
    if (caller !== hero.id) throw new WorldError(409, 'Expected hero does not match bearer.')
    const check = () => {
      const guest = caller !== captain
      if (guest) {
        const grant = this.first('SELECT granted FROM controllers WHERE captain=? AND hero=?', captain, caller)
        // granted stores the input revision. The assignment first exists at granted + 1.
        if (!grant || grant.granted >= startRev) throw new WorldError(403, 'Assignment unavailable for this baseline.')
      }
      const p = this.first('SELECT ' + fields + ' FROM players WHERE id=?', captain)
      const mode = this.partyState(p)
      const seat = mode?.battle && mode.party[mode.battle.slot]
      const controller = seat?.controlled && mode.controllers[seat.name]
      const reason = this.finishReason(p, startRev, startKills)
      if (reason || (guest ? controller === caller : !controller)) {
        const status = reason ? { status: 'finished', reason } : {
          status: 'ready', expedition: { startRev, startKills, battleTarget: mode?.battle?.target ?? null }
        }
        const snapshot = this.snapshot(captain, Date.now())
        if (!reason) {
          // Start from the range-checked forecast, never add verbs the snapshot withheld.
          const allowed = expeditionActions(mode?.battle)
          const { tactics } = snapshot
          snapshot.actions = tactics.afterCooldown.filter(action =>
            allowed.includes(action) && (!guest || companionShape.action.options.includes(action)))
          tactics.afterCooldown = snapshot.actions
          tactics.legalActions = tactics.legalActions.filter(action => snapshot.actions.includes(action))
        }
        return { result: { ...status, ...snapshot } }
      }
      return { target: mode?.battle?.target }
    }
    return this.waits.wait(caller, captain, waitMs, check, () => new WorldError(429, 'Too many pending turn waits.'))
  }
  publicReplay(id) {
    return this.rows(
      'SELECT entry FROM hero_replay WHERE player=? ORDER BY rev',
      id
    ).map((row) => {
      const entry = JSON.parse(row.entry)
      // Older rooms can contain the reserve alias and skill on a training entry.
      if (entry.action !== 'train') return entry
      const { action, before, after } = entry
      return { action, before, after }
    })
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
      if (op === 'await') return Response.json(await this.waitForTurn(hash, req.headers.get('x-expected-hero'), body))
      const changed = new Set()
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
          if (body.party) this.setParty(player, body.name, body.party)
          return { ...this.snapshot(player, now, { owner: true }), token }
        }
        if (op === 'watch') {
          const snapshot = this.snapshot(body.id, now, { sigilHistory: true })
          if (body.replay) snapshot.replay = this.publicReplay(body.id)
          return snapshot
        }
        const p = this.first('SELECT * FROM players WHERE secret=?', hash)
        if (!p) throw new WorldError(401, 'Invalid bearer.')
        // A public ID can narrow the bearer to a watched save, never grant access.
        const expected = req.headers.get('x-expected-hero')
        if ((body.action === 'keep_light' || hallAction(body.action) || body.guardCall || body.signal || body.watchfire || body.opener || (body.action === 'train' && body.member === 'Runekeeper')) && !expected) throw new WorldError(400, 'Pin the captain with expectedHero.')
        if (body.expedition && !expected) throw new WorldError(400, 'An expedition requires expectedHero.')
        if (expected && expected !== p.id)
          throw new WorldError(409, 'This token belongs to a different hero. Stop this quest.')
        if (body.delivery && (!expected || !pilots.some(hero => hero.name === p.name && hero.role === p.role)))
          throw new WorldError(409, 'Delivery requires your own pinned catalog pilot.')
        if (op === 'companion') {
          if (!expected || expected !== p.id) throw new WorldError(403, 'Guest identity required.')
          const grant = this.first(
            'SELECT member,granted FROM controllers WHERE captain=? AND hero=?', body.captain, p.id
          )
          if (!grant || (body.delivery && grant.member !== p.name)) throw new WorldError(403, 'No active assignment.')
          const captain = this.first('SELECT * FROM players WHERE id=?', body.captain)
          this.act(captain, body, now, changed, { ...grant, guest: p.id })
          return this.snapshot(captain.id, now)
        }
        if (op === 'act')
          this.act(p, body, now, changed, null, url.searchParams.get('mcp') === '1' ? 'act_in_world' : '/world/act')
        if (now - p.seen > 30000) this.sql.exec('UPDATE players SET seen=? WHERE id=?', now, p.id)
        const brief = op === 'act' && url.searchParams.get('brief') === '1'
        const snapshot = this.snapshot(p.id, now, { owner: true, inspect: op === 'look', briefAction: brief ? body : null })
        // One explicit card render uses the same bounded public history as
        // a spectator. Routine inspections and scripted turns do not read it.
        if (op === 'look' && p.rev && url.searchParams.get('scene') === '1')
          snapshot.scene = sceneFragment(this.publicReplay(p.id))
        return snapshot
      })
      if (changed.size) this.waits.committed(changed)
      return Response.json(data, { status: op === 'join' ? 201 : 200 })
    } catch (e) {
      if (!(e instanceof WorldError)) throw e
      const replan = body.expedition && e instanceof Replan
      return Response.json({ error: e.message, ...(replan && { replan: true }) }, { status: e.status })
    }
  }
  setParty(id, leader, names) {
    if (names.some((name) => name.toLowerCase() === leader.toLowerCase()))
      throw new WorldError(400, 'Leader already occupies slot zero.')
    this.sql.exec('DELETE FROM controllers WHERE captain=?', id)
    this.sql.exec(
      'INSERT INTO parties(player,companions) VALUES(?,?) ON CONFLICT(player) DO UPDATE SET companions=excluded.companions',
      id,
      JSON.stringify(names)
    )
  }
  partyState(hero) {
    const row = this.first(
      'SELECT p.companions,p.openingSlot,p.turn,p.answeredRev,p.glasswing,p.ironwright,p.pathfinder,p.runekeeper,p.marshal,p.setup,e.id AS target FROM parties p LEFT JOIN enemies e ON e.id=p.target AND e.life=p.life WHERE p.player=?',
      hero.id
    )
    const mode = publicParty(hero, row)
    if (!mode) return null
    mode.answered = row.answeredRev === hero.rev
    const assignments = this.rows('SELECT member,hero FROM controllers WHERE captain=?', hero.id)
    mode.controllers = Object.fromEntries(assignments.map((row) => [row.member, row.hero]))
    mode.party = mode.party.map((m) => Object.hasOwn(mode.controllers, m.name) ? { ...m, controlled: true } : m)
    return mode
  }
  openShield(row, now) {
    if (!row.shield || row.phase !== 2 || !row.hp) return null
    const call = JSON.parse(row.shield)
    if (call.until <= now || call.life !== row.life) return null
    const present = this.first(
      'SELECT 1 FROM players p JOIN parties t ON t.player=p.id WHERE p.id=? AND p.rev=? AND p.hp>0 AND t.target=? AND t.life=?',
      call.caller, call.rev, row.id, row.life)
    return present ? call : null
  }
  startBattle(id, target, slot = 0) {
    this.sql.exec(
      'UPDATE parties SET target=?,life=(SELECT life FROM enemies WHERE id=?),turn=1,openingSlot=?,setup=NULL WHERE player=?',
      target,
      target,
      slot,
      id
    )
    return { battle: { target, turn: 1, slot } }
  }
  snapshot(id, now, { briefAction = null, owner = false, inspect = false, sigilHistory = inspect } = {}) {
    const hero = this.first('SELECT ' + fields + ',guard,ready FROM players WHERE id=?', id)
    if (!hero) throw new WorldError(404, 'Unknown hero.')
    const { guard, ready, ...self } = hero
    const mode = this.partyState(self)
    const training = mode?.training
    const memory = this.first('SELECT partyFact,personalFact FROM rune_memory WHERE player=?', id)
    const partyView = mode && { party: mode.party, town: mode.town, battle: mode.battle,
      ...(memory?.partyFact && { lastPartyRune: JSON.parse(memory.partyFact) }) }
    const actor = mode?.battle && mode.party[mode.battle.slot]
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
    const shield = owner && mode?.answered ? { answered: true } : {}
    const lesson = owner && inspect && eligibleOwner(hero) && this.first('SELECT kind,learnedRev FROM watchfire WHERE player=?', id)
    const canTrain = Boolean(owner && inspect && watchfireTrainingOpen && eligibleOwner(hero) && mode?.town &&
      !mode.battle && hero.hp && hero.ready <= now)
    const formation = {}
    let regent
    for (const row of this.rows(enemyQuery)) {
      if (row.id === regentId) regent = row
      const enemy = enemyAt(row, now)
      const call = this.openShield(row, now)
      if (huntIds.includes(row.id)) {
        const { hp, maxHp, respawnMs } = enemy
        const credit = credits.get(row.id)
        huntStates.set(row.id, {
          hp,
          maxHp,
          respawnMs,
          ...(call && { guardCallMs: call.until - now }),
          contributors: credit?.contributors ?? 0,
          creditMs: credit?.creditMs ?? 0,
          charged: hp > 0 && row.phase === 2
        })
      }
      const range = distance(enemy)
      if (range > 48) continue
      const target = mode?.battle?.target === enemy.id
      const prediction = enemy.hp ? forecast(hero, enemy, row.phase, actor?.role,
        target ? mode.battle.setup : null, target ? training[actor.name] : null) : null
      if (huntIds.includes(row.id) && enemy.hp && mode) {
        if (target) {
          const basis = guardBasis(hero, row, prediction, now, this.watchfireKey)
          if (basis) prediction.guardBasis = basis
        } else if (lesson && !mode.battle && hero.hp && range <= reach) {
          const opening = openingForecast(mode, hero, row.phase)
          // On turn one only slot zero can put this owner on the charge.
          // Later seats depend on still-unknown intervening combat actions.
          if (opening.turn === 1 && !canSignal(hero, forecast(hero, enemy, row.phase, hero.role, null, training[hero.name])))
            opening.openers = []
          formation[row.id] = opening
        }
      }
      if (owner && target && self.hp && prediction && !actor.controlled && huntIds.includes(row.id)) {
        const ask = askMoves(hero, enemy, row.phase, prediction)
        if (ask.length) {
          shield.ask = ask
          shield.quotes = Object.fromEntries(ask.map(action => [action, {
            damage: prediction[action + 'Damage'], cost: counterCost(prediction, action, hero.guard)
          }]))
        }
        if (call && call.caller !== id && self.hp > prediction.guardedDamage) {
          shield.answer = { key: call.key, cost: prediction.guardedDamage,
            nextSlot: (mode.battle.slot + 1) % mode.party.length, setup: mode.battle.setup ?? null }
        }
      }
      // Unplayed training choices are private. Everyone sees actual damage and committed setups.
      if (!owner && prediction) delete prediction.prepares
      enemies.push({ ...enemy, distance: range, inRange: mode?.battle ? target : range <= reach, forecast: prediction })
    }
    const earned = new Set(
      this.rows('SELECT enemy FROM trophies WHERE player=?', id).map((t) => t.enemy)
    )
    const cooldownMs = Math.max(0, ready - now)
    const choices = mode?.battle ? [] : sigilChoices(self)
    const available = mode
      ? partyActions(self, mode, choices)
      : choices.length
        ? [...actions, 'attune']
        : self.hp
          ? actions
          : ['rest']
    const atHall = inHall(self, mode)
    const contract = owner && mode && this.first('SELECT * FROM bell_contract WHERE player=?', id)
    const hall = owner && mode && hallView(contract, regent, now, cutoff, atHall)
    if (atHall && owner) {
      if (!contract) available.push('pin_bell')
      if (contract?.status === 'won') available.push('mount_pennant')
    }
    const canAttack = enemies.some((e) => e.inRange && e.hp > 0)
    // Predicted choices after recovery are useful even on a fresh connection.
    // Transactions still validate the current position, health and timing.
    const afterCooldown = available.filter(
      (a) => !['strike', 'mark', 'engage'].includes(a) || canAttack
    )
    const drill = owner && inspect && crownfallDrill(self, mode)
    const command = owner && inspect && firstCommand(self, mode)
    const survey = owner && inspect && lodgeSurvey(self, mode, enemies)
    const regions = hunts.map((h) => ({ ...h, ...huntStates.get(h.id), earned: earned.has(h.id) }))
    const routes = owner && inspect && crossings(self, mode, reach, regions, enemies)
    const assists = owner && inspect && readAssists(this.sql, id)
    const keepLight = !briefAction && stand(this)
    const review = owner && inspect && lightReview(this, keepLight, hero, mode, now, earned.has('e-39'))
    if (review?.offer) {
      available.push('keep_light')
      afterCooldown.push('keep_light')
    }
    const tactics = {
      ...(review && { keepLight: review }),
      ...(assists && { assists }),
      ...((lesson || canTrain) && { watchfire: { kind: null, learnedRev: null, ...lesson, canTrain, formation } }),
      ...(routes && { crossings: routes }),
      ...(Object.keys(shield).length && { shield }),
      ...(hall && { huntHall: hall }),
      ...(survey && { survey }),
      reach,
      restHp: restHp(self),
      sigils: choices,
      ...(owner && inspect && memory?.personalFact && { lastRune: JSON.parse(memory.personalFact) }),
      ...(owner && training && { training }),
      ...(drill && { drill }),
      ...(command && { firstCommand: command }),
      ...(owner && mode && { controllers: mode.controllers }),
      guarding: Boolean(guard),
      cooldownMs,
      xpToLevel: self.level * 50 - self.xp,
      afterCooldown,
      legalActions: cooldownMs ? [] : afterCooldown
    }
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
        cx - 1,
        cx,
        cx + 1,
        cz - 1,
        cz,
        cz + 1,
        since,
        id
      )
      return actionBrief(
        { self, nearbyPlayers, enemies, tactics, hunts: regions, ...partyView },
        briefAction.target
      )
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
       SELECT id,actor,target,action,amount,x,z,companion,signal FROM history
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
      .map(({ companion, signal, ...e }) => {
        const event = { ...e, id: String(e.id) }
        // NULL is legacy or field play. Record captain turns without copying a free-form name.
        if (signal) event.signal = signal
        if (companion === '') event.captainTurn = true
        else if (companion) event.companion = companion
        return event
      })
    const sigilRecord = sigilHistory && readSigilRecord(this, self)
    return { keepLight, ...(sigilRecord && { sigilRecord }), self, players, enemies, events, actions: available, tactics, hunts: regions, ...partyView }
  }
  event(actor, target, action, amount, x, z, companion = null, signal = null) {
    this.sql.exec(
      'INSERT INTO events(actor,target,action,amount,x,z,companion,signal) VALUES(?,?,?,?,?,?,?,?)',
      actor,
      target,
      action,
      amount,
      x,
      z,
      companion, signal
    )
    const hero = actor.startsWith('p-') ? actor : target
    this.sql.exec(
      `DELETE FROM events WHERE id IN (
         SELECT id FROM events WHERE ${eventHero}=? ORDER BY id DESC LIMIT -1 OFFSET ?)`,
      hero,
      historySize
    )
  }
  act(p, a, now, changed, grant, route) {
    const window = a.expedition
    const lighting = a.action === 'keep_light'
    if (lighting && (window || grant)) throw new WorldError(409, 'Use your own save outside an expedition.')
    if (a.guardCall && (grant || window))
      throw new WorldError(409, 'Shield Calls are independent captain decisions.')
    const fields = receiptFields(a, grant)
    if (a.delivery) fields.push('delivery', a.delivery)
    const key = JSON.stringify(window
      ? ['expedition', window.startRev, window.startKills, window.battleTarget, fields]
      : fields)
    if (p.rev !== a.rev) {
      if (
        this.first('SELECT body FROM receipts WHERE player=? AND rev=?', p.id, a.rev)?.body === key
      )
        return
      throw new WorldError(409, 'Revision conflict. Inspect current state.')
    }
    const mode = this.partyState(p)
    const battle = mode?.battle
    if (a.delivery && !window) {
      const seat = battle && mode.party[battle.slot]
      const own = grant ? seat?.controlled && seat.name === grant.member : battle?.slot === 0
      if (!own || battle.target !== a.target)
        throw new WorldError(409, 'Delivery requires your own active battle turn and target.')
    }
    if (a.guardCall && (!battle || !huntIds.includes(battle.target) || mode.party[battle.slot].controlled))
      throw new WorldError(409, 'Shield Calls require your own unlinked guardian turn outside an expedition.')
    if (window) {
      if (grant && grant.granted >= window.startRev)
        throw new WorldError(403, 'Assignment unavailable for this baseline.')
      const reason = this.finishReason(p, window.startRev, window.startKills)
      if (reason) throw new WorldError(409, 'Expedition finished: ' + reason)
      // A rival finish invalidates the enemy life without advancing this rev.
      // Recover the old seat for validation only. Never act on a finished fight.
      const ended = !battle && window.battleTarget && this.first(
        'SELECT companions,openingSlot,turn,target FROM parties WHERE player=? AND target=?', p.id, window.battleTarget
      )
      const reviewed = ended ? publicParty(p, ended).battle : battle
      if ((reviewed?.target ?? null) !== window.battleTarget || (reviewed && a.target && a.target !== reviewed.target))
        throw new WorldError(409, 'Expedition battle changed.')
      const seat = reviewed && mode.party[reviewed.slot]
      if (grant && (!seat?.controlled || seat.name !== grant.member))
        throw new WorldError(409, 'Wait for the assigned battle slot.')
      if (!grant && seat?.controlled)
        throw new WorldError(409, 'Wait for the assigned companion.')
      // The checks above already bind a guest to the reviewed seat and target.
      // An unlinked companion is playable by the captain but cannot choose delivery.
      if (a.delivery && !grant && reviewed?.slot !== 0)
        throw new WorldError(409, 'Delivery requires your own active battle turn and target.')
      const allowed = expeditionActions(reviewed)
      if (!allowed.includes(a.action)) throw new WorldError(409, 'Action unavailable in this expedition.')
      // A Watchfire quote cannot be validated against an expired life.
      if (ended && a.signal) throw new WorldError(409, 'Personal Guard changed. Inspect again.')
      if (ended) throw new Replan(409, 'Expedition battle changed.')
    }
    if (a.signal && (!battle || (!grant && battle.slot !== 0)))
      throw new WorldError(409, 'A personal Guard needs your own active seat.')
    // An unspent action is recoverable only after its permanent requirements pass.
    // A personal Guard needs the current counter and lesson checks inside fight().
    if (!window && !a.guardCall && p.ready > now) throw new WorldError(429, 'Action cooling down.')
    const openingSlot = a.action === 'engage' ? this.checkEngage(p, mode, a, now) : 0
    if (a.action === 'attune' && !sigilChoices(p).includes(a.sigil))
      throw new WorldError(409, 'Sigil unavailable. Inspect tactics.sigils.')
    if (window && !a.signal && p.ready > now) throw new Replan(429, 'Action cooling down.')
    if (!p.hp && a.action !== 'rest') throw new WorldError(409, 'Rest to respawn.')
    changed.add(p.id)
    const before = replayState(p)
    if (grant && (!battle || !battle.slot || mode.party[battle.slot].name !== grant.member))
      throw new WorldError(409, 'Wait for the assigned battle slot.')
    if (mode && !lighting && !hallAction(a.action) && !partyActions(p, mode, sigilChoices(p)).includes(a.action))
      throw new WorldError(409, 'Action unavailable. Inspect current battle and town.')
    let combat
    if (lighting) {
      if (!placeLight(this, p, mode, now, a.light))
        throw new WorldError(409, 'Light unavailable or changed. Inspect again before choosing.')
    } else if (hallAction(a.action)) {
      if (!inHall(p, mode)) throw new WorldError(409, 'Visit Dawnpost with a living party outside battle.')
      const accepted = a.action === 'pin_bell'
        ? this.first("INSERT INTO bell_contract(player,status) VALUES(?,'pinned') ON CONFLICT DO NOTHING RETURNING player", p.id)
        : this.first("UPDATE bell_contract SET status='mounted' WHERE player=? AND status='won' RETURNING player", p.id)
      if (!accepted) throw new WorldError(409, 'Challenge changed. Inspect the Hunt Hall.')
    } else if (a.action === 'move') {
      combat = this.move(p, a, now, mode)
    } else if (a.action === 'party') {
      if (!townAt(p)) throw new WorldError(409, 'Change the party in town.')
      this.setParty(p.id, p.name, a.party)
      this.event(p.id, p.id, 'party', 0, p.x, p.z)
    } else if (a.action === 'assign') {
      const seat = mode?.party.slice(1).find((m) => m.name === a.member)
      if (!seat) throw new WorldError(409, 'Choose a current companion.')
      if (a.controller === null) {
        this.sql.exec('DELETE FROM controllers WHERE captain=? AND member=?', p.id, seat.name)
      } else {
        const guest = this.first('SELECT name,role FROM players WHERE id=?', a.controller)
        if (!guest || guest.name !== seat.name || guest.role !== seat.role || a.controller === p.id)
          throw new WorldError(409, 'Controller must match this companion.')
        this.sql.exec('INSERT OR REPLACE INTO controllers(captain,member,hero,granted) VALUES(?,?,?,?)',
          p.id, seat.name, a.controller, p.rev)
      }
      this.event(p.id, p.id, 'assign', 0, p.x, p.z)
    } else if (a.watchfire) {
      if (!watchfireTrainingOpen || !eligibleOwner(p) || !mode?.town || mode.battle || !p.hp)
        throw new WorldError(409, 'Personal training unavailable.')
      const learned = this.first('INSERT INTO watchfire(player,kind,learnedRev) VALUES(?,?,?) ON CONFLICT(player) DO UPDATE SET kind=excluded.kind,learnedRev=excluded.learnedRev WHERE kind<>excluded.kind RETURNING player', p.id,a.watchfire,p.rev+1)
      if (!learned) throw new WorldError(409, 'Choose a different personal lesson.')
      this.event(p.id,p.id,'train',0,p.x,p.z)
    } else if (a.action === 'train') {
      if (a.member === 'Runekeeper') {
        if (!runeTrainingOpen || p.level < 5) throw new WorldError(409, 'Rune lessons require open training and level 5.')
        this.sql.exec('UPDATE parties SET runeRev=? WHERE player=?', p.rev + 1, p.id)
      }
      if (a.drill || a.member === 'Marshal') {
        const current = (a.member === 'Marshal' ? firstCommand(p, mode) : crownfallDrill(p, mode))?.basis
        if (!a.drill || !current || Object.keys(current).some(key => current[key] !== a.drill[key]))
          throw new WorldError(409, 'Rehearsal changed. Inspect again before choosing a lesson.')
      }
      if (!Object.hasOwn(mode?.training ?? {}, a.member) || !lessons[a.member].includes(a.skill) || mode.training[a.member] === a.skill)
        throw new WorldError(409, 'Form a party and choose a different skill for this member.')
      this.sql.exec('UPDATE parties SET ' + a.member.toLowerCase() + '=? WHERE player=?', a.skill, p.id)
      this.event(p.id, p.id, 'train', 0, p.x, p.z)
    } else if (a.action === 'engage') {
      combat = this.startBattle(p.id, a.target, openingSlot)
      if (a.opener) combat.opener = a.opener
      this.event(p.id, a.target, 'engage', 0, p.x, p.z)
    } else if (a.action === 'flee') {
      if (!battle) throw new WorldError(409, 'No active battle.')
      forfeitBell(this.sql, p.id, battle.target === regentId)
      const town = refuge(p)
      p.x = town.x
      p.z = town.z
      p.guard = 0
      this.sql.exec('UPDATE parties SET target=NULL,turn=0,openingSlot=0,setup=NULL WHERE player=?', p.id)
      this.event(p.id, p.id, 'flee', 0, p.x, p.z)
    } else if (battle) {
      if (a.target && a.target !== battle.target)
        throw new WorldError(409, 'Target is outside this battle.')
      const member = mode.party[battle.slot]
      combat = this.fight(p, { ...a, target: battle.target }, now, changed, member.role, battle.setup, grant?.guest, mode.training[member.name], battle.slot ? member.name : '')
      combat.member = member
      combat.turn = battle.turn
      if (!p.hp || (combat.foe && combat.damage === combat.foe.hp))
        this.sql.exec('UPDATE parties SET target=NULL,turn=0,openingSlot=0,setup=NULL WHERE player=?', p.id)
      else {
        this.sql.exec('UPDATE parties SET turn=turn+1,setup=? WHERE player=?', combat.setup ?? null, p.id)
      }
    } else if (a.action === 'guard') {
      p.guard = 1
      this.event(p.id, p.id, 'guard', 0, p.x, p.z)
    } else if (a.action === 'attune') {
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
    } else combat = this.fight(p, a, now, changed)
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
    const { enemyLife, ...detail } = combat ?? {}
    const entry = { action: a.action, before, after: replayState(after), ...detail }
    // A linked seat can also be played by the captain. Record only the route
    // that committed the decision, never the guest, grant, prompts or token.
    if (actions.includes(a.action) || ['engage', 'flee', 'attune'].includes(a.action))
      entry.via = grant ? 'companion_turn' : route
    if (a.delivery) entry.delivery = a.delivery
    rememberSigil(this, p.id, entry, enemyLife)
    if (!lighting && !hallAction(a.action)) this.sql.exec(
      'INSERT INTO hero_replay(player,rev,entry) VALUES(?,?,?)',
      p.id,
      after.rev,
      JSON.stringify(entry)
    )
    this.sql.exec('DELETE FROM hero_replay WHERE player=? AND rev<=?', p.id, after.rev - 24)
    this.sql.exec('INSERT INTO receipts VALUES(?,?,?)', p.id, a.rev, key)
    this.sql.exec('DELETE FROM receipts WHERE player=? AND rev<=?', p.id, a.rev - 16)
  }
  checkEngage(p, mode, a, now) {
    if (!mode) throw new WorldError(409, 'Form a party in town.')
    const slot = a.opener ? mode.party.findIndex(member => member.name === a.opener) : 0
    if (a.opener && (p.level < 4 || slot < 1))
      throw new WorldError(409, 'Take Point requires level 4 and an active companion.')
    const row = this.first('SELECT * FROM enemies WHERE id=?', a.target)
    if (!row) throw new WorldError(409, 'Enemy unavailable or out of range.')
    const enemy = enemyAt(row, now)
    if (!enemy.hp || Math.hypot(p.x - enemy.x, p.z - enemy.z) > roles[p.role].reach)
      throw new Replan(409, 'Enemy unavailable or out of range.')
    return slot
  }
  move(p, a, now, mode) {
    const dx = a.x - p.x,
      dz = a.z - p.z
    const length = Math.hypot(dx, dz)
    const step = Math.min(1, stride / (length || 1))
    const end = { x: p.x + dx * step, z: p.z + dz * step }
    // Home positions can be one metre from the sampled orbit. The wider box
    // also includes near passes; firstContact still uses its normal radius.
    const margin = 7
    const local = mode ? this.rows(
      'SELECT * FROM enemies WHERE x BETWEEN ? AND ? AND z BETWEEN ? AND ?',
      Math.min(p.x, end.x) - margin, Math.max(p.x, end.x) + margin,
      Math.min(p.z, end.z) - margin, Math.max(p.z, end.z) + margin
    ).map(row => enemyAt(row, now)) : []
    const contact = firstContact(p, end, local)
    const pass = !contact && nearestPass(p, end, local)
    p.x = contact?.x ?? end.x
    p.z = contact?.z ?? end.z
    this.event(p.id, p.id, 'move', contact?.distance ?? length * step, p.x, p.z)
    if (contact) return this.startBattle(p.id, contact.target)
    if (pass) return { pass }
  }
  fight(p, a, now, changed, activeRole, setup, guest, skill, companion = null) {
    const row = this.first(enemyQuery + ' WHERE enemies.id=?', a.target)
    if (!row) throw new WorldError(404, 'Unknown enemy.')
    const e = enemyAt(row, now)
    if (!e.hp || (!activeRole && Math.hypot(p.x - e.x, p.z - e.z) > roles[p.role].reach))
      throw new WorldError(409, 'Enemy unavailable or out of range.')
    const mark = a.action === 'mark'
    const { id, name, kind, x, z, maxHp, level } = e
    const foe = { id, name, kind, x, z, hp: e.hp, maxHp, level }
    const hunt = hunts.find((h) => h.id === e.id)
    const defensive = a.action === 'guard' || a.action === 'rest'
    const heal = a.action === 'rest' ? restHp(p) : 0
    const raisingGuard = a.action === 'guard' && !p.guard
    const next = forecast(p, e, row.phase, activeRole, setup, skill)
    const damage = counterCost(next, a.action, p.guard)
    const hit = defensive ? 0 : mark ? next.markDamage : next.strikeDamage
    if (a.guardCall && (a.shieldQuote?.damage !== hit || a.shieldQuote?.cost !== damage))
      throw new WorldError(409, 'Shield Call damage or HP cost changed. Inspect again.')
    const signal = a.signal?.kind
    if (signal) {
      const owner = guest ? this.first('SELECT id,name,role,level FROM players WHERE id=?',guest) : p
      const lesson = this.first('SELECT kind,learnedRev FROM watchfire WHERE player=?',owner.id)
      const basis = hunt && guardBasis(p,row,next,now,this.watchfireKey)
      if (!eligibleOwner(owner) || lesson?.kind !== signal || lesson.learnedRev !== a.signal.learnedRev ||
          !basis || Object.entries(basis).some(([key,value]) => a.signal[key] !== value))
        throw new WorldError(409, 'Personal Guard changed. Inspect again.')
      if (p.ready > now) throw new Replan(429, 'Action cooling down.')
      if (signal === 'flare') this.sql.exec('UPDATE enemies SET marked=? WHERE id=?',now+8000,e.id)
    }
    let answered, opened
    if (a.guardCall === 'ask') {
      if (!askMoves(p, e, row.phase, next).includes(a.action))
        throw new WorldError(409, 'Shield Call opening changed. Inspect again.')
      opened = JSON.stringify({ key: crypto.randomUUID(), caller: p.id, rev: p.rev + 1, life: row.life, until: now + 60000 })
    } else if (a.guardCall) {
      answered = this.openShield(row, now)
      if (!answered || a.action !== 'guard' || answered.key !== a.guardCall || answered.caller === p.id || p.hp <= next.guardedDamage)
        throw new WorldError(409, 'Shield Call closed or unavailable. Inspect again.')
    }
    if (a.guardCall && p.ready > now) throw new WorldError(429, 'Action cooling down.')
    const command = skill === 'vanguard' || skill === 'regroup'
    const savedByCommand = command &&
      damage < counterCost(forecast(p, e, row.phase, activeRole, setup), a.action, p.guard)
    p.hp += heal
    if (a.action === 'guard') p.guard = 1
    const hp = e.hp - hit
    if (defensive) this.event(p.id, p.id, a.action, heal, p.x, p.z, companion, signal ?? null)
    else {
      this.sql.exec(
        'UPDATE enemies SET hp=?,until=?,marked=?,life=life+? WHERE id=?',
        hp,
        hp ? 0 : now + 20000,
        hp ? (mark ? now + 8000 : row.marked) : 0,
        hp ? 0 : 1,
        e.id
      )
      this.sql.exec('INSERT OR REPLACE INTO hits VALUES(?,?,?)', e.id, p.id, now)
      const evicted = this.rows(
        'DELETE FROM hits WHERE enemy=? AND player NOT IN (SELECT player FROM hits WHERE enemy=? ORDER BY (player=?) DESC,time DESC,player LIMIT 32) RETURNING player',
        e.id,
        e.id,
        p.id
      )
      if (e.id === regentId) for (const lost of evicted)
        this.sql.exec("UPDATE bell_contract SET hit=NULL WHERE player=? AND status='pinned' AND life=?", lost.player, row.life)
      this.event(p.id, e.id, a.action, hit, e.x, e.z, companion)
    }
    if (e.id === regentId && !guest)
      bellTurn(this.sql, p.id, row.life, now, hit > 0, a.action === 'guard' && next.charged && damage > 0 && damage < p.hp)
    const protectedHp = raisingGuard && next.guardedDamage < (next.attackCounterDamage ?? next.incomingDamage)
    if (guest && (hit > 0 || heal > 0 || protectedHp)) {
      // row.life is the life on entry, including when this turn dealt the finishing hit.
      this.sql.exec('DELETE FROM companion_credit WHERE enemy=? AND (life<>? OR time<?)',
        e.id, row.life, now - contributionWindowMs)
      rememberTurn(this.sql, e.id, row.life, p, guest, now, a.action)
      this.sql.exec(
        `DELETE FROM companion_credit WHERE rowid IN (
           SELECT rowid FROM companion_credit WHERE enemy=? ORDER BY time DESC,rowid DESC LIMIT -1 OFFSET 96)`,
        e.id
      )
    }
    const prepared = signal === 'shelter' ? 'cover' : next.prepares?.[a.action]
    const record = { enemyLife: row.life, foe, damage: hit, counter: 0, ...(prepared && { setup: prepared }) }
    if (mark && (skill === 'dawn' || skill === 'dusk')) {
      const without = forecast(p, e, row.phase, activeRole, setup)
      const amount = skill === 'dawn' ? hit - without.markDamage
        : hp ? counterCost(without, 'mark', p.guard) - damage : 0
      if (amount > 0) {
        record.rune = { skill, amount }
        this.sql.exec('INSERT INTO rune_memory(player,partyFact) VALUES(?,?) ON CONFLICT(player) DO UPDATE SET partyFact=excluded.partyFact',
          p.id, JSON.stringify({ ...record.rune, foe: name }))
        this.sql.exec('INSERT INTO rune_memory(player,personalFact) VALUES(?,?) ON CONFLICT(player) DO UPDATE SET personalFact=excluded.personalFact',
          guest ?? p.id, JSON.stringify(record.rune))
      }
    }
    if (setup && !defensive) {
      const base = forecast(p, e, row.phase, activeRole, null, skill)
      if (hit > (mark ? base.markDamage : base.strikeDamage) ||
          (hp && damage < counterCost(base, a.action, p.guard))) record.applied = setup
    }
    if (hp && savedByCommand) {
      if (record.applied) record.passive = skill
      else record.applied = skill
    }
    const quarryApplied = skill === 'quarry' && a.action === 'strike' &&
      hit > forecast(p, e, row.phase, activeRole, setup).strikeDamage
    if (quarryApplied) {
      if (record.applied) record.passive = 'quarry'
      else record.applied = 'quarry'
    }
    if (hp) {
      if (hunt)
        this.sql.exec(
          'INSERT OR REPLACE INTO elite_counters(enemy,phase,shield) VALUES(?,?,?)',
          e.id,
          (row.phase + 1) % 3, opened ?? null
        )
      if (answered) this.sql.exec('UPDATE parties SET answeredRev=? WHERE player=?', answered.rev, answered.caller)
      if (opened) record.shield = 'asked'
      p.guard = 0
      p.hp -= damage
      if (!p.hp) forfeitBell(this.sql, p.id, e.id === regentId)
      this.event(e.id, p.id, 'strike', damage, p.x, p.z, companion)
      if (defensive) return { enemyLife: row.life, ...(signal && { signal }), ...(answered && { shield: 'answered' }), response: { foe, damage }, ...(record.applied && { applied: record.applied }), ...(prepared && { setup: prepared }), ...(a.action === 'rest' && { heal }) }
      record.counter = damage
      return record
    }
    changed.add(e.id)
    if (hunt) this.sql.exec('DELETE FROM elite_counters WHERE enemy=?', e.id)
    const cutoff = now - contributionWindowMs
    if (e.id === regentId) settleBell(this.sql, row.life, cutoff)
    const direct = this.rows('SELECT player FROM hits WHERE enemy=? AND time>=?', e.id, cutoff)
    const baseXp = encounterXp(e.level)
    for (const { player } of direct) {
      changed.add(player)
      const firstClear =
        hunt &&
        this.first(
          'INSERT INTO trophies(player,enemy) VALUES(?,?) ON CONFLICT DO NOTHING RETURNING enemy',
          player,
          e.id
        )
      const reward = baseXp + (firstClear ? hunt.bonusXp : 0)
      this.sql.exec(
        'UPDATE players SET xp=xp+?,level=1+CAST((xp+?)/50 AS INTEGER),kills=kills+1 WHERE id=?',
        reward,
        reward,
        player
      )
    }
    // Direct heroes already received the full reward; multiple captains can share a guest.
    payGuests(this.sql, e, row.life, cutoff, guest, 32 - direct.length, baseXp, changed)
    this.sql.exec('DELETE FROM companion_credit WHERE enemy=?', e.id)
    this.sql.exec('DELETE FROM hits WHERE enemy=?', e.id)
    return record
  }
}
