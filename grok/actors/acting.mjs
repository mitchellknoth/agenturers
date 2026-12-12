// Pose envelopes use the same release and contact times as the projectile.
// A short overlap lets the shoulders catch the hips, then the wrist catches
// the shoulder. Sampling any phase depends only on the playback clock.
function ease(value) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}
function gesture(time, start, peak, end) {
  return ease((time - start) / (peak - start)) * (1 - ease((time - peak) / (end - peak)))
}

export function actStrike(style, time, timing, chest, head, arms, hands) {
  const release = timing.windup, contact = release + timing.travel, end = contact + timing.recover
  const gather = gesture(time, 0, release * 0.79, release + 0.065)
  const reach = gesture(time, release - 0.06, release + timing.travel * 0.48, end)
  const follow = gesture(time, release + 0.025, contact + 0.045, end)
  if (style === 'sweep') {
    // Turn the ribs under the sword shoulder and carry the blade past
    // contact on the diagonal. The free elbow counters the blade's mass.
    chest.rotation.y += 0.27 * gather - 0.4 * reach + 0.19 * follow
    chest.rotation.z += 0.16 * gather - 0.18 * follow
    arms[0].rotation.y += 0.65 * gather - 1.22 * reach
    arms[0].rotation.z += 0.38 * follow
    hands[0].rotation.x += -0.61 * gather + 0.33 * follow
    arms[1].rotation.x += 0.39 * reach - 0.55 * gather
    head.rotation.y += 0.21 * reach
  } else if (style === 'flight') {
    // The string hand folds beside the jaw and snaps past the ear while
    // the forward arm continues to sight down the arrow during flight.
    chest.rotation.y += 0.37 * gather + 0.26 * reach
    chest.rotation.z -= 0.14 * gather
    arms[1].rotation.x -= 0.56 * reach
    arms[1].rotation.y -= 0.35 * gather
    arms[0].rotation.y += 0.56 * gather + 0.77 * follow
    arms[0].rotation.z += 0.21 * follow
    hands[0].rotation.x -= 0.68 * follow
    head.rotation.y -= 0.23 * gather
  } else {
    // One palm lifts the spell, then the opposite shoulder rolls under
    // the leading hand. The trailing elbow opens as the light departs.
    chest.rotation.y += 0.37 * gather - 0.55 * reach
    chest.rotation.z += -0.18 * gather + 0.2 * follow
    arms[0].rotation.x -= 0.57 * gather + 0.74 * reach
    arms[0].rotation.y -= 0.52 * gather - 0.41 * follow
    arms[1].rotation.x += 0.42 * gather - 0.27 * follow
    arms[1].rotation.z += 0.65 * follow
    hands[0].rotation.x -= 0.58 * gather - 0.36 * follow
    head.rotation.x -= 0.14 * gather
  }
}

export function reactToHit(kind, time, recoil, body, chest, head, arms) {
  // A delayed muscular catch follows the immediate contact recoil.
  const catchBeat = gesture(time, 0.035, 0.13, 0.32)
  if (kind === 'wraith') {
    body.position.y += 0.14 * catchBeat
    chest.rotation.z += 0.35 * recoil - 0.22 * catchBeat
    arms[1].rotation.z += 0.67 * catchBeat
  } else if (kind === 'golem') {
    chest.rotation.y -= 0.27 * recoil
    chest.rotation.x += 0.24 * catchBeat
    arms[0].rotation.x -= 0.48 * catchBeat
  } else if (kind === 'king') {
    chest.rotation.z -= 0.21 * recoil
    arms[0].rotation.x -= 0.64 * catchBeat
    head.rotation.y += 0.31 * catchBeat
  }
}
