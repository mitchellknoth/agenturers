import { fieldOfView } from './framing.mjs'

const tangent = Math.tan((fieldOfView * Math.PI) / 360)

// The court floor is at y=.1. Keep the distance long even on a face close-up
// so perspective doesn't enlarge the nose or flatten the sides of the head.
export function portraitLens(detail, width, height) {
  const close = detail === 'face'
  const full = detail === 'full'
  const span = full ? 2.19 : close ? 0.54 : 1.21
  const breadth = full ? 1.04 : close ? 0.435 : 0.94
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
  const pan = Math.min(0.78, Math.max(0, (side - 0.65) * 0.74))
  return { distance, lift, pan }
}

// Compare each companion to the ray from the eye to the leader's chest at
// that depth. Camera space faces -Z. The margin excludes bystanders at the
// sides and avoids hiding a figure passing below on steep terrain.
export function blocksLeader(crown, at) {
  if (crown.z >= -0.08 || at.z <= crown.z || at.z >= 1) return false
  const ratio = Math.max(0, at.z / crown.z)
  return Math.abs(at.x - crown.x * ratio) < 0.59 && Math.abs(at.y - crown.y * ratio) < 1.5
}
