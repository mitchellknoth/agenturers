import { MathUtils } from 'three'

export const fieldOfView = 45
const tangent = Math.tan(MathUtils.degToRad(fieldOfView / 2))

// In camera space a point at depth d fits when
//   bottom * (distance + d) <= y - lift <= top * (distance + d).
// Intersect those intervals for both silhouettes. Move back only when there
// is no translation that can fit the current zoom, then recenter minimally.
export function combatView({ player, foe, crown, yaw, pitch, zoom, width, height, bar }) {
  const free = { distance: zoom, pan: 0, lift: 0 }
  if (!foe || !width || !height) return free
  const dx = foe.x - player.x,
    dz = foe.z - player.z
  const forward = -dx * Math.sin(yaw) - dz * Math.cos(yaw)
  const side = dx * Math.cos(yaw) - dz * Math.sin(yaw)
  const range = Math.hypot(dx, dz)
  if (range > 21 || forward < 0.56 * range) return free

  const top = tangent * (1 - (2 * (width <= 900 ? 158 : 98)) / height)
  const bottom = tangent * (2 * Math.min(0.46, (bar + height * 0.04 + 9) / height) - 1)
  const edge = tangent * (width / height) * 0.88
  const sin = Math.sin(pitch),
    cos = Math.cos(pitch)
  let high = -Infinity,
    low = Infinity,
    right = -Infinity,
    left = Infinity
  function project(x, y, z, radius) {
    const depth = z * cos - y * sin
    const up = y * cos + z * sin
    high = Math.max(high, up - top * depth)
    low = Math.min(low, up - bottom * depth)
    right = Math.max(right, x + radius - edge * depth)
    left = Math.min(left, x - radius + edge * depth)
  }
  // The cape trails the boots and projects below them from a steep orbit.
  project(0, -1.07, -0.8, 0.7)
  project(0, 1.43, 0, 0.7)
  const base = foe.y - player.y - 1.07
  project(side, base, forward, 1.25)
  project(side, base + crown, forward, 1.25)
  const distance = Math.max(zoom, (high - low) / (top - bottom), (right - left) / (2 * edge))
  const lift = MathUtils.clamp(0, high - top * distance, low - bottom * distance)
  const pan = MathUtils.clamp(0, right - edge * distance, left + edge * distance)
  return { distance, lift, pan }
}

// Close-range encounters can occupy the very same world coordinate. Draw
// distinct silhouettes without changing travel, target selection or range.
export function stageOpponent(player, foe) {
  const dx = foe.x - player.x,
    dz = foe.z - player.z
  const range = Math.hypot(dx, dz)
  const gap = foe.kind === 'wraith' ? 2.8 : 3.6
  if (range >= gap) return foe
  return {
    x: player.x + (range ? dx / range : 0) * gap,
    z: player.z + (range ? dz / range : -1) * gap,
  }
}

// A normal combat orbit looks down at the ground. Bring the horizon into
// view on a rally route, then ease back as the lantern fades near the fight.
export const travelOffset = (aspect) => Math.min(0.16, aspect * 0.15)
export function travelPitch(orbit, range) {
  return MathUtils.lerp(orbit, Math.min(orbit, 0.055), MathUtils.smoothstep(range, 16, 32))
}

// A spectator has public positions, never a Bot's intended destination.
// Only frame a rally on a direct approach, allowing one unit of enemy drift.
export function approachingRally(before, after, hunts) {
  const dx = after.x - before.x
  const dz = after.z - before.z
  const step = Math.hypot(dx, dz)
  if (step < 1) return
  return hunts.find((h) => {
    if (!(h.hp > 0 && h.contributors > 0)) return false
    const x = h.x - after.x
    const z = h.z - after.z
    return x * dx + z * dz > 16 * step && Math.abs(x * dz - z * dx) <= step
  })
}

// A single poll may span a turn in the road. Only events targeting the
// hero record their position. Outgoing strikes record the foe's instead.
export function watchedRally(before, own, hunts) {
  const last = own.at(-1)
  if (last?.action !== 'move') return
  for (let i = own.length - 2; i >= 0; i--) {
    if (own[i].target === before.id) return approachingRally(own[i], last, hunts)
  }
  return approachingRally(before, last, hunts)
}
