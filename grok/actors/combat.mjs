// Times in seconds on the same playback clock as the actor pose.
const attacks = {
  sweep: { windup: 0.22, travel: 0.18, recover: 0.27, color: 0xffcb73 },
  flight: { windup: 0.31, travel: 0.25, recover: 0.19, color: 0x6df7cb },
  spell: { windup: 0.38, travel: 0.32, recover: 0.24, color: 0xc79bff },
  brand: { windup: 0.38, travel: 0.32, recover: 0.32, color: 0xffb7f4 },
  rend: { windup: 0.25, travel: 0.22, recover: 0.28, color: 0xff6246 },
}
export function technique(kind, action) {
  if (action !== 'strike' && action !== 'mark') return null
  if (action === 'mark') return 'brand'
  if (kind === 'seer') return 'spell'
  if (kind === 'warden') return 'sweep'
  if (kind === 'ranger') return 'flight'
  return 'rend'
}
export const timing = (key) => attacks[key]

// Guard reaches its held pose before the counter starts winding up.
// Recovery of offensive actions includes the defender's recoil at contact.
export function beatLength(style, action) {
  if (style) {
    const { windup, travel, recover } = timing(style)
    return windup + travel + Math.max(0.32, recover)
  }
  if (action === 'guard') return 0.31
  if (action === 'rest') return 0.92
  return 0
}
