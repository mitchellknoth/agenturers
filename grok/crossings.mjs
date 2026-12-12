import { firstContact } from './encounters.mjs'
import { distance, townAt } from './settlements.mjs'

export const stride = 12
const offsets = [15, -15, 30, -30, 45, -45, 60, -60, 75, -75]

export function crossings(hero, mode, reach, hunts, visible) {
  if (!hero.hp || !mode || mode.battle) return
  const result = {}
  for (const hunt of hunts) {
    if (!hunt.hp || visible.some(e => e.id === hunt.id && e.inRange)) continue
    const gap = distance(hero, hunt)
    const length = Math.min(stride, gap - (reach - 1))
    if (length <= 0) continue
    const heading = Math.atan2(hunt.z - hero.z, hunt.x - hero.x)
    const step = degrees => {
      const angle = heading + degrees * Math.PI / 180
      return { x: hero.x + length * Math.cos(angle), z: hero.z + length * Math.sin(angle) }
    }
    const direct = step(0)
    const hit = firstContact(hero, direct, visible)
    const close = hit ?? firstContact(hero, direct, visible, 4)
    if (!close) continue
    let alternative = null, remaining = gap
    for (const degrees of offsets) {
      const point = step(degrees)
      const left = distance(point, hunt)
      if (left >= remaining || Math.abs(point.x) > 100 || Math.abs(point.z) > 100) continue
      if (firstContact(hero, point, visible, 4)) continue
      alternative = point
      remaining = left
    }
    result[hunt.id] = { kind: hit ? 'contact' : 'close', foe: close.target, direct, alternative }
  }
  if (Object.keys(result).length) return result
}

export function nearestPass(start, end, enemies) {
  const dx = end.x - start.x, dz = end.z - start.z
  const squared = dx * dx + dz * dz
  if (!squared) return
  let nearest
  for (const foe of enemies) {
    if (!foe.hp) continue
    const t = ((foe.x - start.x) * dx + (foe.z - start.z) * dz) / squared
    if (t <= 0 || t >= 1) continue
    const point = { x: start.x + t * dx, z: start.z + t * dz }
    const clearance = distance(point, foe)
    if (clearance <= 3.5 || clearance > 6 || townAt(point)) continue
    if (!nearest || clearance < nearest.distance || (clearance === nearest.distance && foe.id < nearest.id))
      nearest = { id: foe.id, distance: clearance }
  }
  if (nearest) return { id: nearest.id, distance: Math.round(nearest.distance * 10) / 10 }
}
