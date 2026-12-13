import { encounterName } from './regions.mjs'
import { runeResult } from './rune-text.mjs'
import { skillName } from './party.mjs'
import { technique, timing } from './actors/combat.mjs'

// Reconstruct just the recorded hero and their opponent. The live room may
// already contain a different life of the same enemy or a new set of allies.
export function encounter(self, entry) {
  const { action, before, after, response, member, battle } = entry
  const { name, role } = member ?? self
  // The stage caches models by id. A companion needs its own replay-local
  // actor while sharing the recorded party's health, XP and position.
  const id = member && name !== self.name ? self.id + '/' + name : self.id
  const foe = entry.foe ?? response?.foe
  const damage = entry.damage ?? 0
  const counter = entry.counter ?? response?.damage ?? 0
  const revive = action === 'rest' && !before.hp
  const cut = revive || action === 'flee'
  const snapshot = (state, opponent) => ({
    self: { id, name, role, maxHp: self.maxHp, ...state },
    // Stage an encounter as the two recorded fighters. The theater has
    // only one actor slot even if this pilot was fourth in the live party.
    ...(member && opponent && { battle: { target: opponent.id, turn: entry.turn, slot: 0 } }),
    tactics: { guarding: state.guarding },
    players: [],
    enemies: opponent ? [opponent] : [],
    hunts: [],
  })
  const signal = action === 'guard' && (entry.signal === 'flare' || entry.signal === 'shelter') ? entry.signal : null
  const events = []
  if (entry.foe || ['move', 'guard', 'rest', 'attune'].includes(action)) {
    events.push({ actor: id, target: entry.foe?.id ?? id, action, amount: entry.heal ?? damage, ...(signal && { signal }) })
  }
  if (counter) events.push({ actor: foe.id, target: id, action: 'strike', amount: counter })
  const opponent = foe && { ...foe, hp: foe.hp - damage }
  const travel = Math.hypot(after.x - before.x, after.z - before.z)
  const xp = after.xp - before.xp
  let summary, outgoing, opening, details
  let duration = 1.6
  let impact = 0
  let start = cut ? after : before
  if (foe) {
    const profile = response
      ? timing(technique(foe.kind, 'strike'))
      : timing(technique(role, action))
    impact = profile.windup + profile.travel
    duration = impact + (entry.counter ? 1.65 : 1.45)
    const prefix = member ? 'Turn ' + entry.turn + ' · ' + name + ' · ' : ''
    if (response) {
      opening = action === 'guard' ? 'Guard raised' : 'Rest · +' + entry.heal + ' HP'
      if (signal) opening += ' · ' + skillName(signal)
      // The defensive action resolves before the enemy's contact callback.
      start = {
        ...before,
        hp: before.hp + (entry.heal ?? 0),
        guarding: action === 'guard' || before.guarding,
      }
    } else {
      opening = action === 'strike' ? 'Strike' : 'Mark'
    }
    for (const benefit of [entry.applied, entry.passive])
      if (benefit) opening += ' · ' + skillName(benefit)
    summary = response ? opening : opening + ' · ' + damage + ' damage'
    opening = prefix + opening
    outgoing = prefix + summary
    if (entry.shield === 'asked') summary += ' · Called for Guard'
    if (entry.shield === 'answered') summary += ' · Answered a call'
    if (entry.rune) summary += ' · ' + runeResult(entry.rune)
    if (entry.setup) summary += ' · ' + skillName(entry.setup) + ' ready'
    if (counter) summary += ' · −' + counter + ' HP'
    if (!after.hp) summary += ' · Fallen'
    // Companions may receive a different award on their own saves.
    if (xp) summary += (member ? ' · Captain +' : ' · +') + xp + ' XP'
    if (after.level > before.level) summary += ' · Level ' + after.level
    details = summary
    summary = prefix + summary
  } else if (action === 'move') {
    summary = 'Travel · ' + Math.round(travel) + ' m'
    if (battle) summary += ' · Encounter ' + encounterName(battle.target)
    else if (entry.pass) summary += ' · Passed ' + encounterName(entry.pass.id) + ' at ' + entry.pass.distance.toFixed(1) + ' m'
    duration = Math.max(0.8, travel / (travel >= 4 ? 16 : 3.25) + 0.22)
  } else if (action === 'rest') {
    summary = (revive ? 'Revive' : 'Rest') + ' · +' + (after.hp - before.hp) + ' HP'
  } else if (action === 'attune') {
    summary = 'Attune · ' + after.sigil[0].toUpperCase() + after.sigil.slice(1)
  } else if (action === 'engage') summary = 'Engage · ' + battle.target + (entry.opener ? ' · ' + entry.opener + ' opens' : '')
  else if (action === 'flee') summary = 'Flee · Returned to town'
  else if (action === 'assign') summary = 'Bot assignment updated in town'
  else if (action === 'train') summary = 'Training completed in town'
  else if (action === 'party') summary = 'Party updated in town'
  else summary = 'Guard raised'
  return {
    start: snapshot(start, foe),
    end: snapshot(after, opponent),
    look: foe || (action === 'move' && travel > 0.1 ? after : null),
    events,
    summary,
    details: details ?? summary,
    opening,
    outgoing,
    duration,
    impact,
    // The theater uses this flag to cut directly to a destination.
    revive: cut,
  }
}

// Only legacy guard and rest can hold an old opponent pose. Every party turn
// samples its own enemy, and an ally may finish that enemy between turns.
export function sequence(self, entries) {
  let facing
  return entries.map((entry) => {
    const shot = encounter(self, entry)
    if (entry.foe && !entry.member && shot.end.self.hp) {
      const opponent = shot.end.enemies[0]
      facing = opponent.hp ? opponent : null
    } else if (
      !entry.response &&
      !shot.revive &&
      facing &&
      ['guard', 'rest'].includes(entry.action)
    ) {
      shot.start.enemies.push(facing)
      shot.end.enemies.push(facing)
      shot.look = facing
    } else facing = null
    return shot
  })
}

// A contributor can gain XP between two of their own actions. Either
// monotonic value can establish freshness even when requests cross in flight.
export function newerWatch(current, next, previousRequest, request) {
  if (!current) return true
  if (current.id !== next.id || next.rev < current.rev || next.xp < current.xp) return false
  return next.rev > current.rev || next.xp > current.xp || request > previousRequest
}
