import { MathUtils } from 'three'
import { timing } from './actors/combat.mjs'

// Shoot an exchange as one continuous move. Open on the acting hero,
// pass the focus at contact and let the return carry the camera back out.
// Each half can also play alone (a finishing blow, a partial watch poll).
const bridge = 0.69
const ease = MathUtils.smoothstep

export function turnTrack(beat, time) {
  if (!beat || time < beat.start || time >= beat.until) return
  const elapsed = time - beat.start
  const duration = beat.until - beat.start
  const { style, action, counter, linked } = beat
  const support = action === 'guard' || action === 'rest'
  const profile = style && timing(style)
  if (!profile && !support) return
  const lift = profile ? profile.windup : duration * (action === 'guard' ? 0.78 : 0.53)
  const impact = profile ? lift + profile.travel : lift + 0.12 * duration
  const rise = ease(elapsed, 0, lift)
  const travel = ease(elapsed, lift * 0.74, impact)
  const relax = ease(elapsed, Math.min(impact, duration * 0.78), duration)
  const amount = counter
    ? (linked ? bridge + 0.15 * rise : 0.84 * rise) * (1 - relax)
    : rise * ((support ? 0.78 : 1) * (1 - relax) + (linked ? bridge : 0) * relax)
  if (amount <= 0) return

  // The signs point toward the party on the left and the guardian on
  // the right. Both sides of the cut agree on the outgoing composition.
  const gaze = counter ? 1 - 1.82 * travel : -1 + 2 * travel
  // Keep the captain to one side of the fourth seat through the landing.
  const follow = style === 'sweep' ? -1 + 2 * ease(elapsed, impact, duration) : gaze
  return { actor: beat.a, amount, gaze, follow }
}
