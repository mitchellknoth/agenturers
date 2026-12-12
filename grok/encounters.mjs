import { townAt, towns, distance } from './settlements.mjs'
export { townAt, refuge } from './settlements.mjs'
import { z } from 'zod'
import { runeTrainingOpen } from './rune-rules.mjs'
import { pilots } from './pilots.mjs'

const companions = new Map(pilots.map(({ name, role }) => [name, { name, role }]))
export const lessons = {
  Runekeeper: ['dawn', 'dusk'],
  Glasswing: ['trace', 'wellspring'],
  Ironwright: ['cover', 'challenge'],
  Pathfinder: ['quarry', 'volley'],
  Marshal: ['vanguard', 'regroup'],
}

export const partySchema = z
  .array(z.enum([...companions.keys()]))
  .max(3)
  .refine((names) => new Set(names).size === names.length, 'Duplicate companion')

// Only public names and roles are projected from the catalog.
export function publicParty(hero, row) {
  if (!row) return null
  const party = [
    { name: hero.name, role: hero.role },
    ...JSON.parse(row.companions).map((name) => companions.get(name)),
  ]
  const battle = row.target
    ? { target: row.target, turn: row.turn, slot: ((row.openingSlot ?? 0) + row.turn - 1) % party.length, ...(row.setup && { setup: row.setup }) }
    : null
  // A custom leader can block the canonical companion without being that pilot.
  const training = {}
  for (const name of Object.keys(lessons)) {
    if (name === 'Runekeeper' && (!row.runekeeper && (!runeTrainingOpen || hero.level < 5))) continue
    if (name === 'Marshal' && hero.name !== name) continue
    if (hero.name.toLowerCase() !== name.toLowerCase() ||
        (hero.name === name && hero.role === companions.get(name).role))
      training[name] = row[name.toLowerCase()] ?? null
  }
  return { training, party, town: townAt(hero)?.name ?? null, battle }
}

export function partyActions(hero, mode, sigils) {
  if (!hero.hp) return ['rest']
  if (mode.battle) return ['strike', 'mark', 'guard', 'rest', 'flee']
  const actions = ['move', 'engage', 'rest']
  if (mode.town) {
    actions.push('party')
    if (mode.party.length > 1) actions.push('assign')
    if (hero.level >= 3 && mode.training) actions.push('train')
  }
  if (sigils.length) actions.push('attune')
  return actions
}

// Entry and exit distances along the actual (already step-limited) movement segment.
function interval(start, ux, uz, center, radius) {
  const dx = center.x - start.x,
    dz = center.z - start.z
  const along = dx * ux + dz * uz
  const across = dx * uz - dz * ux
  if (Math.abs(across) > radius) return null
  const half = Math.sqrt(radius * radius - across * across)
  return [along - half, along + half]
}

export function firstContact(start, end, enemies, radius = 3.5) {
  const length = distance(start, end)
  if (!length) return null
  const ux = (end.x - start.x) / length,
    uz = (end.z - start.z) / length
  const safe = towns.map((t) => interval(start, ux, uz, t, 6)).filter(Boolean)
  let best = null
  for (const foe of enemies) {
    if (!foe.hp) continue
    const span = interval(start, ux, uz, foe, radius)
    if (!span) continue
    let entry = Math.max(0, span[0])
    for (const [inside, outside] of safe)
      if (entry >= inside && entry <= outside) entry = outside + 1e-7
    if (entry > Math.min(length, span[1])) continue
    if (!best || entry < best.distance || (entry === best.distance && foe.id < best.target))
      best = { distance: entry, x: start.x + ux * entry, z: start.z + uz * entry, target: foe.id }
  }
  return best
}
