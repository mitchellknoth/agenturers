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

const kneeDepth = { sweep: 0.05, flight: 0.069, spell: 0.078, brand: 0.137 }

// Let the torso take the blow before the legs catch up. The screen hit,
// creature pose and next counter all use the original contact clock.
export function yieldAtKnees(style, time) {
  if (time >= 0.32) return 0
  const catchBeat =
    style === 'spell' ? gesture(time, 0.126, 0.217, 0.32) : gesture(time, 0.015, 0.126, 0.32)
  return (kneeDepth[style] ?? 0) * catchBeat
}

export function reactToHit(kind, style, time, recoil, body, chest, head, arms) {
  // A delayed muscular catch follows the immediate contact recoil.
  const catchBeat = gesture(time, 0.035, 0.13, 0.32)
  const spirit = kind === 'wraith'
  const king = kind === 'king'
  const loose = spirit ? 1 : king ? 0.72 : 0.63
  const drag = loose * catchBeat
  const snap = loose * recoil
  if (king) {
    // Brace the long props away from the crown and hips as the chest turns.
    arms[0].rotation.x -= 0.82 * recoil
    arms[1].rotation.x -= 0.44 * recoil
  }
  if (style === 'sweep') {
    // Let the cut turn the shoulders. The trailing arm opens late.
    chest.rotation.y += 0.61 * snap - 0.32 * drag
    chest.rotation.z += 0.367 * snap
    arms[1].rotation.z += (king ? 0.65 : 1.14) * drag
    arms[0].rotation.x -= 0.75 * drag
    head.rotation.y -= 0.51 * snap
    if (spirit) {
      body.position.x += 0.084 * catchBeat
      body.rotation.x += 0.094 * recoil
      body.position.y += 0.086 * recoil
    }
  } else if (style === 'flight') {
    // Fold around the narrow impact, one shoulder higher than the other.
    chest.rotation.x += 0.62 * recoil + 0.11 * drag
    chest.rotation.y -= 0.37 * snap
    chest.rotation.z -= 0.153 * snap
    head.rotation.x += 0.35 * recoil
    arms[0].rotation.x -= 0.82 * drag
    arms[1].rotation.z += 0.22 * recoil
    if (!king) arms[1].rotation.x -= 0.77 * drag
    if (spirit) {
      body.position.z -= 0.105 * catchBeat
      body.position.y += 0.035 * recoil
    }
  } else if (style === 'spell') {
    // Lift both elbows and leave them suspended through the crest.
    arms[0].rotation.z -= (king ? 0.23 : 1.44) * drag
    if (king) arms[0].rotation.x -= 0.81 * drag
    arms[1].rotation.z += (king ? 0.99 : 1.61) * drag
    arms[1].rotation.x -= 0.42 * drag
    chest.rotation.x += 0.43 * drag + 0.13 * recoil
    head.rotation.x -= 0.062 * snap
    if (spirit) body.position.y += 0.112 * catchBeat
  } else if (style === 'brand') {
    // The seal pins the shoulders down until the mark catches.
    chest.rotation.x += 0.32 * recoil + 0.235 * drag
    head.rotation.x += 0.44 * recoil + 0.32 * drag
    arms[0].rotation.z -= (king ? 0.06 : 0.45) * snap
    arms[1].rotation.z += 0.45 * snap
    if (spirit) body.position.y -= 0.012 * catchBeat
  } else if (spirit) {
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

// The model leaves its mark only during a staged Warden strike. The
// shoulders and the trail already use this clock. Hold both displacement
// and the rear foot steady at contact, then spring back before the reply.
export function sweepStep(time, profile, span) {
  const { windup, travel, recover } = profile
  const hit = windup + travel
  const takeoff = windup * 0.44
  const landing = windup + travel * 0.64
  const pushBack = hit + 0.034
  const home = hit + recover - 0.018
  const forward = Math.max(0, Math.min(1, (time - takeoff) / (landing - takeoff)))
  const back = Math.max(0, Math.min(1, (time - pushBack) / (home - pushBack)))
  const advance = 4 * forward * (1 - forward)
  const retreat = 4 * back * (1 - back)
  const strength = Math.min(1, span / 1.35)
  const brace =
    gesture(time, 0, takeoff, windup) +
    gesture(time, landing, hit, hit + 0.068) +
    0.42 * gesture(time, hit + 0.17, home - 0.028, hit + recover)
  const fraction = ease(forward) - ease(back)
  return {
    fraction,
    distance: span * fraction,
    rise: strength * (0.102 * advance + 0.072 * retreat),
    launch: strength * advance,
    returnArc: strength * retreat,
    sink: strength * 0.066 * brace,
  }
}
