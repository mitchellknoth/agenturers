// Named pilots share the articulated leg and planted shoe last. Their cuts
// are fitted in the thigh and shin frames so a boot never bridges the knee.
import { Color, MathUtils } from 'three'
import { surface, weave } from './cloth.mjs'

const tau = Math.PI * 2
const { lerp, smoothstep } = MathUtils
// Hip fabric, fabric below the hem, boot leather, cuff facing, narrow trim,
// hem down the thigh, boot top below the knee, fullness at the lower thigh.
const cuts = [
  ['riding', 0x7d706a, 0xb9aa97, 0x51333a, 0x824e50, 0xbd9c78, 0.4, 0.034, 0.012], // Marshal
  ['work', 0x4c505c, 0x454855, 0x302f38, 0x756958, 0xb39a7f, 0.442, 0.236, 0.019], // Ironwright
  ['field', 0x465247, 0xb3b49a, 0x4a443b, 0x797e52, 0xc7b57a, 0.29, 0.203, 0.011], // Pathfinder
  ['petal', 0x39283e, 0x775d78, 0x43344f, 0x9d839d, 0xc8bedd, 0.18, 0.115, -0.002], // Runekeeper
  ['wing', 0x394d58, 0xc3ced0, 0x536573, 0xa2c9c4, 0xd9decf, 0.215, 0.204, 0.002], // Glasswing
  ['work', 0x354456, 0x434c59, 0x353b48, 0x54667a, 0x9fa9b2, 0.39, 0.151, 0.012], // Watchtower
  ['riding', 0x343e44, 0x53645f, 0x324447, 0x647e77, 0xbfbe9e, 0.28, 0.059, 0.005], // Aegis
  ['field', 0x453343, 0x8b7278, 0x44303d, 0x84535b, 0xc7a4a0, 0.225, 0.12, 0.001], // Thorn
  ['petal', 0x35364f, 0x66728e, 0x38415c, 0x667da1, 0xb2bfd0, 0.27, 0.181, 0.006], // Astrolabe
  ['riding', 0x4c4345, 0xc1b5a8, 0x41383b, 0x877e73, 0xd2c4a4, 0.21, 0.092, 0.004], // Oathkeeper
  ['spat', 0x4d493d, 0x74634c, 0x3f3934, 0xc4af84, 0xbf9960, 0.236, 0.117, 0.004], // Goldveil
  ['petal', 0x463547, 0x826d76, 0x503943, 0x936772, 0xc9b6a1, 0.23, 0.22, 0.003], // Augur
  ['field', 0x50444a, 0x776760, 0x483937, 0x8e6051, 0xc3a58c, 0.35, 0.177, 0.014], // Herald
]

function radiusAt(y, stations) {
  for (let i = 1; i < stations.length; i++) {
    if (y >= stations[i][0]) {
      const [a, ra] = stations[i - 1],
        [b, rb] = stations[i]
      return lerp(ra, rb, MathUtils.clamp((a - y) / (a - b), 0, 1))
    }
  }
  return stations.at(-1)[1]
}
const thighs = [
  [0.066, 0.068],
  [-0.014, 0.094],
  [-0.1, 0.091],
  [-0.23, 0.078],
  [-0.33, 0.063],
  [-0.407, 0.055],
  [-0.442, 0.053],
  [-0.459, 0.049],
  [-0.479, 0.035],
  [-0.49, 0.013],
  [-0.493, 0],
]
const calves = [
  [0.049, 0.029],
  [0.018, 0.048],
  [-0.022, 0.055],
  [-0.105, 0.064],
  [-0.17, 0.062],
  [-0.27, 0.049],
  [-0.35, 0.042],
  [-0.41, 0.039],
  [-0.446, 0.037],
]

