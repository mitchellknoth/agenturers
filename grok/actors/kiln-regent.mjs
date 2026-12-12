import { Vector3 } from 'three'
import { joint, spike, tile } from './forge.mjs'

const sides = [-1, 1],
  tau = 2 * Math.PI
const brass = 0xffd487,
  cinder = 0xe2492c,
  hot = 0xffe5a4

function chimneys(f, s, flames) {
  const { chest, iron, steel, trim, rune } = f
  for (let i = 0; i < 2; i++) {
    const flue = joint(chest, '', s * (0.274 + 0.218 * i), 0.61, -0.28)
    flue.rotation.z = -s * (0.19 + 0.28 * i)
    const h = i ? 0.438 : 0.705
    const shape = [
      [-0.19, 0.068],
      [-0.086, 0.148],
      [0.026, 0.154],
      [0.082, 0.128],
      [h - 0.158, 0.095],
      [h - 0.058, 0.128],
      [h, 0.137],
    ]
    f.shell(
      flue,
      (u, v) => (v < 0.33 ? iron : v > 0.82 ? trim : steel),
      12,
      shape.length - 1,
      (u, v) => {
        const [y, r] = shape[Math.round(v * (shape.length - 1))]
        return [r * Math.cos(tau * u), y, r * Math.sin(tau * u)]
      },
    )
    f.rod(flue, iron, [0, h - 0.035, 0], [0, h + 0.014, 0], 0.14, 0.143, false, 10)
    f.rod(flue, brass, [0, h, 0], [0, h + 0.021, 0], 0.145, 0.145, false, 10)
    f.rod(flue, cinder, [0, h + 0.02, 0], [0, h + 0.031, 0], 0.12, 0.124, true, 10)
    for (let j = 0; j < 6; j++) {
      const a = (tau * j) / 6
      const edge = (y, r) => [r * Math.cos(a), y, r * Math.sin(a)]
      f.rod(flue, trim, edge(0.07, 0.127), edge(h - 0.145, 0.096), 0.006, 0.014, false, 4, true)
      f.rod(flue, iron, edge(h - 0.064, 0.122), edge(h + 0.108, 0.147), 0.029, 0, false, 5)
    }
    // Transform the embers into one shared animated mesh. Each
    // follows the flare of its own chimney at the neutral pose.
    const ember = (color, x, y, z, size, tilt) => {
      const tip = new Vector3(x, h + y, z)
        .applyEuler(flue.rotation)
        .add(flue.position)
        .sub(flames.position)
      spike(f, flames, color, tip.x, tip.y, tip.z, size, flue.rotation.z + tilt, true)
    }
    ember(cinder, 0, 0.09, 0, [0.118, 0.21, 0.118], 0.18 * s)
    ember(rune, 0.017 * s, 0.142, 0.036, [0.088, 0.168, 0.087], -0.18 * s)
    ember(hot, 0, 0.073, 0.096, [0.045, 0.138, 0.038], -0.18 * s)
    ember(hot, -0.088 * s, 0.291, 0.018, [0.018, 0.047, 0.018], 0.32 * s)
  }
}

