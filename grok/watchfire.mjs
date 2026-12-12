import { createHmac } from 'node:crypto'
import { z } from 'zod'
import { pilots } from './pilots.mjs'

export const watchfireTrainingOpen = true
export const watchfireKind = z.enum(['flare', 'shelter'])
const natural = z.number().int().nonnegative()
export const guardSignal = z.strictObject({
  kind: watchfireKind, learnedRev: natural, captain: z.string().regex(/^p-[0-9a-f-]{36}$/),
  rev: natural, target: z.string().regex(/^e-\d{1,2}$/), hp: natural, cost: natural,
  binding: z.string().regex(/^[0-9a-f]{64}$/)
}).optional().describe('Optional on your own charged guardian Guard only. Pin expectedHero. Combine kind and learnedRev from your own inspect_world tactics.watchfire with the entire current captain foe forecast.guardBasis. Flare marks for 8s. Shelter prepares Cover for the next seat. Omit target and guardCall. Reinspect on conflict.')

export function eligibleOwner(hero) {
  return hero.level >= 3 && pilots.some(p => p.name === hero.name && p.role === hero.role)
}

export function canSignal(hero, prediction) {
  return prediction?.charged && !hero.guard && hero.hp > prediction.guardedDamage &&
    prediction.guardedDamage < (prediction.attackCounterDamage ?? prediction.incomingDamage)
}

export function guardBasis(hero, row, prediction, now, key) {
  if (!canSignal(hero, prediction)) return
  // REPLACE allocates a new counter rowid before removing the old row, even in
  // the previous Worker. Life distinguishes rowid reuse after an enemy dies.
  // A Mark that expires between inspection and use also changes the binding.
  const basis = { captain: hero.id, rev: hero.rev, target: row.id, hp: row.hp, cost: prediction.guardedDamage }
  const binding = createHmac('sha256',key).update(JSON.stringify([
    ...Object.values(basis),row.life,row.exchange,row.marked > now ? row.marked : 0
  ])).digest('hex')
  return { ...basis, binding }
}

// Each surviving exchange advances the shared phase. Only the captain's seat
// is predicted here; the captain cannot inspect another pilot's lesson.
export function openingForecast(mode, hero, phase) {
  const turn = 3 - phase
  const openers = mode.party.filter((_, slot) =>
    (slot === 0 || hero.level >= 4) && (slot + turn - 1) % mode.party.length === 0
  ).map(m => m.name)
  return { turn, openers }
}
