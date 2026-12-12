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

const openingRow = [[0], [-0.72, 0.83], [0, -1.63, 1.63], [-0.51, -1.83, 0.64, 1.92]]
const phoneRows = [[0], [-0.22, 0.253], [0.052, -0.632, 0.64], [-0.189, -0.764, 0.338, 0.787]]
const phoneSpan = [1.23, 1.23, 1.59, 1.82]
const backRow = [0, -0.87, -1.28, -0.92]

export function openingPortrait(count, width, height) {
  const aspect = width / height
  const narrow = aspect < 0.94
  const four = count === 4
  const zoom = 1.8
  // At arm's length the captain's shoulder can hide a smaller companion.
  // On phones bring the second row forward and separate the center pair.
  const depth = narrow ? (count >= 3 ? 0.54 : 0.89) : 0.24
  const view = narrow
    ? Math.max(2.26, phoneSpan[count - 1] / aspect)
    : Math.max(width <= 900 ? 2.02 : 1.58, (four ? 2.99 : 2.4) / aspect)
  const offsets = openingRow[count - 1].map((cross, i) => ({
    x: narrow ? phoneRows[count - 1][i] : cross * 0.445,
    z: i ? backRow[i] * (narrow && count < 3 ? 0.6 : 0.33) : depth,
    yaw: -cross * 0.125,
  }))
  // Reserve the portrait strip above the head in the captain's plane.
  const strip = width <= 900 && aspect < 1.2
  const leadSpan = view - (depth * 2 * tangent) / zoom
  const center = Math.max(
    narrow ? 1.386 : 1.546,
    strip ? 2.01 - (height <= 685 ? 0.19 : 0.23) * leadSpan : 0,
  )
  return { center, distance: (view * zoom) / (2 * tangent), zoom, offsets }
}

function partyRow(count, space, depths) {
  const seats = count === 4 ? [1, 0, 2, 3] : count === 3 ? [1, 0, 2] : count === 2 ? [0, 1] : [0]
  return seats.map((place, i) => {
    const x = (place - (count - 1) * 0.5) * space
    const z = depths[i]
    const yaw = i === 0 ? (count === 1 ? 0 : 0.07) : i === 3 ? -0.39 : -Math.sign(x) * 0.22
    return { x, z, yaw }
  })
}

// The original frame also sets the tier breakpoint and fallback for
// Party zoom. Only the full Party shot needs the extra sleeve allowance.
function partyFrame(count, width, height, turn, spacing = 0) {
  const aspect = width / height
  const upright = aspect < 0.88
  // The four-seat view needs its widest frame at the hair silhouette
  // around 60–75 degrees. Avoid jumping to full width on the first turn.
  const front = count === 4 ? 0.95 : count === 2 ? 1.14 : 1.11
  const profile = count === 4 ? 1.43 : 1.35
  const turnWeight = Math.min(
    1,
    Math.abs(Math.sin(turn / 2)) / Math.sin(Math.PI / (count === 4 ? 6 : 12)),
  )
  const margin = front + (profile - front) * turnWeight
  const span = count === 4 ? 3 * 0.717 : (count - 1) * (upright ? 0.56 : 0.64)
  // The forward pilot in a pair can swing a long cape past the elbow.
  const rear = Math.sin(turn / 2) ** 2
  const allowance = count === 2 ? 1.09 + 0.09 * rear : count === 4 ? 0.94 : 0.97
  const sleeveWidth = (count - 1) * spacing + allowance + 0.2 * turnWeight
  const actorWidth = spacing ? Math.max(span + margin, sleeveWidth) : span + margin
  const top = Math.min(0.2, Math.max(count === 4 ? 0.1 : 0.11, 78 / height))
  const view = Math.max(1.49, actorWidth / aspect)
  const center = Math.max(0.99, 2.08 - view * (0.5 - top))
  const distance = 6.8
  return { center, distance, zoom: (2 * distance * tangent) / view }
}

export function partyPortrait(count, width, height, turn = 0) {
  // Stagger the feet enough for the outer sleeves to sweep past the
  // captain without sliding the pilots sideways during a turn.
  const spacing = 0.74
  const depths = count === 4 ? [0.1, -0.22, -0.33, 0.02] : [0.1, -0.22, -0.31]
  const offsets = partyRow(count, spacing, depths)
  return { ...partyFrame(count, width, height, turn, spacing), offsets }
}

// On tall canvases use the depth of a second tier. The leader stays in
// the foreground. On wide canvases crop a single row below the waist.
export function closePartyPortrait(count, width, height, turn = 0) {
  if (count < 2) return partyPortrait(count, width, height, turn)
  const aspect = width / height
  const top = Math.max(0.09, 76 / height)
  const bottom = Math.max(0.1, (width < 730 && height >= 550 ? 120 : 76) / height)
  const free = Math.max(0.36, 1 - top - bottom)
  const wide = partyFrame(count, width, height, 0)
  const wideView = (2 * wide.distance * tangent) / wide.zoom
  // Pick tiers once at rest. Even when falling back to the wider framing,
  // leave elbow room for both neighbors to turn in place.
  const tiered = count > 2 && aspect < 1 && 1.42 / free < wideView
  const rise = tiered ? 0.68 : 0
  const spacing = 0.78
  const half = spacing / 2
  const offsets = tiered
    ? [
        { x: count === 3 ? 0 : -half, z: 0.14, yaw: 0.14 },
        { x: -half, z: -1, yaw: 0.17, lift: rise },
        ...(count === 3 ? [] : [{ x: half, z: -0.16, yaw: -0.2 }]),
        { x: half, z: -1.16, yaw: -0.23, lift: rise },
      ]
    : partyRow(count, spacing, count === 4 ? [0.1, -0.12, -0.23, 0.02] : [0.1, -0.16, -0.27])
  const breadth = tiered ? 1.4 : (count - 1) * spacing + 0.72
  const vertical = (tiered ? 1.42 : 0.74) / free
  if (vertical >= wideView) return { ...partyFrame(count, width, height, turn), offsets }
  const distance = 5.4
  const view = Math.max((breadth + 0.15 * Math.abs(Math.sin(turn))) / aspect, vertical)
  const center = Math.max(
    (tiered ? 1.89 : 1.56) + view * (top - bottom) / 2,
    (tiered ? 2.62 : 2.03) - view * (0.5 - top),
  )
  return { center, distance, zoom: (2 * distance * tangent) / view, offsets, rise }
}