function regalia(f, s) {
  const { chest, head, trim, steel } = f
  // A raised, broken brow catches the light over the ember slit.
  f.plate(
    head,
    trim,
    [
      [s * 0.004, 0.176],
      [s * 0.198, 0.236],
      [s * 0.303, 0.36],
      [s * 0.21, 0.155],
      [s * 0.039, 0.113],
    ],
    0.201,
    0.031,
  )
  f.plate(
    head,
    hot,
    [
      [s * 0.013, 0.116],
      [s * 0.17, 0.153],
      [s * 0.139, 0.105],
      [s * 0.043, 0.083],
    ],
    0.238,
    0.009,
    true,
  )
  f.plate(
    head,
    steel,
    [
      [s * 0.023, 0.044],
      [s * 0.157, 0.103],
      [s * 0.182, 0.014],
      [s * 0.044, -0.134],
    ],
    0.197,
    0.04,
  )
  f.rod(head, brass, [s * 0.032, 0.073, 0.241], [s * 0.015, -0.091, 0.217], 0.01, 0.006)
  const arm = chest.getObjectByName('arm' + s)
  // Bring the casting shoulder forward to clear the central medallion.
  if (s === -1) arm.position.set(-0.466, 0.56, 0.068)
  for (let j = 0; j < 2; j++) {
    const ridge = joint(arm, '', s * 0.067, 0.04 - j * 0.091, 0)
    ridge.rotation.z = s * (0.075 + j * 0.18)
    f.plate(
      ridge,
      j ? trim : steel,
      [
        [-s * 0.165, 0.095],
        [s * 0.08, 0.159],
        [s * (0.294 - 0.037 * j), 0.164],
        [s * 0.178, -0.011],
        [s * 0.046, -0.077],
        [-s * 0.043, -0.01],
      ],
      0.115,
      0.093,
    )
    f.rod(
      ridge,
      brass,
      [s * 0.18, 0.007, 0.134],
      [s * (0.294 - 0.037 * j), 0.164, 0.123],
      0.015,
      0.003,
    )
  }
  f.plate(
    arm,
    brass,
    [
      [s * 0.058, 0.088],
      [s * 0.101, 0.03],
      [s * 0.063, -0.055],
      [s * 0.026, 0.03],
    ],
    0.207,
    0.023,
  )
  // The upper chest plates frame the glowing relief without moving
  // with the visor.
  for (let j = 0; j < 2; j++) {
    const x = s * (0.162 + 0.029 * j)
    f.plate(
      chest,
      j ? brass : trim,
      [
        [s * 0.02, 0.39],
        [x, 0.55 + j * 0.044],
        [s * (0.235 + 0.044 * j), 0.66 + j * 0.051],
        [s * 0.19, 0.47 + j * 0.023],
        [s * 0.08, 0.293],
      ],
      0.249 - j * 0.041,
      0.027,
    )
  }
  return arm
}

function cuffsAndGreaves(f, s, arm) {
  const { iron, steel, trim } = f
  // Fluted cuffs, gilt knuckles and pointed greaves carry the furnace
  // diamond down the limbs, all in their existing rigid batches.
  const hand = arm.getObjectByName('hand' + s)
  const knee = f.body.getObjectByName('knee' + s)
  const ankle = f.body.getObjectByName('ankle' + s)
  const side = joint(hand, '', 0, 0, 0)
  side.rotation.y = 0.73 * s
  f.plate(
    side,
    iron,
    [
      [0, 0.002],
      [0.092, -0.048],
      [0.074, -0.147],
      [0, -0.223],
      [-0.075, -0.138],
      [-0.082, -0.043],
    ],
    0.108,
    0.054,
  )
  f.plate(
    side,
    trim,
    [
      [0, -0.012],
      [0.058, -0.056],
      [0, -0.179],
      [-0.061, -0.061],
    ],
    0.156,
    0.012,
  )
  f.plate(
    side,
    cinder,
    [
      [0, -0.037],
      [0.034, -0.061],
      [0, -0.128],
      [-0.034, -0.061],
    ],
    0.17,
    0.008,
  )
  for (const y of [-0.046, -0.175]) {
    const r = y > -0.1 ? 0.122 : 0.094
    f.rod(hand, trim, [0, y - 0.02, 0], [0, y, 0], r, r + 0.003, false, 10, true)
  }
  for (let i = 0; i < 3; i++) {
    const handPlate = joint(hand, '', 0, -0.266, 0)
    handPlate.rotation.y = s * (i - 1) * 0.53
    tile(
      f,
      handPlate,
      i === 1 ? trim : steel,
      [0, 0.004, 0.086],
      [0.04, 0.076, 0.024],
      [-0.21, 0, 0],
    )
  }
  f.plate(
    knee,
    iron,
    [
      [0, 0.04],
      [s * 0.043, -0.004],
      [0, -0.137],
      [-s * 0.033, -0.054],
    ],
    0.208,
    0.009,
  )
  f.plate(
    knee,
    cinder,
    [
      [0, 0.011],
      [s * 0.021, -0.01],
      [0, -0.095],
      [-s * 0.021, -0.044],
    ],
    0.218,
    0.006,
  )
  for (const a of [-1, 1]) {
    const edge = joint(knee, '', 0, 0, 0)
    edge.rotation.y = a * 0.91
    f.plate(
      edge,
      trim,
      [
        [0, -0.117],
        [0.042, -0.216],
        [0.011, -0.343],
        [-0.025, -0.234],
      ],
      0.107,
      0.014,
    )
  }
  f.shell(ankle, trim, 10, 1, (u, v) => [
    0.114 * Math.cos(tau * u),
    -0.081 + 0.021 * v,
    0.096 + 0.216 * Math.sin(tau * u),
  ])
}

