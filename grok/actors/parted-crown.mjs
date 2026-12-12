// Continuous at the roots. Each panel only converges on its own curved
// point below the whorl; the fitted dark lining shows between the tips.
const tau = 2 * Math.PI
const ease = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

export function partedCrown(brush, head, alias, count) {
  const marshal = alias === 'marshal', smith = alias === 'ironwright'
  const scout = alias === 'pathfinder'
  const part = smith ? 0.49 : marshal ? 0.10 : scout ? 0.24 : -0.18
  for (let k = 0; k < count; k++) {
    const center = (k + 0.5) * tau / count - Math.PI
    const pick = Math.sin(k * 2.37 + 0.5)
    brush.grid(head, 6, 23, (u, t) => {
      const start = (k + u) * tau / count - Math.PI
      const split = ease((t - 0.46) / 0.54)
      const a = start + split * (center + 0.052 * pick - start)
      const back = (1 - Math.cos(a)) * 0.5
      const toward = Math.tanh(Math.sin(a - part) * 3.4)
      const wave = Math.sin(Math.PI * t)
      const sweep = smith ? -0.93 * (1 - t) - 0.32 * wave :
        toward * (marshal ? 0.49 : 0.32) * wave
      const lon = a + sweep + 0.075 * split * pick
      const front = Math.max(0, Math.cos(a))
      const notch = Math.exp(-(((a - part) / 0.49) ** 2))
      const end = smith ? 1.38 + 0.72 * back - 0.30 * Math.sin(a) :
        1.51 + 0.78 * back + (marshal ? 0.42 : 0.27) * Math.abs(Math.sin(a))
      const lat = t * (end - 0.19 * notch) + split * (0.19 * pick - 0.07 * front)
      const channel = Math.sin(Math.PI * u) ** 2
      const relief = wave * (0.007 + 0.0025 * channel)
      const rr = (0.215 + relief) * Math.sin(lat)
      const tip = split * t * t
      let x = rr * Math.sin(lon) + part * 0.14 * (1 - t) ** 2
      let y = 0.107 + (0.271 + relief) * Math.cos(lat)
      let z = (0.219 + relief) * Math.sin(lat) * Math.cos(lon) - 0.01
      if (smith) {
        // Raise the quiff from the crown itself. A separate plate here
        // leaves a row of openings visible end-on against the sky.
        const crest = Math.exp(-(((x + 0.045) / 0.145) ** 2 + ((z - 0.065) / 0.16) ** 2))
        const lift = crest * (1 - ease((lat - 0.36) / 1.12))
        y += 0.082 * lift
        x -= 0.040 * lift
      }
      // Feed the captain's sections inward to the small tie. The cut and
      // long curtains have independent, offset points over their underlayer.
      if (marshal) {
        x *= 1 - 0.39 * back * tip
        z -= 0.089 * back * tip
        y -= 0.043 * back * tip
      } else {
        z -= (smith ? 0.032 : 0.066) * back * tip
      }
      // Break the outer contour only where the ends have already separated.
      x += 0.010 * pick * tip * tip * Math.sin(lon)
      y -= 0.012 * pick * tip * tip
      return [x, y, z]
    }, 1, 0.98 + 0.024 * pick, 206 + k)
  }
}