export function pilotLegwear(w, hip, knee, side, { order, slim }) {
  const [cut, cloth, hose, leather, facing, trim, hem, boot, fullness] = cuts[order]
  const work = cut === 'work',
    riding = cut === 'riding',
    field = cut === 'field',
    petal = cut === 'petal',
    wing = cut === 'wing',
    spat = cut === 'spat'
  const bindingDye = new Color(facing),
    shade = new Color(),
    seatDye = new Color(0x332e38)
  function thigh(u, y, extra = 0) {
    const a = tau * u,
      x = Math.sin(a),
      z = Math.cos(a)
    const seat = slim ? 0 : 1 - smoothstep(-y, -0.015, 0.14)
    const bulge = Math.exp(-((y + 0.29) ** 2) / 0.012)
    // Put a breech or mechanic’s gusset on the outside of the leg,
    // leaving the inseam and the hand path narrow through the stride.
    const outer = Math.max(0, x * side)
    const volume = work ? 0.012 : riding ? 0.01 : field ? 0.004 : 0
    const ease = smoothstep(-y, 0.09, 0.21)
    const fit = slim ? 0.94 - 0.12 * ease : work ? 1 - 0.13 * ease : 1
    const r = fit * (radiusAt(y, thighs) + (fullness + volume * outer) * bulge) + extra
    const quad = Math.exp(-((y + 0.19) ** 2) / 0.012)
    const innerKnee = Math.exp(-((y + 0.36) ** 2) / 0.0035)
    return [
      x * (r + 0.009 * seat + 0.007 * quad * outer + 0.006 * innerKnee * (1 - outer)) - side * 0.016 * seat,
      y,
      z * (r + (slim ? 0.002 : 0.007) + 0.015 * seat + 0.007 * quad) - y * 0.025,
    ]
  }
  // Shadowed seat belongs to the tunic. Below it, the six lead patterns
  // open into cavalry twill, mechanic's canvas, trail hose or silk stockings.
  // Paint the cloth along the leg rather than restarting a gradient at
  // the hinge. Both pieces have the same dye under the flexed knee.
  function stockingDye(u, height) {
    const a = tau * u
    const lit = 0.5 + 0.5 * Math.cos(a - side * 0.85)
    const crease = Math.exp(-((height + 0.445) ** 2) / 0.0018)
    const wash = 0.74 + 0.24 * lit - 0.09 * crease * (1 - lit)
    const ankleFade = smoothstep(-height, 0.27, 0.64)
    const kneecap = Math.exp(-((height + 0.42) ** 2) / 0.0045)
    const highlight = kneecap * Math.max(0, Math.cos(a)) * 0.09
    const tailored = field || spat || wing || petal
    const dyeDepth = tailored ? (side < 0 ? 0.27 : 0.055) + 0.12 * ankleFade : 0.06
    return shade.setHex(hose).lerp(bindingDye, dyeDepth).multiplyScalar(wash + highlight).getHex()
  }
  // Reserve the last four rings for the patella. The rounded return
  // remains inside the shin in extension and closes the joint in flexion.
  const hipDepth = v => v < 0.75
    ? lerp(0.055, -0.411, v / 0.75)
    : lerp(-0.411, -0.493, (v - 0.75) * 4)
  w.shell(hip, (u, v) => stockingDye(u, hipDepth(v)), 16, 16,
    (u, v) => {
      const y = hipDepth(v)
      // The inner hose samples the roundest part of the seat between two
      // trouser rings. Take in the hidden fabric above the first thigh fold.
      const inset = slim ? 0 : 0.005 * (1 - smoothstep(-y, 0.04, 0.13))
      return thigh(u, y, -inset)
    }, true)
  function hemAt(u) {
    const a = tau * u
    if (work) return -hem + 0.025 * Math.cos(a - 0.6 * side)
    if (wing) return -hem + side * 0.041 + 0.043 * Math.sin(a) * side
    if (field || spat) return -hem + 0.038 * side + 0.026 * Math.sin(a) * side
    return -hem + 0.019 * Math.cos(a - 0.62 * side)
  }
  function upper(u, v, offset = 0) {
    const y = lerp(0.063, hemAt(u), v),
      a = tau * u
    const pleat = work ? 0.005 * Math.cos(5 * a + v) : 0.002 * Math.cos(3 * a + 2 * v)
    return thigh(u, y, 0.003 + (0.002 + pleat) * Math.sin(Math.PI * v) + offset)
  }
  const upperDye = (u, v) => {
    const valley = Math.cos(6 * tau * u + 1.5 * v)
    const darken = 1 - 0.32 * (1 - smoothstep(v, 0.08, 0.47)) - 0.09 * valley ** 2
    shade.setHex(cloth)
    if (order === 0) shade.lerp(seatDye, 1 - smoothstep(v, 0.08, 0.33))
    return shade.multiplyScalar(darken).getHex()
  }
  w.shell(hip, upperDye, 16, 8, upper, true)
  // Cut the hem back to the underlayer. Finish the outside seam in its facing.
  w.shell(hip, cloth, 20, 1, (u, v) => upper(u, 1, -v * 0.005), true)
  w.shell(
    hip,
    work ? facing : trim,
    3,
    9,
    (u, v) => upper(0.5 + side * (0.237 + 0.012 * u), 0.13 + 0.85 * v, 0.0014),
    true,
  )
  if (order === 0 && side === -1) {
    // A riding reinforcement follows the outer thigh, with the bias seam
    // sweeping forward toward the knee. Its bound edge shares the same cut.
    const facingPoint = (u, t, extra = 0) => upper(
      side * (-0.055 + 0.31 * u + 0.085 * t),
      0.40 + t * (0.34 + 0.11 * u),
      0.0045 + extra,
    )
    w.shell(hip, (u, t) => shade.setHex(0x502733).lerp(bindingDye,
      0.17 + 0.29 * u + 0.12 * Math.sin(Math.PI * t)).getHex(), 12, 8, facingPoint, true)
    w.shell(hip, 0x683a43, 12, 1, (u, t) => facingPoint(u, 0.96 + 0.04 * t, 0.0015), true)
    w.shell(hip, 0xc5a780, 2, 8, (u, t) => facingPoint(0.27 + 0.035 * u, t, 0.0016), true)
  }
  if (work) {
    // The folded pocket is sewn flat against the outer leg above the knee.
    const fieldPocket = order === 1 && side === 1
    // The smith's work pocket is sewn to the trousers below the hip crease.
    const pocket = (u, t, offset) => upper(
      -0.085 + 0.30 * u,
      0.28 + 0.038 * u + (0.41 - 0.065 * Math.abs(2 * u - 1)) * t,
      offset,
    )
    if (fieldPocket) {
      const face = (u, t, lift = 0) => pocket(u, t, 0.004 + 0.004 * Math.sin(Math.PI * u) + lift)
      w.shell(hip, 0x373842, 12, 8, face, true)
      w.shell(hip, 0x58535a, 12, 1, (u, t) => face(u, 0.94 + 0.03 * t, 0.0016), true)
    }
    const flap = (u, v, offset) => fieldPocket
      ? pocket(u, 0.04 + 0.28 * v + 0.065 * Math.sin(Math.PI * u) * v, 0.008 + offset)
      : upper(
        side * (0.085 + 0.19 * u),
        0.49 + 0.028 * u + 0.16 * v - 0.055 * v * Math.abs(2 * u - 1),
        offset,
      )
    w.shell(hip, 0x42454c, 8, 4, (u, v) => flap(u, v, 0.004 + 0.003 * Math.sin(Math.PI * u)), true)
    w.shell(hip, fieldPocket ? 0x807562 : facing, 8, 1, (u, v) => flap(u, 0.87 + 0.13 * v, 0.008), true)
    w.shell(hip, trim, 2, 2, (u, v) => flap(0.63 + 0.07 * u, 0.65 + 0.18 * v, 0.01), true)
  }
  function shin(u, y, extra = 0) {
    const a = tau * u
    const r = radiusAt(y, calves) + extra
    // The inner calf peaks lower than the outer head. A shallow groove
    // at the Achilles separates the two descending leather quarters.
    const lateral = side * Math.sin(a)
    const belly = Math.exp(-((y + 0.139 - 0.034 * lateral) ** 2) / 0.0046)
    const rear = Math.max(0, -Math.cos(a))
    const tendon = Math.exp(-((y + 0.31) ** 2) / 0.006)
    return [
      Math.sin(a) * (r + 0.008 * belly) - side * 0.003 * belly,
      y,
      Math.cos(a) * (r + 0.003 + 0.012 * belly * rear - 0.004 * tendon) - 0.009 * belly,
    ]
  }
  w.shell(knee, (u, v) => stockingDye(u, -0.45 + lerp(0.049, -0.435, v)), 16, 10, (u, v) => shin(u, lerp(0.049, -0.435, v)), true)
  function collar(u) {
    const a = tau * u,
      front = Math.cos(a),
      outer = side * Math.sin(a)
    if (petal) return -boot + 0.052 * front + 0.031 * outer + side * 0.021
    if (wing) return -boot + 0.061 * side + 0.062 * outer
    if (spat) return -boot + 0.048 * front + 0.024 * outer
    if (riding) return -boot + 0.019 * front + 0.035 * outer
    return -boot + 0.017 * outer + (field ? 0.024 * side : 0)
  }
  function shaft(u, v, lift = 0) {
    const y = lerp(collar(u), -0.421, v),
      a = tau * u
    const cuff =
      (work ? 0.017 : field ? 0.013 : wing ? 0.008 : 0.006) * Math.exp(-((v - 0.095) ** 2) / 0.015)
    const fold =
      work || field ? 0.0032 * Math.cos(23 * v + 2 * Math.sin(a)) * Math.sin(Math.PI * v) : 0
    return shin(u, y, 0.004 + cuff + fold + lift)
  }
  surface(knee, 'greave', weave('arms', order, leather), 16, 11, (u, v) => [
    ...shaft(u, v),
    0.5 + 0.15 * Math.sin(tau * u),
    0.69 + 0.29 * v,
    0.08 + 0.12 * smoothstep(v, 0.6, 0.98),
  ])
  // A returning rim joins the stocking without exposing an open cylinder.
  w.shell(knee, facing, 20, 1, (u, v) => shaft(u, 0, -v * 0.006), true)
  const depth = work ? 0.18 : field ? 0.12 : 0.08
  w.shell(knee, facing, 16, 2, (u, v) => shaft(u, 0.008 + depth * v * (0.62 + 0.37 * Math.cos(tau * u - side * 1.7)), 0.0017), true)
  if (wing || petal || spat || riding) {
    // A shaped front panel. Glasswing's feather folds to the outside;
    // Goldveil's broad cream spat ends in a point above the vamp.
    const width = spat ? 0.17 : wing ? 0.135 : riding ? 0.08 : 0.135
    w.shell(
      knee,
      spat ? facing : wing ? 0x89acae : facing,
      8,
      10,
      (u, v) => {
        const center = wing
          ? side * (0.085 + 0.12 * v)
          : spat
            ? side * (0.08 - 0.12 * v)
            : side * 0.035
        const fluted = (wing || petal) ? 0.75 + 0.25 * Math.sin(2 * Math.PI * v) : 1
        const edge = width * fluted * (1 - 0.75 * v) * (u * 2 - 1)
        return shaft(
          center + edge,
          (spat ? 0.008 : 0.07) + 0.76 * v - 0.09 * (1 - Math.abs(2 * u - 1)) * Math.sin(Math.PI * v),
          0.0026,
        )
      },
      true,
    )
  } else {
    // One slanted retaining belt fastens at the outside of a field gaiter.
    w.shell(
      knee,
      work ? 0x51484a : leather,
      20,
      2,
      (u, v) => shaft(u, 0.31 + 0.075 * side * Math.sin(tau * u) + 0.064 * v, 0.0025),
      true,
    )
  }
  if (field) {
    // The overlapping canvas gaiter closes diagonally at the outer ankle.
    // Its pointed back replaces the two horizontal wraps on the stocking.
    w.shell(knee, facing, 8, 9, (u, v) => {
      const edge = (2 * u - 1) * (0.22 - 0.17 * v)
      return shaft(side * (0.44 - 0.22 * v) + edge, 0.02 + 0.79 * v, 0.0035)
    }, true)
  } else if (wing && side === 1) {
    // Half a translucent-looking overspat folded into two unequal lobes.
    // The rising crest is sewn to the outer calf, clear of the other boot.
    w.shell(
      knee,
      0xbad8d4,
      9,
      7,
      (u, v) => {
        const a = side * (0.045 + 0.34 * u)
        const crest = 0.088 * Math.sin(Math.PI * u) ** 0.78
        const y = collar(a) + crest * (1 - v) - 0.12 * v
        return shin(a, y, 0.006 + ((0.013 * crest) / 0.088) * (1 - v))
      },
      true,
    )
  } else if (petal) {
    // Narrow inset in the iris boot, cradling one lozenge below the knee.
    const motif = (u, t) =>
      shaft(side * 0.065 + 0.055 * (2 * u - 1) * Math.sin(Math.PI * t), 0.21 + 0.265 * t, 0.0044)
    w.shell(knee, leather, 4, 6, motif, true)
    w.shell(knee, trim, 2, 4, (u, v) => motif(0.45 + 0.1 * u, 0.25 + 0.2 * v), true)
  }
  // Outside-facing embroidered panels are sewn into a single leg segment.
  // Each cut has its own centerline and breadth: fern, split feather,
  // iris, gilt chevron, cavalry piping or a workwear reinforcement.
  const design = wing ? [0.12, 0.13, -0.10] : petal ? [0.18, 0.12, -0.12]
    : field ? [0.22, 0.13, -0.17] : spat ? [0.08, 0.13, 0.12]
      : work ? [0.34, 0.10, -0.04] : [0.29, 0.07, 0.08]
  const [start, breadth, sweep] = design
  const center = t => start + sweep * Math.sin(Math.PI * t) + 0.06 * t
  function stockingPanel(u, t, lift) {
    const fan = Math.sin(Math.PI * t) ** (wing || spat ? 0.78 : 1.15)
    const a = side * center(t) + breadth * (2 * u - 1) * fan
    const y = lerp(Math.max(-0.32, hemAt(a) + 0.018), -0.422, t)
    return thigh(a, y, lift)
  }
  if (!work && hem < 0.38) {
    w.shell(hip, (u, t) => shade.setHex(facing).lerp(seatDye, 0.22 + 0.32 * u).getHex(),
      5, 8, (u, t) => stockingPanel(u, t, 0.0028), true)
    w.shell(hip, trim, 2, 9, (u, t) =>
      stockingPanel(0.35 + 0.11 * u + 0.23 * t, 0.12 + 0.76 * t, 0.0041), true)
  }
  if (field || spat || wing || petal) {
    // Long fitted heel gore, visible from the travel camera. The tip rises
    // out of the back of the gaiter, leaving the hollow of the knee free.
    const toe = side * (field ? 0.46 : wing ? 0.39 : 0.43)
    const length = field ? 0.115 : wing ? 0.095 : 0.068
    const gore = (u, t, lift) => {
      const width = (field ? 0.13 : 0.095) * Math.sin(Math.PI * (0.32 + 0.68 * t))
      const a = toe + side * 0.035 * t - width * (u * 2 - 1)
      const y = lerp(collar(a) - 0.027, Math.min(-0.035, collar(toe) + length), t)
      return shin(a, y, 0.0048 + lift)
    }
    w.shell(knee, facing, 6, 8, (u, t) => gore(u, t, 0), true)
    w.shell(knee, trim, 2, 6, (u, t) => gore(0.5 + (u - 0.5) * 0.11, 0.25 + 0.65 * t, 0.0013), true)
  }
  // The counter's sweeping back seam guides the eye down to the heel.
  // A fork above the ankle gives the field leaf and seer plume their tips.
  function backSeam(u, t, branch) {
    const curve = side * (0.47 - 0.14 * t + sweep * Math.sin(Math.PI * t)
      + branch * 0.078 * (1 - t) ** 2)
    const width = (branch ? 0.016 : 0.028) * (0.12 + Math.sin(Math.PI * t))
    return shaft(curve + width * (2 * u - 1), 0.10 + 0.81 * t, 0.005)
  }
  w.shell(knee, trim, 2, 9, (u, t) => backSeam(u, t, 0), true)
  if (field || wing || petal) {
    w.shell(knee, facing, 2, 9, (u, t) => backSeam(u, t, 1), true)
  }
  if (spat) {
    // An inset fan follows the front of Goldveil’s cream spat. Its twin
    // leaves meet on the instep and taper independently near the collar.
    for (const edge of [-1, 1]) {
      w.shell(knee, trim, 3, 9, (u, t) => {
        const middle = side * (0.08 - 0.095 * t)
        const leaf = Math.sin(Math.PI * t)
        return shaft(middle + edge * 0.088 * leaf + (u - 0.5) * 0.034 * leaf,
          0.12 + 0.51 * t, 0.0045)
      }, true)
    }
  }
  const latch = side * 0.175
  w.shell(
    knee,
    trim,
    4,
    2,
    (u, v) => shaft(latch + 0.056 * u, 0.13 + 0.036 * v + 0.021 * u, 0.004),
    true,
  )
  return leather
}

// Keep heel, ball and arch stations fixed. Shape the upper and the toe
// beyond the tread, where a work last squares off or a dress toe tapers.
export function pilotShoe(order, point, toe, sole) {
  if (order < 0) return point
  const cut = cuts[order][0]
  const [x, y, z] = point
  const crown = Math.max(0, 1 - Math.abs(x) / 0.056)
  if (cut === 'work') {
    return [x * (1 + 0.24 * toe), y + (sole ? 0 : 0.014 * crown * toe), z - 0.025 * toe]
  }
  if (cut === 'petal' || cut === 'wing') {
    return [x * (1 - 0.15 * toe), y + (sole ? 0 : 0.003 * crown * toe), z + 0.011 * toe]
  }
  if (cut === 'spat') return [x * (1 - 0.09 * toe), y, z + 0.018 * toe]
  return point
}