function furnace(f) {
  const { head, chest, rune, iron, trim } = f
  spike(f, head, cinder, 0, 0.217, 0.213, [0.047, 0.119, 0.059], 0, true)
  spike(f, head, hot, 0, 0.221, 0.259, [0.021, 0.061, 0.02], 0, true)
  // Burnished rose window and central flame.
  const centre = joint(chest, '', 0, 0.294, 0.3)
  f.gem(centre, iron, [0, 0, -0.065], [0.223, 0.239, 0.083])
  for (const [r, y, c] of [
    [0.182, 0, trim],
    [0.146, 0.012, cinder],
    [0.125, 0.024, brass],
  ])
    f.ring(centre, c, [0, 0, y], r, 0.013, null, c === cinder)
  for (let j = 0; j < 8; j++) {
    const petal = joint(centre, '', 0, 0, 0.018)
    petal.rotation.z = (tau * j) / 8
    f.plate(
      petal,
      j % 2 ? trim : brass,
      [
        [-0.038, 0.16],
        [0, 0.24],
        [0.038, 0.16],
        [0, 0.117],
      ],
      0,
      0.024,
    )
    f.plate(
      petal,
      rune,
      [
        [-0.028, 0.094],
        [0, 0.128],
        [0.028, 0.094],
        [0, 0.033],
      ],
      0.021,
      0.017,
      true,
    )
  }
  spike(f, centre, rune, 0, 0.006, 0.061, [0.076, 0.115, 0.043], 0, true)
  spike(f, centre, hot, 0, 0.01, 0.1, [0.041, 0.076, 0.021], 0, true)
}

function seal(f) {
  const { left, steel, iron, trim } = f
  // Bake the seal into the moving hand on the outside of the arm.
  const stamp = joint(left, '', 0, 0, 0.1)
  stamp.rotation.set(0.32, -0.87, 1.59)
  f.rod(stamp, steel, [0, -0.216, 0], [0, 0.54, 0], 0.044)
  for (let i = 0; i < 4; i++)
    f.rod(stamp, trim, [0, 0.14 + i * 0.083, 0], [0, 0.159 + i * 0.083, 0], 0.06)
  f.gem(stamp, brass, [0, -0.192, 0], [0.052, 0.06, 0.052])
  tile(f, stamp, iron, [0, 0.67, 0], [0.574, 0.282, 0.278])
  for (const s of sides) {
    tile(f, stamp, trim, [s * 0.22, 0.67, 0], [0.05, 0.323, 0.316])
    tile(f, stamp, steel, [s * 0.266, 0.67, 0], [0.062, 0.278, 0.275])
    const glyph = joint(stamp, '', 0, 0.67, 0.144 * s)
    glyph.rotation.y = s === 1 ? 0 : Math.PI
    f.plate(
      glyph,
      trim,
      [
        [-0.17, 0],
        [0, 0.137],
        [0.17, 0],
        [0, -0.137],
      ],
      0,
      0.016,
    )
    f.plate(
      glyph,
      cinder,
      [
        [-0.114, 0],
        [0, 0.093],
        [0.114, 0],
        [0, -0.093],
      ],
      0.017,
      0.005,
      true,
    )
    f.plate(
      glyph,
      hot,
      [
        [-0.052, 0],
        [0, 0.088],
        [0.052, 0],
        [0, -0.088],
      ],
      0.023,
      0.004,
      true,
    )
  }
}

export function kiln(f) {
  // The four chimneys lean out to frame the visor. Successive flutes
  // share the same lip. Flame tips move together on the existing motif.
  const flames = joint(f.chest, 'guardianMotif', 0, 1.2, 0)
  for (const s of sides) {
    chimneys(f, s, flames)
    const arm = regalia(f, s)
    cuffsAndGreaves(f, s, arm)
  }
  furnace(f)
  seal(f)
}
