// Four square motifs drawn into the four atlas cells: a leaf spray, continuous leaf bed, needle fan and
// flowering spray. All are tinted by the planted tree's existing palette.
export function paintCanopy(ctx) {
  const tau = Math.PI * 2
  function leaf(x, y, angle, length, width, color) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(length * 0.24, -width, length * 0.76, -width * 0.8, length, -width * 0.17)
    ctx.bezierCurveTo(length * 0.65, width * 0.7, length * 0.19, width * 0.82, 0, 0)
    ctx.fillStyle = color
    ctx.fill()
    ctx.restore()
  }
  function twig(x, y, cx, cy, tx, ty, weight, tone) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(cx, cy, tx, ty)
    ctx.strokeStyle = tone
    ctx.lineWidth = weight
    ctx.stroke()
  }
  for (const cell of [0, 2, 3]) {
    ctx.save()
    ctx.translate(cell * 128, 0)
    const pine = cell === 2
    if (pine) {
      // Overlapping needle pads retain the shape of a bough when the
      // individual needles shrink below a pixel in the valley mist.
      for (let j = 0; j < 8; j++) {
        const t = j / 8
        for (const side of [-1, 1]) {
          const a = side < 0 ? -2.46 : -0.68
          leaf(
            62 - 7 * t,
            125 - 106 * t,
            a,
            62 * (1 - 0.69 * t),
            24 * (1 - 0.63 * t),
            ['#94aa94', '#b0c4a4', '#a4b89b'][j % 3],
          )
        }
      }
    }
    twig(62, 124, 67, 64, 53, 9, pine ? 2.4 : 3.3, '#897968')
    for (let j = 0; j < 9; j++) {
      const t = j / 9
      const y = 114 - 100 * t,
        x = 63 - 9 * t * t
      for (const s of [-1, 1]) {
        const span = (pine ? 53 : 41) * (1 - 0.69 * t) * (0.89 + 0.11 * Math.cos(j * 2 + s))
        const lift = 20 + 9 * Math.sin(j * 1.3 + s)
        const tip = x + s * span
        twig(x, y, x + s * span * 0.58, y - 2, tip, y - lift, 1.8, '#9c9579')
        const n = pine ? 10 : 4
        for (let k = 0; k < n; k++) {
          const u = (k + 0.5) / n
          const base = x + s * span * u
          const tilt = pine ? -0.85 : -0.58
          const angle = s < 0 ? Math.PI - tilt : tilt
          const ink = ['#c2cab5', '#e8eac9', '#a4b5a6', '#fff1ce'][(j + k + (s + 1)) % 4]
          leaf(
            base,
            y - lift * u * u,
            angle + s * 0.23 * Math.sin(k * 2 + j),
            (pine ? 13 : 15) * (1 - 0.43 * t),
            pine ? 2.5 : 5,
            ink,
          )
        }
        if (cell === 3 && (j + s) % 2 === 0) {
          for (let k = 0; k < 5; k++) leaf(tip, y - lift, (k * tau) / 5 + 0.27 * j, 9.4, 5.9, '#fff4ef')
          ctx.fillStyle = '#e7cc98'
          ctx.fillRect(tip - 1.3, y - lift - 1.3, 2.6, 2.6)
        }
      }
    }
    ctx.restore()
  }
  ctx.save()
  ctx.beginPath()
  ctx.rect(128, 0, 128, 128)
  ctx.clip()
  ctx.fillStyle = '#c6c5bd'
  ctx.fillRect(128, 0, 128, 128)
  for (let i = 0; i < 390; i++) {
    const x = 124 + ((i * 79) % 137),
      y = -6 + ((i * 101) % 139)
    const flow = Math.sin(y * 0.067) + 0.45 * Math.cos(x * 0.13)
    leaf(x, y, flow, 7 + (i % 8), 2.8 + (i % 4), ['#a8a9a4', '#e2ded2', '#fff4e0', '#ceccc0'][i % 4])
  }
  ctx.restore()
}
