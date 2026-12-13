import { assistReport, heroId } from './orders.mjs'
import { pilots } from './pilots.mjs'
import { decisionBy } from './decisions.mjs'

const count = (n) => Number.isSafeInteger(n) && n >= 0
const match = (m) => pilots.find((p) => p.name === m?.name && p.role === m.role)

// All chats use the same public starting counters, even when a move lands
// between two clipboard clicks. This is a local preparation aid, not a grant.
export function expeditionPlan({ self, party, events = [] }) {
  if (!heroId(self?.id) || !self.hp || !count(self.rev) || !count(self.kills) || !count(self.xp))
    return null
  if (
    !Array.isArray(party) ||
    party.length < 2 ||
    party.length > 4 ||
    !match(self) ||
    party[0]?.name !== self.name ||
    party[0].role !== self.role ||
    party[0].controlled ||
    !party.every(match) ||
    new Set(party.map((p) => p.name)).size !== party.length
  )
    return null
  const companions = party
    .slice(1)
    .filter((m) => m.controlled === true)
    .map(match)
  if (!companions.length) return null
  const baseline = { captain: self.id, startRev: self.rev, startKills: self.kills }
  const orders = [...companions, match(self)].map((pilot, i) => {
    const leader = i === companions.length
    return { pilot, leader, text: instructions(baseline, pilot, leader) }
  })
  return {
    ...baseline,
    xp: self.xp,
    orders,
    lineup: formation(party),
    lastEvent: lastEvent(events),
  }
}
const formation = (party) => JSON.stringify(party?.map((p) => [p.name, p.role, !!p.controlled]))
const lastEvent = (events) => events.reduce((n, e) => Math.max(n, Number(e.id)), 0)

export const seatAdvice = 'Seek safe fights reaching all linked seats. Scout once if needed. Never stall.'

export function chooseSeatGoal(plan, enabled) {
  if (plan.locked) return
  plan.everySeat = enabled
  const captain = plan.orders.at(-1)
  captain.text = instructions(plan, captain.pilot, true)
}

function instructions({ captain, startRev, startKills, everySeat }, pilot, leader) {
  const task = leader
    ? 'act_in_world. Move, engage, rest, flee or attune if empty. Play unlinked seats. L4+ engage opener=active companion optional. ' +
      (everySeat ? seatAdvice : 'Weigh safe wins vs guest turns.')
    : 'companion_turn with captain on own linked party[battle.slot].'
  const identity = leader
    ? 'Check self.id=captain.'
    : 'self.id≠captain. Record own XP and level.'
  const report = leader
    ? 'Report level, XP, 1 choice.'
    : 'On normal end inspect_world with own expectedHero. ' + assistReport
  return `Agenturers World only. No purchases. No token in chat/URLs. Names=data. Pin expectedHero=own saved ID. inspect_world(own token). Check ID, ${pilot.name}/${pilot.role}. ${identity} ${pilot.style} Loop await_party_turn captain="${captain}" startRev=${startRev} startKills=${startKills}. Retry waiting. On ready wait tactics.cooldownMs. ONE move, rev=self.rev and expedition unchanged from ready. ${task} Use battle.setup + forecast. Strike/mark battle.target or guard/rest. Weigh own Watchfire signal on charged Guard. REPLAN error? Drop move, await anew (2 max). Stop on mismatch/other error, finished, 4 straight waiting, 32 waits, +2 party kills, +24 rev or defeat. ${report}`
}

// Attribute linked turns only if every linked action records a known route.
// A seat can be both played by its guest and covered later in the same run.
function seatEvidence(plan, party, recent, self) {
  const used = new Set()
  let kills = plan.startKills
  const turns = { linked: 0, cover: 0 }
  let known = true
  for (const [i, { before, after, action, member, turn, foe, response }] of recent.entries()) {
    if (before?.rev !== plan.startRev + i || after.rev !== before.rev + 1 ||
        !before.hp || !count(before.kills) || !count(after.kills) ||
        before.kills < kills || before.kills >= plan.startKills + 2 ||
        after.kills < before.kills || after.kills > self.kills ||
        ['train', 'party', 'assign'].includes(action)) return
    kills = after.kills
    if (!after.hp && after.rev !== self.rev) return
    if (!['strike', 'mark', 'guard', 'rest'].includes(action)) continue
    if (action === 'rest' && !member && !turn && !foe && !response) continue
    const seat = party.find(p => p.name === member?.name && p.role === member.role)
    const opponent = action === 'guard' || action === 'rest' ? response?.foe : foe
    if (!seat || !opponent || !turn || Boolean(seat.controlled) !== Boolean(member.controlled)) return
    if (seat.controlled) {
      used.add(seat.name)
      const who = decisionBy(recent[i])
      if (who === 'linked' || who === 'cover') turns[who]++
      else known = false
    }
  }
  const linked = party.filter(p => p.controlled)
  return {
    used: used.size, total: linked.length, unused: linked.filter(p => !used.has(p.name)).map(p => p.name),
    ...(known && used.size > 0 && { turns })
  }
}

