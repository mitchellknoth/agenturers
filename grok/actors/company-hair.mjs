import { browLocks, hairlineEdge } from './brow-locks.mjs'
import { combNape, fallBands } from './hair-fall.mjs'
import { overCollar } from './seer-hair.mjs'
import * as T from 'three'
import { scoutTail } from './scout-tail.mjs'
import { leadLocks } from './lead-locks.mjs'

const tau = Math.PI * 2
const uFor = (a) => (a + Math.PI) / tau
const mix = (a, b, t) => a + (b - a) * t
const longHair = new Set(['runekeeper', 'glasswing', 'goldveil', 'oathkeeper', 'astrolabe', 'thorn'])
const cropped = new Set(['ironwright', 'watchtower', 'aegis', 'herald'])

// Astrolabe's shorter outer lock turns back before the longer one.
// Both descend through the tip, including on the side away from the flower.
function orbitCurl(root, side, outer) {
  const path = [
    [0.168, 0.212, 0.094 - outer * 0.04],
    [0.201, 0.152, 0.119 - outer * 0.073],
    [0.215, 0.086, 0.132 - outer * 0.083],
    [0.216, 0.031, 0.134 - outer * 0.078],
  ]
  const tip = outer
    ? [
        [0.239, -0.012, 0.076],
        [0.264, -0.047, 0.105],
        [0.276, -0.078, 0.128],
        [0.269, -0.108, 0.14],
        [0.248, -0.128, 0.144],
      ]
    : [
        [0.227, -0.013, 0.134],
        [0.241, -0.056, 0.135],
        [0.237, -0.094, 0.138],
        [0.216, -0.132, 0.144],
        [0.205, -0.163, 0.149],
        [0.207, -0.187, 0.153],
        [0.222, -0.21, 0.155],
      ]
  return [root, ...path.concat(tip).map(([x, y, z]) => [side * x, y, z])]
}

