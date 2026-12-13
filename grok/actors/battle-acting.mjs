import { MathUtils } from 'three'

const ease = MathUtils.smoothstep

// Contact already has a sharp recoil. Let the supporting leg take the load
// later, then push back up through the shoulder before settling into guard.
export function catchWeight(hurt) {
  return ease(hurt, 0.035, 0.17) * (1 - ease(hurt, 0.17, 0.38))
}

export function counterPose(role, hurt, recoil, weight, guard, chest, head, arms, hands) {
  const warden = role === 'warden'
  const ranger = role === 'ranger'
  const turn = ranger ? -1 : 1
  const open = recoil * (1 - guard)
  const brace = recoil * guard
  const trail = ease(hurt, 0, 0.098) * (1 - ease(hurt, 0.098, 0.31))
  // Roll away from the blow, then fold forward over the planted leg.
  // Keep the guard between the face and the attacker on a blocked hit.
  chest.rotation.y += turn * (0.56 * open - 0.23 * weight + 0.19 * brace)
  chest.rotation.z += turn * (0.25 * open - 0.14 * weight)
  chest.rotation.x += 0.37 * weight + 0.32 * brace
  head.rotation.y -= turn * (0.34 * open - 0.19 * weight)
  head.rotation.x += 0.23 * weight + 0.2 * brace
  head.rotation.z -= turn * 0.16 * trail

  // The shield stays forward. A scout pulls the string hand back while a
  // caster opens both elbows and brings the free palm in on recovery.
  const spread = trail * (1 - guard)
  arms[0].rotation.z -= (ranger ? 0.94 : 0.58) * spread + 0.24 * brace
  arms[1].rotation.z += (warden ? 0.23 : 0.77) * spread
  arms[1].rotation.x -= (warden ? 1.02 : ranger ? 0.59 : 0.22) * open
  arms[0].rotation.x += (ranger ? 0.46 : warden ? -0.42 : 0.12) * open
  hands[0].rotation.x -= (ranger ? 0.84 : 0.42) * weight
  hands[1].rotation.x -= 0.62 * weight * (1 - guard)
}

// Reuse one set of face controls per rig. The jaw is independent of
// focus/flinch/relief and driven by exertion rather than speech sounds.
export function battleFace(pose, style, draw, cut, focus, guard, rest, hurt, recoil, smile) {
  const release = style === 'sweep' ? 0.88 : style === 'flight' ? 0.25 : 0.62
  const breath = ease(hurt, 0, 0.065) * (1 - ease(hurt, 0.105, 0.31))
  const effort = Math.max(release * cut, 0.18 * draw, 0.2 * guard, 0.24 * rest)
  pose.open = effort * (1 - recoil) + breath * (0.78 - 0.55 * guard)
  pose.round = 0.56 * rest + 0.24 * breath - 0.38 * guard
  pose.teeth = Math.max(focus, guard)
  pose.tongue = 0.28 * pose.open
  pose.brow = -0.78 * focus * (1 - recoil) + 0.59 * recoil
  pose.wide = 0.85 * recoil - 0.28 * draw + 0.22 * cut
  pose.smile = 0.72 * smile - 0.36 * recoil - 0.12 * focus
  pose.gaze = 0.051 * draw - 0.037 * cut
  pose.lower = rest * 0.64
  return pose
}
