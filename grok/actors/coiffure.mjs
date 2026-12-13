import { forelocks } from './forelocks.mjs'
import { hairlineEdge, hasBrowCut } from './brow-locks.mjs'
import { silkSweeps, templeFalls } from './silk-sweeps.mjs'
import { joint } from './forge.mjs'
import { hairBrush } from './hair-brush.mjs'
import { dressHair } from './company-hair.mjs'
import { ornaments } from './hair-accents.mjs'

// Part position, sweep around the head, forehead length, temple length,
// outward flick and number of primary sections. All dimensions are head-local.
const styles = {
  marshal: [-0.061, 0.74, 1.22, 0.6, 0.05, 14],
  ironwright: [0.095, -1.05, 0.91, 0.25, 0.018, 13],
  pathfinder: [0.072, -1.36, 1.22, 0.58, 0.019, 14],
  runekeeper: [-0.024, 0.51, 1.4, 0.47, 0.009, 16],
  glasswing: [0.089, -1.57, 0.99, 0.68, 0.017, 16],
  watchtower: [-0.056, 1.53, 1.16, 0.48, 0.042, 17],
  aegis: [0.081, -1.84, 1.09, 0.37, 0.024, 16],
  thorn: [-0.072, 1.07, 1.25, 0.63, 0.039, 14],
  astrolabe: [0.029, -1.32, 1.29, 0.51, 0.032, 17],
  oathkeeper: [-0.086, 1.54, 0.96, 0.53, 0.012, 15],
  goldveil: [0.076, -1.33, 1.04, 0.61, 0.012, 16],
  augur: [0.058, -1.07, 1.12, 0.51, 0.018, 15],
  herald: [-0.093, 1.86, 1.08, 0.55, 0.034, 14],
}
const tau = Math.PI * 2
const clamp = (x) => Math.max(0, Math.min(1, x))
const smooth = (x) => {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}

export function coiffure(w, head, alias, base, shine, length) {
  const [part, twist, brow, temple, flick, n] = styles[alias]
  const loose = joint(head, 'tresses', 0, 0, -0.005),
    brush = hairBrush(loose, base, shine, alias === 'goldveil')
  const hand = Math.sign(twist)
  const smith = alias === 'ironwright'
  // Keep the widths continuous around the head, then separate each section
  // below the hairline. Narrowing in longitude gives a true pointed tip
  // rather than cutting a sawtooth along the bottom of an ellipsoid.
  function surface(u, t, sector = Math.floor(u * n)) {
    const s = u * n - sector,
      seed = Math.cos((tau * (sector + 0.4) * 5) / n)
    const envelope = smooth((t - 0.50) / 0.50),
      shrink = envelope ** 1.4
    const center = 0.48 + 0.18 * seed
    const tipBias = hand * (0.76 + 0.46 * Math.sin(sector * 2.1))
    const axis = ((sector + s + (center - s) * shrink + tipBias * envelope) / n) * tau - Math.PI
    const front = (1 + Math.cos(axis)) * 0.5,
      side = 1 - Math.max(0, Math.cos(axis))
    const flow = 0.128 * Math.sin(3 * axis + 0.4) + 0.066 * Math.sin(5 * axis - 0.7)
    const longitude = axis + flow + twist * (1 - t) + hand * 0.23 * Math.sin(Math.PI * t)
    // A raised opening over the part; other locks reach the brow and temples.
    const opening = Math.exp(-(((axis + 0.71 * hand) / 0.52) ** 2))
    const end = brow + 0.54 + temple * side + 0.33 * (1 - Math.cos(axis)) * 0.5 - 0.29 * front * opening
    const templeFade = smith ? 0.38 * Math.sin(axis) + 0.1 * front : 0
    const centerPart = alias === 'marshal' ? 0.27 * Math.exp(-((axis / 0.6) ** 2)) : 0
    const lat = t * (end - templeFade - centerPart) + (0.22 * seed + 0.07 * Math.sin(sector * 1.37)) * envelope
    const ridge = Math.sin(Math.PI * s) ** 2
    const wave = Math.sin(lat)
    const shell =
      0.012 * ridge * Math.sin(Math.PI * t) + 0.002 * Math.cos(3 * axis) * Math.sin(Math.PI * t)
    const flare = flick * (0.66 + 0.44 * seed) * envelope
    const lean = hand * 0.02 * envelope * Math.sin(sector)
    const quiff = smith ? Math.max(0, Math.cos(lat)) * (0.029 + 0.024 * Math.cos(axis + 1.1)) : 0
    // Rotate the longitude grid around the ellipsoid to locate the whorl.
    // Translating the crown sideways would expose the opposite temple.
    const tilt = (part / 0.215) * (1 - t) ** 1.25
    const x = wave * Math.sin(longitude),
      y = Math.cos(lat)
    const point = [
      (0.217 + shell + flare) * (x * Math.cos(tilt) + y * Math.sin(tilt)) + lean,
      0.108 + (0.263 + shell) * (y * Math.cos(tilt) - x * Math.sin(tilt)) + flare * 0.31 + quiff,
      -0.004 + (0.212 + shell + flare) * wave * Math.cos(longitude),
    ]
    // Lift the lower fringe on its approach to each iris. The brow opening
    // blends out over the center part and both temples.
    const iris =
      smooth((Math.abs(point[0]) - 0.036) / 0.025) * (1 - smooth((Math.abs(point[0]) - 0.114) / 0.031))
    const clearance = iris * smooth((point[2] - 0.127) / 0.035)
    point[1] += Math.max(0, 0.108 - point[1]) * clearance
    return point
  }
  // The narrow openings between lofted tips reveal the shadow of the
  // roots. This fitted lining is wholly beneath the crown, including
  // the off-centre whorl; it ends at the anatomical hairline.
  const cutBrow = hasBrowCut(alias)
  brush.grid(
    head,
    cutBrow ? 60 : 32,
    cutBrow ? 7 : 11,
    (u, t) => {
      const axis = u * tau - Math.PI
      const a = cutBrow ? axis - 0.31 * Math.sin(axis) : axis,
        side = (1 - Math.cos(a)) * 0.5
      const ear = alias === 'pathfinder' ? 0.42 * Math.exp(-((Math.abs(a) - 1.65) ** 2) / 0.19) : 0
      const lat = t * (1.18 + 1.35 * side + 0.12 * Math.sin(a * 2 + 0.4) - ear + hairlineEdge(alias, a))
      return [
        0.211 * Math.sin(lat) * Math.sin(a),
        0.108 + 0.252 * Math.cos(lat),
        -0.002 + 0.202 * Math.sin(lat) * Math.cos(a),
      ]
    },
    n,
    0.72,
    120,
  )
  if (!silkSweeps(brush, head, alias)) {
    for (let k = 0; k < n; k++) brush.grid(head, 4, 16, (u, t) => surface((k + u) / n, t, k), 1, 1, k)
  }
  dressHair(brush, head, loose, alias, surface, hand, length)
  forelocks(brush, head, alias)
  templeFalls(brush, head, alias)
  ornaments(w, head, loose, alias)
  brush.finish(alias === 'runekeeper')
}