export function dressHair(brush, head, loose, alias, surface, hand, length) {
  const { grid, ribbon } = brush
  const long = longHair.has(alias),
    short = cropped.has(alias),
    scout = alias === 'pathfinder'
  const trailing = long || alias === 'augur'
  const gold = alias === 'goldveil'
  const smith = alias === 'ironwright'
  const lead = scout || smith || alias === 'marshal' || alias === 'runekeeper'
  if (lead) leadLocks(brush, head, loose, alias)
  const layered = ['runekeeper', 'glasswing', 'augur'].includes(alias)
  const shaped = scout || ['runekeeper', 'glasswing', 'goldveil'].includes(alias)
  const mass =
    alias === 'runekeeper' ? 1.26 : alias === 'augur' ? 0.57 : long ? length * 1.32 : smith ? 0.126 : scout ? 0.168 : short ? 0.165 : 0.248
  // A single flowing mantle under the crown eliminates the gaps between
  // parallel strips at the nape. Its ends separate below the neckline.
  // The interior is a continuous scalloped hem. Only the free ends of a few
  // broad outer sections separate, so turning never opens a bald V at the nape.
  const count = long ? 7 : 6
  function mantle(u, t, reach, bend) {
    const frontEdge = 1 - Math.sin(Math.PI * u)
    const arch = shaped ? frontEdge ** 3 * (0.65 - 1.3 * u) * Math.sin(t * Math.PI * 0.64) : 0
    const a = 1.09 + u * (tau - 2.18) + arch
    const sweep = Math.sin(t * 5.1 + a * 1.4) * t * (long ? 0.062 : 0.027)
    const spill = trailing ? T.MathUtils.smoothstep(t, 0.065, 0.68) : 0
    const radius = 0.149 + 0.052 * Math.sin(Math.PI * t * 0.77) + 0.005 * t
    // Gather the scout’s nape toward the tie, behind the raised jacket collar.
    const gather = scout ? 0.16 * Math.max(0, -Math.sin(a)) * t * t : 0
    return [
      (radius + (long ? 0.043 : 0.011) * t) * Math.sin(a + bend) + sweep + hand * 0.016 * t * t,
      mix(0.164, -reach, t),
      -0.009 - 0.018 * t - gather - spill * (0.10 + (alias === 'runekeeper' ? 0.52 : 0.19) * Math.sin(Math.PI * u)) + (radius + 0.022 * t) * Math.cos(a + bend),
    ]
  }
  if (smith) {
    // One fitted undercut runs from the forehead around the ear to the
    // nape. Its curved outline belongs to the head even when the quiff turns.
    grid(
      head,
      60,
      16,
      (u, t) => {
        const a = ((u % 1) - 0.5) * tau,
          q = Math.abs(a),
          back = (1 - Math.cos(a)) * 0.5
        const sideburn = 0.62 * Math.exp(-(((q - 1.16) / 0.23) ** 2))
        const earArch = 0.28 * Math.exp(-(((q - 1.61) / 0.25) ** 2))
        const lat = (1.25 + 1.45 * back + sideburn - earArch + 0.87 * hairlineEdge(alias, a)) * t
        const radius = Math.sin(lat) + 0.2 * T.MathUtils.smoothstep(lat, 1.9, 2.72)
        return [
          0.213 * radius * Math.sin(a),
          0.104 + 0.26 * Math.cos(lat),
          -0.002 + 0.204 * radius * Math.cos(a),
        ]
      },
      5,
      0.69,
      111,
    )
  } else {
    grid(
      short ? head : loose,
      shaped ? 36 : 24,
      shaped ? 7 : 10,
      (u, t) => {
        const rear = Math.sin(Math.PI * u)
        // Pull the short undercoat up behind the side-locks. Its blunt
        // lower edge otherwise reads as a single plate behind the jaw.
        const croppedNape = scout || alias === 'marshal'
        const reach = mass * (croppedNape
          ? .10 + .48 * rear ** 3 + .055 * Math.sin(5*Math.PI*u)
          : .32 + .46 * rear + .036 * Math.sin(4*Math.PI*u))
        // Shorten the lining between locks so the shirt shows through the
        // open tips, while the nape stays continuous over the shoulders.
        const lining = layered ? reach * (0.77 + 0.10 * Math.cos(u * count * tau)) : reach
        const edge = Math.abs(2 * u - 1)
        const scallop = 0.5 - 0.5 * Math.cos(u * count * tau)
        const cut = shaped
          ? lining * (0.79 - 0.46 * edge ** 3 + 0.13 * scallop)
          : long ? lining * (0.57 + 0.28 * scallop) : lining
        if (trailing) {
          // Sample the depth of the longer outer sections at this height.
          // Normalizing by the short lining alone pulls it through the locks.
          const depth = mass * (0.50 + 0.67 * rear)
          const phase = t * (0.164 + cut) / (0.164 + depth)
          const p = mantle(u, phase, depth, hand * 0.12 * (1 - phase))
          return [0.91 * p[0], p[1], p[2] * 0.89]
        }
        const p = mantle(u, t, cut, hand * 0.12 * (1 - t))
        return [0.93 * p[0], p[1], p[2] * 0.94]
      },
      3,
      0.82,
      trailing ? fallBands.lining : 68,
    )
    for (let k = 0; k < count; k++) {
      grid(
        short ? head : loose,
        4,
        13,
        (u, t) => {
          const split = T.MathUtils.smoothstep(t, 0.33 + 0.13 * Math.sin(k), 1)
          const edgeLock = shaped && (k === 0 || k === count - 1)
          const taper = edgeLock
            ? T.MathUtils.smoothstep(t, 0.17, 1)
            : shaped ? split ** 1.2 : layered ? split * split : split
          const s = u + (0.34 + 0.23 * Math.sin(k * 2) - u) * taper
          const span = (k + s) / count
          const reach = mass * (0.45 + 0.63 * Math.sin(Math.PI * span) + 0.1 * Math.sin(k * 1.9))
          const wave = (0.21 + 0.12 * Math.sin(span * tau)) * Math.sin(t * 4.5 + span * 5.8) * t
          // Sweep the lower sections toward the nape before their points
          // separate again, leaving an uneven edge behind the ear.
          const tipCurl = shaped ? 0.16 * Math.sin(1.8 * k + 0.4) * t ** 2.4 : 0
          const p = mantle(span, t, reach, hand * (0.12 * (1 - t) + wave) + tipCurl)
          if (alias === 'marshal') {
            // Sweep the ends back toward the low tie, clear of the collar.
            p[1] += reach * t ** 3 * (0.37 + 0.055 * Math.cos(k * 2))
            p[2] -= (0.078 + 0.042 * Math.cos(span * tau)) * t ** 3
          }
          if (alias === 'glasswing' || alias === 'goldveil' || alias === 'runekeeper') {
            // Ease from the nape into loose S-shaped waves behind the
            // shoulders. Both the long lock and its edge retain the normal
            // tress swing and trail, including the contact over the train.
            const back = Math.sin(Math.PI * span) * Math.sin(Math.PI * span)
            p[0] += back * t * .084 * Math.sin(5.6*t + 1.35*k)
            p[2] -= back * .05 * Math.sin(Math.PI*t)
          }
          if (layered) {
            const fall = t * t
            // Tip lengths and small lateral sweeps keep the ends in
            // families instead of laying a level fringe across the back.
            p[1] -= mass * fall * (0.12 * Math.sin(2.7 * k + 0.8))
            p[0] += 0.047 * Math.sin(1.83 * k + t * 3.2) * fall
            p[2] -= (alias === 'augur' ? 0.16 : 0.034) * fall
          }
          // One broad wave stays over the middle of the docked train.
          if (alias === 'runekeeper' && k === 4) {
            const curl = Math.sin(Math.PI * T.MathUtils.smoothstep(t, 0.18, 1))
            p[0] -= curl * (0.08 + (u - 0.5) * 0.063)
          }
          const ridge = Math.sin(Math.PI * u) * Math.sin(Math.PI * t) * 0.019
          const angle = 1.09 + span * (tau - 2.18)
          p[0] += ridge * Math.sin(angle)
          p[2] += ridge * Math.cos(angle) - (long ? 0.085 * t * t : 0)
          return p
        },
        1,
        0.95,
        (trailing ? fallBands.lock : shaped ? 380 : 52) + k,
      )
    }
  }
  if (trailing) combNape(grid, head, loose, alias, hand)
  // Face-framing sections start underneath the finished crown. The part
  // determines which cheek stays open and which receives the long taper.
  for (const side of [-1, 1]) {
    const s = side,
      dominant = s === hand
    for (let i = 0; i < (smith ? 0 : 2); i++) {
      const f = i,
        a = s * (1.1 + 0.27 * f)
      const end =
        scout && dominant ? 0.13 - 0.035 * f :
        alias === 'runekeeper'
          ? 1.22 - 0.27 * f
          : alias === 'glasswing'
            ? 0.64 - 0.23 * f
            : alias === 'goldveil'
              ? 0.55 - 0.16 * f
              : short
                ? 0.088 + 0.045 * f
                : 0.21 - 0.04 * f
      const curled = alias === 'thorn' || alias === 'oathkeeper'
      if (alias === 'astrolabe') {
        const path = orbitCurl(surface(uFor(a), 0.63), side, i)
        ribbon(loose, path, i ? 0.026 : 0.041, 1 - 0.055 * i,
          (t) => (0.34 + end * 0.57) * t ** (1.25 + 0.25 * i))
        continue
      }
      const forward = long ? 0.273 : short ? 0.081 : 0.137
      const framing = [
        surface(uFor(a), 0.63),
        [s * (0.173 + 0.019 * f), 0.185, 0.096 - 0.049 * f],
        [s * (0.195 + 0.014 * f), 0.081, 0.12 - 0.034 * f],
        [s * (0.215 + 0.031 * f), -0.016, 0.118 - 0.053 * f],
        [s * (0.235 + 0.04 * f), -end * 0.42, forward],
        [s * (lead ? 0.221 + 0.030 * f : 0.18 + 0.115 * f), -end * 0.72, forward + 0.024 * f],
        [s * (0.233 + 0.047 * f), -end * (dominant ? 1 : 0.78), forward + 0.03],
      ]
      // These two chin-length cuts turn in beside the jaw. Projecting
      // the ends as far as a chest-length braid hides the nose in profile.
      if (curled) {
        const thorn = alias === 'thorn'
        framing[3] = [s * (0.203 + 0.028 * f), -0.003, 0.124 - 0.042 * f]
        framing[4] = [s * (0.194 + 0.029 * f), -0.061, 0.147 - 0.051 * f]
        framing[5] = [s * (0.218 + 0.006 * f), -0.128 + 0.013 * f, 0.134 - 0.048 * f]
        framing[6] = [
          s * (thorn ? 0.194 + 0.05 * f : 0.177 + 0.036 * f),
          -0.234 + 0.07 * f + (dominant ? 0 : 0.035),
          thorn ? 0.116 - 0.038 * f : 0.168 - 0.053 * f,
        ]
      }
      // Goldveil's lengths fall beside the jaw first. Turn over the
      // shoulder below the chin, with a tighter return on the fine lock.
      if (gold) {
        framing.splice(
          2,
          5,
          [s * (0.193 + 0.016 * f), 0.085, 0.093 - 0.035 * f],
          [s * (0.201 + 0.024 * f), 0.015, 0.078 - 0.038 * f],
          [s * (0.195 + 0.029 * f), -0.074, 0.072 - 0.049 * f],
          [s * (0.201 + 0.038 * f), -0.141, 0.101 - 0.05 * f],
          [s * (0.229 + 0.044 * f), -0.195, 0.169 - 0.043 * f],
          [s * (0.236 + 0.046 * f), -0.253, 0.237 - 0.048 * f],
          [s * (0.211 + 0.088 * f), -0.327 + 0.024 * f, 0.265 - 0.019 * f],
          [s * (0.181 + 0.1 * f), -end * (dominant ? 1 : 0.91), 0.256],
        )
      } else if (shaped && alias !== 'runekeeper') {
        // Thin the inner jaw-line strand and curl the outer strand back
        // towards the ear. Keep the moving tips below the lower eyelid.
        if (scout && i) continue
        framing[3][2] += 0.015
        framing[4][0] += s * (i ? 0.018 : 0.004)
        framing[5][2] -= 0.02
        framing[6][0] -= s * 0.025
        framing[6][2] -= 0.047
        if (scout) {
          // Keep one falling line behind the temple curl instead of two
          // crossing ribbons which enclose a sharp hole at jaw height.
          for (let j = 2; j < framing.length; j++) {
            const t = (j - 1) / 5
            framing[j][2] -= 0.045 * t
            framing[j][0] = s * (0.204 + 0.024 * Math.sin(Math.PI * t) - 0.008 * t)
          }
        }
      }
      ribbon(
        loose,
        alias === 'runekeeper' ? overCollar(framing) : framing,
        curled ? 0.037 - 0.019 * f :
        shaped && alias !== 'runekeeper' ? 0.029 - 0.011 * f : (scout || alias === 'marshal' ? 0.042 : 0.052) - 0.029 * f,
        1 - 0.055 * i,
        // The shorter under-lock settles closer to the cheek. Both roots
        // stay attached above the ear while the longer sweep follows a turn.
        (t) => Math.min(1, 0.34 + end * 0.57) * t ** (1.25 + 0.25 * i),
        alias === 'runekeeper' ? 0.10 : undefined,
      )
    }
  }
  // Tufts turn off the surface late. Their roots follow the same crown
  // parametrization, avoiding the previous crisscross of unrelated sheets.
  const sprays =
    lead ? [] : short ? [-2.32, -1.55, -1.2, 1.49, 1.91, 2.38] : [-1.71, 1.58]
  sprays.forEach((a, i) => {
    const sign = Math.sign(a),
      kick = (short ? 0.054 : 0.07) * (1 + 0.22 * Math.sin(i * 2))
    if (alias === 'astrolabe' && sign > 0) {
      ribbon(head, [
        [0.118, 0.269, 0.081],
        [0.155, 0.224, 0.091],
        [0.177, 0.182, 0.11],
        [0.196, 0.149, 0.119],
        [0.219, 0.124, 0.123],
        [0.251, 0.109, 0.125],
        [0.281, 0.091, 0.12],
        [0.301, 0.066, 0.114],
        [0.305, 0.03, 0.107],
      ], 0.026, 1.04)
      return
    }
    const path = []
    for (let j = 0; j <= 5; j++) {
      const t = j / 5,
        pt = surface(uFor(a - 0.27 * hand * (1 - t)), 0.3 + 0.63 * t)
      const peel = t ** 1.85
      pt[0] += sign * kick * peel
      pt[1] += 0.016 + 0.033 * peel
      pt[2] += 0.006 * Math.cos(a)
      path.push(pt)
    }
    const tip = path.at(-1)
    path.push([
      tip[0] + sign * kick * 0.85,
      tip[1] - 0.064 + 0.022 * Math.sin(i * 1.83),
      tip[2] - 0.038,
    ])
    ribbon(head, path, short ? 0.03 : 0.038, 0.96)
  })
  if (smith) {
    // Rolled forelock over a close-cut temple. The off-centre crest curls
    // backwards, leaving a single falling lock to cut across the brow.
    ribbon(head, [
      [0.119, 0.293, 0.069], [0.078, 0.36, 0.10], [0.017, 0.393, 0.135],
      [-0.061, 0.357, 0.158], [-0.111, 0.271, 0.186], [-0.142, 0.193, 0.177],
      [-0.141, 0.121, 0.164],
    ], 0.031, 1.08)
    ribbon(head, [
      [0.069, 0.319, 0.095], [0.034, 0.353, 0.133], [-0.045, 0.323, 0.179],
      [-0.102, 0.247, 0.193], [-0.16, 0.173, 0.167], [-0.176, 0.121, 0.137],
    ], 0.016, 1.1)
  }
  if (alias === 'watchtower' || alias === 'herald' || alias === 'aegis' || alias === 'astrolabe') {
    const sweep = alias === 'watchtower' ? -1 : hand
    for (let i = 0; i < 4; i++) {
      const f = i / 3
      ribbon(
        head,
        [
          [sweep * (0.05 + 0.016 * f), 0.317, -0.041],
          [sweep * (0.104 + 0.026 * f), 0.33 - 0.031 * f, 0.055 - 0.063 * f],
          [sweep * (0.157 + 0.028 * f), 0.285 - 0.034 * f, 0.096 - 0.074 * f],
          [sweep * (0.197 + 0.033 * f), 0.215 + 0.017 * f, 0.068 - 0.084 * f],
          [sweep * (0.245 + 0.016 * f), 0.194 + 0.054 * f, 0.039 - 0.076 * f],
        ],
        0.033 - f * 0.01,
        1.02,
      )
    }
  }
  if (alias === 'goldveil' || alias === 'oathkeeper') {
    for (const s of alias === 'goldveil' ? [1] : [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const path = []
        for (let i = 0; i <= 27; i++) {
          const t = i / 27,
            a = t * 18 + (j * tau) / 3
          path.push([
            s * (0.167 + 0.047 * Math.sin(Math.PI * t) + 0.02 * Math.cos(a) +
              (gold ? 0.018 * (1 - T.MathUtils.smoothstep(t, 0.08, 0.28)) : 0)),
            0.11 - t * (alias === 'goldveil' ? 0.65 : 0.48),
            0.092 + 0.122 * t + 0.02 * Math.sin(a) -
              (gold ? 0.052 * Math.sin(Math.PI * t) ** 2 : 0),
          ])
        }
        ribbon(loose, path, 0.021, 0.77 + 0.17 * j)
      }
    }
  }
  // Smaller under-fringe strokes follow the skull until they clear the
  // edge of the primary sections. Their endpoints break up the brow line.
  const faceZ = (x, y) =>
    0.207 * Math.sqrt(Math.max(0.04, 1 - (x / 0.216) ** 2 - ((y - 0.108) / 0.262) ** 2)) - 0.008
  // Leave the middle of Goldveil's brow to the lifted curls.
  let offsets = [-0.127, -0.064, 0.005, 0.091]
  if (browLocks(brush, head, alias)) offsets = []
  else if (alias === 'goldveil') offsets = [-0.127, 0.091]
  else if (scout) offsets = [-0.11, -0.038]
  else if (lead) offsets = []
  offsets.forEach((tip, i) => {
    const x = tip * hand,
      rootX = x + hand * (0.048 + 0.017 * Math.sin(i)),
      endY = (short ? 0.081 : alias === 'runekeeper' ? 0.083 : 0.103) + 0.012 * Math.sin(1.82 * i)
    function at(x, y, lift) {
      return [x, y, faceZ(x, y) + lift]
    }
    ribbon(
      head,
      [
        at(rootX, 0.237, -0.006),
        at(mix(rootX, x, 0.19), 0.211, -0.002),
        at(x + hand * 0.025, 0.174, 0.008),
        at(x + hand * 0.008, 0.123, 0.011),
        at(x - hand * 0.021, endY, 0.008),
      ],
      0.019 + 0.006 * Math.cos(i * 1.8),
      1.015,
    )
  })
  // Feathered sections sweep down the rear quarter of the skull. Each
  // approaches the nape on a different tangent and separates below the ear.
  if (!lead) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const azimuth = side * (1.22 + 0.53 * i)
        const path = []
        for (let j = 0; j <= 6; j++) {
          const t = j / 6
          const p = surface(uFor(azimuth - hand * (1 - t) * 0.46), 0.27 + t * 0.61)
          p[0] *= 1.025
          p[2] *= 1.025
          path.push(p)
        }
        const [x, y, z] = path.at(-1)
        // Astrolabe has a high collar under the rear quarter.
        const drop = alias === 'astrolabe' ? 0.117 : short ? 0.09 : alias === 'marshal' ? 0.23 : 0.17
        const fall = drop + 0.032 * Math.sin(i * 3)
        path.push([x + side * 0.026, y - fall * 0.43, z - 0.024],
          [x + side * (0.02 + 0.018 * i), y - fall, z - 0.057])
        ribbon(loose, path, 0.037 - 0.005 * i, 0.93 + 0.045 * i)
      }
    }
  }
  for (const s of smith || alias === 'watchtower' ? [] : [-1, 1]) {
    ribbon(
      loose,
      [
        surface(uFor(s * 1.32), 0.76),
        [s * 0.204, 0.132, 0.098],
        [s * 0.214, 0.037, 0.115],
        [s * 0.201, -0.046, gold ? 0.078 : 0.131],
        // Sweep the scout's temple curl forward of the rising storm flap.
        scout ? [s * 0.228, -0.113, 0.157] : [s * 0.228, -0.139, gold ? 0.066 : 0.139],
      ],
      0.005,
      1.04,
    )
  }
  if (scout) {
    scoutTail(brush, loose)
  } else if (alias === 'augur' || alias === 'thorn') {
    const bun = alias === 'augur'
    const knots = bun
      ? [[-0.137, 0.246, -0.112], [-0.184, 0.278, -0.155], [-0.227, 0.245, -0.179]]
      : [[0.04, 0.17, -0.15], [0.134, 0.144, -0.174], [0.201, 0.044, -0.187],
         [0.239, -0.164, -0.125], [0.202, -0.369, -0.031], [0.275, -0.511, 0.081]]
    pony(brush, bun ? head : loose, knots, bun ? 0.117 : 0.077, bun)
  }
  if (alias === 'astrolabe') {
    for (let j = 0; j < 3; j++) {
      const path = []
      for (let i = 0; i <= 24; i++) {
        const t = i / 24,
          a = (j * tau) / 3 + t * 14
        path.push([
          -0.178 - 0.086 * Math.sin(Math.PI * t) + 0.018 * Math.cos(a),
          0.08 - 0.59 * t,
          0.04 + 0.16 * t + 0.018 * Math.sin(a),
        ])
      }
      ribbon(loose, path, 0.02, 0.86 + 0.1 * j)
    }
    // Seat the hair at the temple behind the moving lock on the flower side.
    ribbon(head, [
      [-0.157, 0.239, 0.023],
      [-0.205, 0.16, 0.075],
      [-0.225, 0.092, 0.084],
      [-0.224, 0.04, 0.068],
      [-0.212, -0.005, 0.027],
    ], 0.035, 0.91)
  }
  if (['goldveil', 'oathkeeper', 'runekeeper', 'pathfinder'].includes(alias)) {
    // Coiled gold thread follows one temple, aligned to the scalp sweep.
    for (let j = 0; j < 3; j++) {
      const path = []
      for (let i = 0; i <= 21; i++) {
        const t = i / 21,
          phase = t * 18 + (j * tau) / 3
        const p = surface(uFor(hand * (0.52 + 0.86 * t) + 0.026 * Math.sin(phase)), 0.54 + 0.33 * t)
        p[0] += hand * (0.006 + 0.004 * Math.cos(phase))
        p[2] += 0.009 + 0.005 * Math.cos(phase)
        path.push(p)
      }
      ribbon(head, path, 0.009, j === 0 ? 0.73 : 1.12)
    }
  }
}

