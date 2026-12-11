// Times in seconds on the same playback clock as the actor pose.
const attacks = {
  sweep: { windup: 0.22, travel: 0.18, recover: 0.27, color: 0xffcb73 },
  flight: { windup: 0.31, travel: 0.25, recover: 0.19, color: 0x6df7cb },
  spell: { windup: 0.38, travel: 0.32, recover: 0.24, color: 0xc79bff },
  rend: { windup: 0.25, travel: 0.22, recover: 0.28, color: 0xff6246 },
}
export function technique(kind, action) {
  if (action !== 'strike' && action !== 'mark') return null
  if (action === 'mark' || kind === 'seer') return 'spell'
  if (kind === 'warden') return 'sweep'
  if (kind === 'ranger') return 'flight'
  return 'rend'
}
export const timing = (key) => attacks[key]
