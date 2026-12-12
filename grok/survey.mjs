import { firstContact } from './encounters.mjs'
import { distance } from './settlements.mjs'
import { hunts } from './regions.mjs'

const stride = 12
const visiblePath = 48 - 3.5 // A foe outside sight can overlap the last 3.5 units.
const clamp = (n) => Math.max(-100, Math.min(100, Math.round(n)))
export const lodge = "Wayfarer's Rest"

function chart(start, via, goal, enemies) {
  let moves = 0, next, contact, beyondSight = false
  let here = start
  for (const waypoint of via ? [via, goal] : [goal]) {
    const length = distance(here, waypoint)
    const steps = Math.ceil(length / stride)
    const from = here
    for (let i = 1; i <= steps; i++) {
      const ratio = Math.min(i * stride / length, 1)
      const end = { x: from.x + (waypoint.x - from.x) * ratio, z: from.z + (waypoint.z - from.z) * ratio }
      moves++
      next ??= end
      if (!contact && !beyondSight) {
        const hit = firstContact(here, end, enemies)
        if (hit && distance(start, hit) <= visiblePath)
          contact = { id: hit.target, move: moves }
        if (!contact && distance(start, end) > visiblePath) beyondSight = true
      }
      here = end
    }
  }
  return { moves, next, contact: contact ?? null, beyondSight, ...(via && { via }) }
}

export function lodgeSurvey(hero, mode, enemies) {
  if (!hero.hp || mode?.town !== lodge || mode.battle) return undefined
  return hunts.map((hunt) => {
    const dx = hunt.x - hero.x, dz = hunt.z - hero.z
    const length = Math.hypot(dx, dz)
    const alternatives = [-1, 1].map(side => chart(hero, {
      x: clamp((hero.x + hunt.x) / 2 - side * 12 * dz / length),
      z: clamp((hero.z + hunt.z) / 2 + side * 12 * dx / length)
    }, hunt, enemies))
    // Prefer a detour without a predicted contact, then the later first contact.
    const score = route => route.contact?.move ?? Infinity
    alternatives.sort((a, b) => score(b) - score(a) || a.moves - b.moves)
    return { id: hunt.id, direct: chart(hero, null, hunt, enemies), detour: alternatives[0] }
  })
}