function pony(brush, joint, knots, width, bun) {
  const curve = new T.CatmullRomCurve3(knots.map((p) => new T.Vector3(...p)))
  const rows = bun ? 17 : 34
  const frames = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows,
      tangent = curve.getTangent(t)
    const side = tangent
      .clone()
      .cross(new T.Vector3(0, 0, 1))
      .normalize()
    return { p: curve.getPoint(t), side, normal: side.clone().cross(tangent).normalize() }
  })
  brush.grid(
    joint,
    32,
    rows,
    (u, t) => {
      const { p, side, normal } = frames[Math.round(t * rows)]
      const a = tau * u + (bun ? 4.6 : 1.78) * t
      const r =
        width *
        Math.sin(Math.PI * t ** (bun ? 0.92 : 0.72)) ** (bun ? 0.63 : 0.59) *
        (1 + 0.037 * Math.sin(3 * u * tau))
      return p
        .clone()
        .addScaledVector(side, r * Math.cos(a))
        .addScaledVector(normal, r * (bun ? 0.9 : 0.64) * Math.sin(a))
        .toArray()
    },
    bun ? 5 : 3,
    1.05,
    82,
    // Thorn wears this tail over the shoulder, clear of the rising collar.
    bun ? undefined : (t) => 0.64 * t,
    0.022,
  )
}
