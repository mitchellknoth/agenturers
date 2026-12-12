const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

// A watch poll can contain several full steps. Share the fraction of the
// remaining trip only with heroes near us at both ends, including flank offsets.
export function companyStride(start, end, dt) {
  const distance = gap(start, end)
  if (distance <= 0.02) return
  const progress = distance <= dt * 16 + 0.02 ? 1 : (dt * 16) / distance
  // The actor loop can move the leader before it reaches an ally.
  const origin = { x: start.x, z: start.z }
  return {
    progress,
    follow(from, to) {
      if (gap(from, origin) <= 12 && gap(to, end) <= 12) return progress
    },
  }
}

// Don't launch a spell across the map while a travel animation is still
// catching up. Use staged separation so ranged attacks and flanks still work.
export function exchangeReady(a, b, endA, endB) {
  return gap(a, b) <= gap(endA, endB) + 1.5
}
