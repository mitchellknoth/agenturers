import { technique, timing } from './actors/combat.mjs'

// Reconstruct just the recorded hero and their opponent. The live room may
// already contain a different life of the same enemy or a new set of allies.
export function encounter(self, entry) {
  const { action, before, after, foe, damage, counter } = entry
  const { id, name, role, maxHp } = self
  const revive = action === 'rest' && !before.hp
  const snapshot = (state, opponent) => ({
    self: { id, name, role, maxHp, ...state },
    tactics: { guarding: state.guarding },
    players: [],
    enemies: opponent ? [opponent] : [],
    hunts: [],
  })
  const events = [{ actor: id, target: foe?.id ?? id, action, amount: damage ?? 0 }]
  if (counter) events.push({ actor: foe.id, target: id, action: 'strike', amount: counter })
  const opponent = foe && { ...foe, hp: foe.hp - damage }
  const travel = Math.hypot(after.x - before.x, after.z - before.z)
  const xp = after.xp - before.xp
  let summary, outgoing
  let duration = 1.6
  let impact = 0
  if (foe) {
    const profile = timing(technique(role, action))
    impact = profile.windup + profile.travel
    duration = impact + (counter ? 1.65 : 1.45)
    summary = (action === 'strike' ? 'Strike' : 'Mark') + ' · ' + damage + ' damage'
    outgoing = summary
    if (counter) summary += ' · −' + counter + ' HP'
    if (!after.hp) summary += ' · Fallen'
    if (xp) summary += ' · +' + xp + ' XP'
    if (after.level > before.level) summary += ' · Level ' + after.level
  } else if (action === 'move') {
    summary = 'Travel · ' + Math.round(travel) + ' m'
    duration = Math.max(0.8, travel / (travel >= 4 ? 16 : 3.25) + 0.22)
  } else if (action === 'rest') {
    summary = (revive ? 'Revive' : 'Rest') + ' · +' + (after.hp - before.hp) + ' HP'
  } else if (action === 'attune') {
    summary = 'Attune · ' + after.sigil[0].toUpperCase() + after.sigil.slice(1)
  } else summary = 'Guard raised'
  return {
    // Revival is a cut to spawn, never a run across the entire map.
    start: snapshot(revive ? after : before, foe),
    end: snapshot(after, opponent),
    look: foe || (action === 'move' && travel > 0.1 ? after : null),
    events,
    summary,
    outgoing,
    duration,
    impact,
    revive,
  }
}

// A guard or rest doesn't sample the enemy again. Hold its last known pose
// until the next contact, and clear it on defeat, departure or revival.
export function sequence(self, entries) {
  let facing
  return entries.map((entry) => {
    const shot = encounter(self, entry)
    if (shot.revive || entry.action === 'move') facing = null
    if (entry.foe) {
      const opponent = shot.end.enemies[0]
      facing = opponent.hp ? opponent : null
    } else if (facing) {
      shot.start.enemies.push(facing)
      shot.end.enemies.push(facing)
      shot.look = facing
    }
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
