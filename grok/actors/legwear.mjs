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
  [-0.452, 0.053],
  [-0.482, 0.039],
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
  const shade = new Color(),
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
    return [
      x * (r + 0.009 * seat) - side * 0.016 * seat,
      y,
      z * (r + (slim ? 0.002 : 0.007) + 0.015 * seat) - y * 0.025,
    ]
  }
  // Shadowed seat belongs to the tunic. Below it, the six lead patterns
  // open into cavalry twill, mechanic's canvas, trail hose or silk stockings.
  w.shell(
    hip,
    (u, v) =>
      shade
        .setHex(hose)
        .multiplyScalar(0.78 + 0.22 * smoothstep(v, 0.18, 0.59))
        .getHex(),
    16,
    12,
    (u, v) => thigh(u, lerp(0.055, slim ? -0.45 : -0.482, v)),
    true,
  )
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
  w.shell(hip, upperDye, 16, 10, upper, true)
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
  if (work) {
    // The folded pocket is sewn flat against the outer leg above the knee.
    const flap = (u, v, offset) =>
      upper(
        side * (0.085 + 0.19 * u),
        0.49 + 0.028 * u + 0.16 * v - 0.055 * v * Math.abs(2 * u - 1),
        offset,
      )
    w.shell(hip, 0x42454c, 8, 4, (u, v) => flap(u, v, 0.004 + 0.003 * Math.sin(Math.PI * u)), true)
    w.shell(hip, facing, 8, 1, (u, v) => flap(u, 0.87 + 0.13 * v, 0.008), true)
    w.shell(hip, trim, 2, 2, (u, v) => flap(0.63 + 0.07 * u, 0.65 + 0.18 * v, 0.01), true)
  }
  function shin(u, y, extra = 0) {
    const a = tau * u
    const r = radiusAt(y, calves) + extra
    return [
      Math.sin(a) * r,
      y,
      Math.cos(a) * (r + 0.003) - 0.013 * Math.exp(-((y + 0.17) ** 2) / 0.014),
    ]
  }
  w.shell(knee, hose, 16, 10, (u, v) => shin(u, lerp(0.049, -0.435, v)), true)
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
  surface(knee, 'greave', weave('arms', order, leather), 20, 12, (u, v) => [
    ...shaft(u, v),
    0.5 + 0.15 * Math.sin(tau * u),
    0.69 + 0.29 * v,
    0.08 + 0.12 * smoothstep(v, 0.6, 0.98),
  ])
  // A returning rim joins the stocking without exposing an open cylinder.
  w.shell(knee, facing, 20, 1, (u, v) => shaft(u, 0, -v * 0.006), true)
  const depth = work ? 0.29 : field ? 0.24 : 0.105
  w.shell(knee, facing, 20, 3, (u, v) => shaft(u, 0.008 + depth * v, 0.0017), true)
  if (wing || petal || spat || riding) {
    // A shaped front panel. Glasswing's feather folds to the outside;
    // Goldveil's broad cream spat ends in a point above the vamp.
    const width = spat ? 0.21 : wing ? 0.155 : riding ? 0.065 : 0.1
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
        const edge = width * (1 - 0.75 * v) * (u * 2 - 1)
        return shaft(
          center + edge,
          0.07 + 0.76 * v - 0.09 * (1 - Math.abs(2 * u - 1)) * Math.sin(Math.PI * v),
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
    // A spiral puttee is pulled tight under a single outside keeper.
    // The fold sits on the stocking above the shoe, fading into its collar.
    for (const offset of [0, 0.054]) {
      w.shell(
        knee,
        offset ? facing : 0x868568,
        22,
        2,
        (u, v) => {
          const y = collar(u) + 0.014 + offset + 0.049 * (u - 0.5) + 0.014 * v
          return shin(u, y, 0.0028 * Math.sin(Math.PI * u) + 0.0008)
        },
        true,
      )
    }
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