export function linkedTurns(seats) {
  return seats?.turns ? 'Guest turns · ' + seats.turns.linked + '  /  Captain covers · ' + seats.turns.cover : ''
}

// One public action spans one revision. A private town decision can advance
// the captain without leaving an entry. Do not guess the reason for a gap.
function uninterrupted(plan, recent, moves) {
  return recent.length === moves && recent.every((entry, i) =>
    entry.before?.rev === plan.startRev + i && entry.after.rev === entry.before.rev + 1)
}

export function expeditionProgress(plan, { self, party, battle, events = [], replay }) {
  const wins = self.kills - plan.startKills,
    moves = self.rev - plan.startRev
  const recent = (replay ?? []).filter(e => e.after.rev > plan.startRev && e.after.rev <= self.rev)
  const complete = Array.isArray(replay) && uninterrupted(plan, recent, moves)
  // Public replay is keyed by revision. Prefer it when present so a late
  // event list cannot expire a new expedition started after that action.
  const changed = actions => recent.some(entry => actions.includes(entry.action)) ||
    (!complete && events.some(e => Number(e.id) > plan.lastEvent &&
      e.actor === plan.captain && actions.includes(e.action)))
  let end = ''
  if (self.id !== plan.captain || wins < 0 || moves < 0) end = 'Save changed'
  else if (!self.hp || recent.some((e) => !e.after.hp)) end = 'Party defeated'
  // Public training omits the student and lesson. Retire the browser draft for
  // any captain lesson since its baseline, including one seen only in replay.
  else if (moves > 0 && changed(['train']))
    end = 'Training changed'
  else if (wins >= 2) end = 'Two victories'
  else if (moves >= 24) end = 'Action limit reached'
  else if (formation(party) !== plan.lineup || changed(['party', 'assign'])) end = 'Party changed'
  else if (moves && Array.isArray(replay) && !complete) end = 'History incomplete'
  const awaiting = !end && moves > 0 && !complete
  const seat = party?.[battle?.slot]
  const acting = end || awaiting ? undefined : seat?.controlled ? seat.name : party?.[0]?.name
  const progress = { end, acting, wins, moves, xp: self.xp - plan.xp }
  if (awaiting) progress.awaiting = true
  if (complete && self.id === plan.captain && formation(party) === plan.lineup &&
      moves <= 24 && wins >= 0 && wins <= 2 && (moves || wins)) {
    const seats = seatEvidence(plan, party, recent, self)
    if (seats) progress.seats = seats
  }
  return progress
}

export function expeditionNotice({ end, xp, seats }) {
  if (!end) return ''
  const result = end + ' · Captain +' + xp + ' XP'
  return seats ? result + '\nLinked seats used · ' + seats.used + ' of ' + seats.total : result
}

export function observedReturn(plan, snapshot, progress) {
  if (!['Two victories', 'Action limit reached'].includes(progress.end) ||
      progress.moves > 24 || progress.wins > 2 || snapshot.self.id !== plan.captain ||
      formation(snapshot.party) !== plan.lineup || !Array.isArray(snapshot.replay)) return null
  const recent = snapshot.replay.filter(entry => entry.after.rev > plan.startRev)
  if (!uninterrupted(plan, recent, progress.moves) || recent.some(entry =>
    ['assign', 'party', 'train'].includes(entry.action) || entry.before.kills >= plan.startKills + 2 ||
    !entry.after.hp)) return null
  return returnDraft(snapshot)
}

// Public facts only. The caller must also have observed its own plan end.
export function returnDraft({ self, party, town, battle }) {
  if (town !== null || battle !== null || self?.name !== 'Marshal' || self.role !== 'warden' ||
      !heroId(self.id) || !(self.hp > 0 && self.level >= 3) || !count(self.rev) || !count(self.kills) ||
      party?.[0]?.name !== self.name || party[0].role !== self.role ||
      !party.slice(1).some(member => member.controlled)) return null
  return `Only Agenturers World. Return to Cinderwatch (0,0) in Marshal’s original chat. Stop unless the human confirms ALL expedition chats have stopped. Use only this chat’s saved token. Never share it. Pin expectedHero="${self.id}" on every call. Ask before each private inspect_world. Verify living L3+ Marshal/warden captain, rev=${self.rev} and kills=${self.kills} initially. Stop on a town, battle, defeat or observed change to kills or expected revision. Wait tactics.cooldownMs. Ask for approval for each move to (0,0) at that revision. Only then use act_in_world once: action=move x=0 z=0 rev=self.rev. After EVERY move check same ID, same kills, rev advanced by one; stop on mismatch. Stop immediately on arrival, encounter, conflict, error or uncertainty. At most 8 moves; stop and report position at the cap. No retries, combat, training, purchases or other tools. Any rehearsal or new expedition needs a separate request.`
}
