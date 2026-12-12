import { fieldOfView } from './framing.mjs'

const tangent = Math.tan((fieldOfView * Math.PI) / 360)

// The court floor is at y=.1. Keep the distance long even on a face close-up
// so perspective doesn't enlarge the nose or flatten the sides of the head.
export function portraitLens(detail, width, height) {
  const close = detail === 'face'
  const full = detail === 'full'
  const span = full ? 2.19 : close ? 0.54 : 1.21
  const breadth = full ? 1.04 : close ? 0.435 : 1.15
  const compact = width < 730
  const top = compact ? 72 : 24
  const bottom = compact ? 120 : 24
  const free = Math.max(0.38, 1 - (top + bottom) / height)
  const view = Math.max(span / free, (breadth * height) / width)
  const center = (full ? 1.048 : close ? 1.803 : 1.495) + (view * (top - bottom)) / (2 * height)
  const distance = 5.4
  return { center, distance, zoom: (distance * 2 * tangent) / view }
}

// Keep the leader in the opening between the map and the action bar. The
// camera follows the same feet as the tactical view, so picking never needs
// an artificial offset in world space. Pan less as the phone gets narrower.
export function roadLens(width, height, bar, zoom) {
  const side = width / height
  const landscape = height < 550 && width >= 560
  const top = landscape ? 0.194 : width <= 900 ? Math.min(0.29, 166 / height) : 0.14
  const bottom = Math.min(0.42, Math.max(0.21, (bar + 26) / height))
  const opening = Math.max(0.31, 1 - top - bottom)
  const distance = (1.96 * zoom) / (2 * tangent * opening)
  const lift = (top - bottom) * distance * tangent - 0.1
  const pan = Math.min(
    0.78,
    distance * tangent * side * 0.27,
    0.25 + Math.max(0, side - 0.58) * 0.68,
  )
  return { distance, lift, pan }
}

// Compare each companion to the ray from the eye to the leader's chest at
// that depth. Camera space faces -Z. The margin excludes bystanders at the
// sides and avoids hiding a figure passing below on steep terrain.
export function blocksSightline(crown, at) {
  if (crown.z >= -0.08 || at.z <= crown.z || at.z >= 1) return false
  const ratio = Math.max(0, at.z / crown.z)
  return Math.abs(at.x - crown.x * ratio) < 0.59 && Math.abs(at.y - crown.y * ratio) < 1.5
}

// The wider camera can turn far enough to put the opponent beside the
// party. Limit that offset on a narrow follow shot, including distant foes.
export function followYaw(player, point, aspect, angle) {
  const bearing = Math.atan2(player.x - point.x, player.z - point.z)
  const delta = Math.atan2(Math.sin(angle - bearing), Math.cos(angle - bearing))
  const offset = Math.atan(tangent * aspect * 0.88)
  return bearing + Math.max(-offset, Math.min(offset, delta))
}

const compass = [
  'ahead',
  'ahead right',
  'right',
  'behind right',
  'behind',
  'behind left',
  'left',
  'ahead left',
]
export function heading(angle) {
  const index = Math.round((angle * 4) / Math.PI)
  return compass[((index % 8) + 8) % 8]
}

// Frame the whole travelling party. Bring the seats closer together on
// a phone while keeping a clear band for every face.
export function partyPortrait(count, width, height, turn = 0) {
  const aspect = width / height
  const upright = aspect < 0.88
  const space = upright ? (count < 4 ? 0.56 : 0.49) : 0.64
  const seats = count === 4 ? [1, 0, 2, 3] : count === 3 ? [1, 0, 2] : count === 2 ? [0, 1] : [0]
  const offsets = seats.map((place, i) => {
    // Give the captain's belt and the opposite raised arm separate outlines.
    const step = count === 4 && !upright ? 0.044 : 0
    const x = (place - (count - 1) * 0.5) * space + (i === 0 ? -step : i === 2 ? step : 0)
    const z = i === 0 ? 0.1 : i === 2 ? -0.27 : i === 1 ? -0.16 : -0.008
    const yaw = i === 0 ? (count === 1 ? 0 : 0.07) : i === 3 ? -0.39 : -Math.sign(x) * 0.22
    return { x, z, yaw }
  })
  // As the outer elbow turns toward the lens it projects farther sideways.
  // Ease to the full orbit allowance by the first 30-degree inspection step.
  const straightMargin = count === 4 && upright ? 1.18 : count === 2 ? 1.14 : 1.11
  const turnWeight = Math.min(1, Math.abs(Math.sin(turn / 2)) / Math.sin(Math.PI / 12))
  const margin = straightMargin + (1.35 - straightMargin) * turnWeight
  const actorWidth = (count - 1) * space + margin
  const top = Math.min(0.2, Math.max(0.11, 78 / height))
  const view = Math.max(1.49, actorWidth / aspect)
  const center = Math.max(0.99, 2.08 - view * (0.5 - top))
  const distance = 6.8
  return { center, distance, zoom: (2 * distance * tangent) / view, offsets }
}
