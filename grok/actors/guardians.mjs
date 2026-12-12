// Hunt identity comes from the shared regional catalog. All ornament dimensions
// below are local to the unscaled skeleton; height is measured in world units.
import * as T from 'three'
import { hunts } from '../regions.mjs'
import { crownCrystal, iceShard } from './golems.mjs'
import { joint } from './forge.mjs'

const tau = 2 * Math.PI
const horizontal = [Math.PI / 2, 0, 0]
const sides = [-1, 1]
function tile(f, parent, color, pos, size, tilt) {
  f.add(parent, new T.BoxGeometry(), color, pos, size, tilt)
}
function spike(f, parent, color, x, y, z, size, tilt = 0, glow = false) {
  f.add(parent, new T.OctahedronGeometry(), color, [x, y, z], size, [0, 0, tilt], glow)
}
function bell(f, parent, radius, y, metal) {
  const profile = [
    [0.16, 1],
    [0.49, 0.88],
    [0.57, 0.47],
    [0.73, 0.07],
    [1, -0.1],
    [0.97, -0.22],
    [0.76, -0.13],
    [0.45, 0.42],
  ]
  const shape = new T.LatheGeometry(
    profile.map(([x, h]) => new T.Vector2(x * radius, h * radius * 1.45)),
    16,
  )
  f.add(parent, shape, metal, [0, y, 0], [1, 1, 1])
  f.ring(parent, f.trim, [0, y - 0.14 * radius, 0], radius * 0.96, 0.016, horizontal)
}
function castellan(f) {
  const { head, left, right, iron, steel, trim, rune } = f
  // A portcullis shield and a procession of ivory spires crown the keep's knight.
  const keep = joint(right, '', -0.16, 0.085, 0.115)
  // Cant the shield inward on its forearm brace for the sweeping counter.
  f.rod(right, iron, [0, 0, 0], [-0.14, 0.07, 0.13], 0.034)
  keep.rotation.y = -0.30
  keep.rotation.z = 0.12
  // Pointed arch recessed in an enamel field; the three descending teeth
  // repeat the gate motif at a size visible from the encounter camera.
  const outline = [
    [0, 0.48],
    [0.28, 0.34],
    [0.265, -0.12],
    [0.16, -0.33],
    [0, -0.51],
    [-0.16, -0.33],
    [-0.265, -0.12],
    [-0.28, 0.34],
  ]
  for (const [color, scale, z] of [
    [trim, 1, 0],
    [steel, 0.94, 0.031],
    [iron, 0.78, 0.075],
  ]) {
    f.plate(
      keep,
      color,
      outline.map(([x, y]) => [x * scale, y * scale]),
      z,
      0.05,
    )
  }
  for (const s of sides) {
    f.rod(keep, trim, [s * 0.16, -0.15, 0.132], [s * 0.16, 0.15, 0.132], 0.014)
    f.rod(keep, trim, [s * 0.16, 0.15, 0.132], [0, 0.3, 0.141], 0.016, 0.01)
    f.plate(
      keep,
      steel,
      [
        [s * 0.21, 0.16],
        [s * 0.15, 0.05],
        [s * 0.1, -0.22],
        [s * 0.2, -0.065],
      ],
      0.115,
      0.014,
    )
  }
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.074
    f.plate(
      keep,
      trim,
      [
        [x - 0.018, 0.16],
        [x + 0.018, 0.16],
        [x + 0.012, -0.12],
        [x, -0.24 + 0.07 * Math.abs(i)],
        [x - 0.012, -0.12],
      ],
      0.142,
      0.008,
    )
  }
  spike(f, keep, rune, 0, 0.18, 0.166, [0.046, 0.065, 0.023], 0, true)
  for (let i = 0; i < 7; i++) {
    const a = (tau * i) / 7
    const crest = joint(head, '', 0.15 * Math.cos(a), 0.19, 0.13 * Math.sin(a))
    crest.rotation.y = Math.PI / 2 - a
    const height = 0.31 + 0.075 * Math.cos(2 * a)
    f.plate(
      crest,
      trim,
      [
        [-0.064, 0],
        [0.064, 0],
        [0.052, 0.12],
        [0, height],
        [-0.052, 0.12],
      ],
      0.015,
      0.026,
    )
    f.plate(
      crest,
      steel,
      [
        [-0.051, 0.032],
        [0.051, 0.032],
        [0.034, 0.14],
        [0, height - 0.024],
        [-0.034, 0.14],
      ],
      0.043,
      0.022,
    )
  }
  f.rod(left, iron, [0, -0.61, 0.1], [0, 1.19, 0.1], 0.033)
  f.plate(
    left,
    iron,
    [
      [0, 0.95],
      [0.11, 1.13],
      [0.058, 1.31],
      [0.019, 1.67],
      [-0.079, 1.24],
      [-0.11, 1.13],
    ],
    0.102,
    0.044,
  )
  f.plate(
    left,
    trim,
    [
      [-0.073, 1.14],
      [0, 1.23],
      [0.019, 1.62],
      [-0.03, 1.27],
    ],
    0.15,
    0.013,
  )
  const crown = joint(head, 'guardianMotif', 0, 0.55, 0)
  f.ring(crown, trim, [0, 0, 0], 0.21, 0.022, horizontal)
  for (let i = 0; i < 5; i++) {
    const a = (tau * i) / 5
    spike(f, crown, rune, 0.21 * Math.sin(a), 0.062, 0.21 * Math.cos(a), [0.024, 0.082, 0.024], 0, true)
  }
}
function lantern(f) {
  const { chest, head, iron, steel, trim, rune } = f
  for (const s of sides) {
    // Pollarded willow limbs with small trailing seed pods.
    const elbow = [s * 0.48, 0.99, -0.12]
    f.rod(chest, iron, [s * 0.22, 0.45, -0.1], elbow, 0.13, 0.063)
    for (let i = 0; i < 3; i++) {
      const twig = [s * (0.34 + i * 0.18), 1.27 + 0.095 * (1 - (i % 2)), -0.13 - i * 0.065]
      f.rod(chest, steel, elbow, twig, 0.049, 0.014)
      f.rod(chest, trim, twig, [twig[0] + s * 0.04, twig[1] - 0.25, twig[2]], 0.012, 0.005)
      f.gem(chest, rune, [twig[0] + s * 0.04, twig[1] - 0.26, twig[2]], [0.026, 0.053, 0.026], null, true)
    }
  }
  const cage = joint(head, '', 0, 0.12, 0.13)
  for (const y of [-0.21, 0.19]) f.ring(cage, trim, [0, y, 0], 0.22, 0.027, horizontal)
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6,
      x = 0.21 * Math.cos(a),
      z = 0.21 * Math.sin(a)
    f.rod(cage, iron, [x, -0.21, z], [x, 0.19, z], 0.019)
    f.rod(cage, steel, [x, 0.19, z], [0, 0.36, 0], 0.046, 0.012)
  }
  const flame = joint(cage, 'guardianMotif', 0, -0.10, 0.15)
  spike(f, flame, rune, 0, 0, 0, [0.071, 0.095, 0.055], 0, true)
  spike(f, flame, 0xfaffbf, -0.034, 0.015, 0.055, [0.041, 0.12, 0.038], 0.2, true)
}
function cantor(f) {
  const { chest, head, iron, steel, trim, rune } = f
  // Cut organ pipes behind the mantle form stepped banks on either side of the mask.
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      const x = s * (0.23 + i * 0.13),
        bottom = 0.05 + i * 0.06,
        top = 0.88 + i * 0.15,
        z = -0.25
      f.rod(chest, steel, [x, bottom, z], [x, top, z], 0.055, 0.078, false, 10)
      f.ring(chest, trim, [x, top, z], 0.082, 0.012, horizontal)
      f.rod(chest, iron, [x, top, z], [x, top + 0.006, z], 0.054)
      tile(f, chest, iron, [x, top - 0.19, z + 0.063], [0.052, 0.096, 0.016])
    }
    f.plate(
      head,
      trim,
      [
        [s * 0.142, 0.19],
        [s * 0.207, 0.249],
        [s * 0.171, 0.059],
        [s * 0.096, -0.095],
      ],
      0.21,
      0.03,
    )
  }
  const throat = joint(chest, 'guardianMotif', 0, 0.46, 0.3)
  for (let j = 0; j < 3; j++)
    f.ring(throat, j === 1 ? rune : trim, [0, 0, 0.03 * j], 0.12 + j * 0.045, 0.012, null, j === 1)
}
function sexton(f) {
  const { head, chest, left, right, iron, steel, trim, rune } = f
  const belfry = joint(head, '', 0, 0.17, 0.015)
  bell(f, belfry, 0.39, 0.18, steel)
  for (const [y, r] of [
    [0.48, 0.228],
    [0.395, 0.246],
    [0.13, 0.385],
  ])
    f.ring(belfry, trim, [0, y, 0], r, 0.016, horizontal)
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8
    f.gem(belfry, trim, [0.27 * Math.sin(a), 0.29, 0.27 * Math.cos(a)], [0.026, 0.047, 0.026])
  }
  // The abbey's arched windows repeat around the crown. Close the top
  // of the casting with a bronze plug that also reads from the road.
  f.gem(belfry, trim, [0, 0.737, 0], [0.082, 0.037, 0.082])
  for (let i = 0; i < 8; i++) {
    const window = joint(belfry, '')
    window.rotation.y = (tau * i) / 8
    for (const s of sides) {
      f.rod(window, trim, [s * 0.07, 0.19, 0.303], [s * 0.058, 0.31, 0.25], 0.013, 0.009)
      f.rod(window, trim, [s * 0.058, 0.31, 0.25], [0, 0.377, 0.239], 0.01)
    }
    spike(f, window, rune, 0, 0.282, 0.294, [0.015, 0.038, 0.012], 0, true)
  }
  // Place the hinge below the bell lip and forward of the cheek. Only
  // the pivot meets the casting throughout the pendulum's full sweep.
  const hinge = [0.213, 0.069, 0.274]
  f.rod(belfry, trim, [0.213, 0.15, 0.274], hinge, 0.034, 0.016)
  const clapper = joint(belfry, 'guardianMotif', ...hinge)
  f.rod(clapper, iron, [0, 0, 0], [0, -0.244, 0.024], 0.018, 0.013)
  f.gem(clapper, trim, [0, -0.217, 0.021], [0.045, 0.042, 0.045])
  spike(f, clapper, rune, 0, -0.27, 0.026, [0.048, 0.077, 0.048], 0, true)
  // Barnacled bell yoke and a processional anchor.
  tile(f, chest, iron, [0, 0.74, -0.12], [1.31, 0.13, 0.16])
  for (const s of sides) {
    f.ring(chest, trim, [s * 0.59, 0.6, -0.12], 0.1, 0.026)
    const shoulder = chest.getObjectByName('arm' + s)
    for (let j = 0; j < 5; j++)
      f.add(
        shoulder,
        new T.TorusGeometry(0.035 + (j % 2) * 0.012, 0.015, 4, 10),
        trim,
        [s * (0.12 + (j % 2) * 0.08), -0.04 * (j - 1), 0.18],
        [1, 1, 1],
      )
  }
  f.rod(left, steel, [0, -0.5, 0.09], [0, 0.48, 0.09], 0.061)
  f.ring(left, trim, [0, 0.56, 0.09], 0.1, 0.026)
  for (const s of sides) {
    f.rod(left, steel, [0, -0.49, 0.09], [s * 0.3, -0.35, 0.09], 0.058)
    spike(f, left, trim, s * 0.3, -0.23, 0.09, [0.088, 0.19, 0.053], -s * 0.31)
  }
  bell(f, right, 0.2, -0.17, steel)
}
function kiln(f) {
  const { chest, head, left, iron, steel, trim, rune } = f
  for (const s of sides) {
    for (let j = 0; j < 2; j++) {
      const x = s * (0.26 + 0.18 * j),
        z = -0.25 + j * 0.06,
        h = 1.47 - j * 0.29
      f.rod(chest, iron, [x, 0.47, z], [x, h, z], 0.14, 0.105, false, 8)
      for (const y of [0.75, h - 0.08, h]) f.ring(chest, trim, [x, y, z], 0.118, 0.02, horizontal)
      spike(f, chest, rune, x, h + 0.035, z, [0.077, 0.11, 0.077], s * 0.25, true)
    }
  }
  f.rod(left, steel, [0, -0.36, 0.1], [0, 0.71, 0.1], 0.044)
  tile(f, left, iron, [0, 0.67, 0.1], [0.61, 0.31, 0.31])
  for (const x of [-0.22, 0.22]) tile(f, left, trim, [x, 0.67, 0.1], [0.047, 0.33, 0.325])
  const fire = joint(chest, 'guardianMotif', 0, 0.35, 0.31)
  f.gem(fire, rune, [0, 0, 0], [0.195, 0.22, 0.065], null, true)
  for (let i = -2; i <= 2; i++) f.rod(chest, iron, [i * 0.068, 0.15, 0.39], [i * 0.068, 0.55, 0.39], 0.013)
  for (const s of sides) spike(f, head, trim, s * 0.15, 0.21, 0, [0.077, 0.25, 0.076], -s * 0.42)
}
function colossus(f) {
  // Two rooted prongs frame the suspended ice. The gap below the
  // spinning crystal remains open at the bottom of its bob.
  for (const s of sides) {
    iceShard(f, f.head, [0.126 * s, 0.165, -0.024], 0.081, 0.367, 0.15 * s, 0.102, f)
    iceShard(f, f.head, [0.146 * s, 0.12, 0.061], 0.048, 0.192, 0.131 * s, 0.053, f)
    f.rod(f.head, f.rune, [0, 0.16, 0.202], [s * 0.168, 0.224, 0.093], 0.013, 0.006, true)
  }
  const berg = joint(f.head, 'guardianMotif', 0, 0.57, 0)
  crownCrystal(f, berg)
}
function sovereign(f) {
  const { chest, head, iron, steel, trim, rune } = f
  for (const s of sides) {
    const wing = joint(chest, s === 1 ? 'guardianMotif' : 'guardianMirror', s * 0.28, 0.66, -0.17)
    f.rod(wing, trim, [0, 0, 0], [s * 0.55, 0.57, -0.03], 0.07, 0.031)
    for (let i = 0; i < 6; i++) {
      const x = i * 0.084,
        y = i * 0.087
      const tx = 0.39 + 0.139 * i,
        ty = -0.33 + 0.203 * i
      f.plate(
        wing,
        i % 2 ? steel : iron,
        [
          [s * x, y],
          [s * (0.7 * x + 0.3 * tx), 0.7 * y + 0.3 * ty + 0.115],
          [s * (0.3 * x + 0.7 * tx), 0.3 * y + 0.7 * ty + 0.095],
          [s * tx, ty],
          [s * (0.3 * x + 0.7 * tx), 0.3 * y + 0.7 * ty - 0.107],
          [s * (0.7 * x + 0.3 * tx), 0.7 * y + 0.3 * ty - 0.079],
        ],
        -0.023 * i,
        0.058,
      )
      f.rod(
        wing,
        i % 2 ? trim : steel,
        [s * (x + 0.04), y + 0.04, 0.02 - 0.023 * i],
        [s * (tx - 0.06), ty + 0.008, 0.015 - 0.023 * i],
        0.012,
        0.003,
      )
    }
  }
  f.plate(
    head,
    trim,
    [
      [-0.15, 0.13],
      [0, 0.18],
      [0.15, 0.13],
      [0, -0.14],
    ],
    0.2,
    0.24,
  )
  for (const s of sides) spike(f, head, rune, s * 0.092, 0.13, 0.25, [0.038, 0.018, 0.026], -s * 0.28, true)
}
function keeper(f) {
  const { head, left, chest, steel, trim, rune } = f
  const halo = joint(head, 'guardianMotif', 0, 0.24, -0.12)
  for (const radius of [0.34, 0.43]) f.ring(halo, trim, [0, 0, 0], radius, 0.016)
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8,
      x = Math.cos(a),
      y = Math.sin(a)
    f.rod(halo, trim, [x * 0.34, y * 0.34, 0], [x * 0.45, y * 0.45, 0], 0.022)
    spike(f, halo, rune, x * 0.48, y * 0.48, 0, [0.03, 0.063, 0.025], a - Math.PI / 2, true)
  }
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const x = s * (0.32 + 0.12 * i),
        y = 0.54 + i * 0.1,
        z = -0.16
      f.rod(chest, trim, [s * 0.2, 0.35, z], [x, y, z], 0.035, 0.019)
      f.rod(chest, steel, [x, y, z], [x, y + 0.24, z], 0.042)
      spike(f, chest, rune, x, y + 0.29, z, [0.03, 0.063, 0.029], 0, true)
    }
  }
  // Suspend the votive ring below the fist, forward of the split veil.
  // The raised ferrule stays below the halo as the casting wrist turns.
  f.rod(left, trim, [0, 0, 0], [-0.03, 0.35, 0.18], 0.031, 0.018)
  f.rod(left, trim, [0, 0, 0], [-0.008, -0.36, 0.105], 0.031, 0.025)
  f.ring(left, trim, [-0.008, -0.48, 0.105], 0.13, 0.022)
  spike(f, left, rune, -0.008, -0.48, 0.105, [0.045, 0.105, 0.045], 0, true)
}

const designs = {
  'e-39': {
    effigy: true,
    dress: castellan,
    surface: { metalness: 0.4, roughness: 0.28 },
    palette: [0x464154, 0xe5dfcf, 0xb2955c, 0x384665, 0xffebb2],
    animate: (m, t) => {
      m.rotation.y = t * 0.65
    },
  },
  'e-40': {
    dress: lantern,
    surface: { metalness: 0.15, roughness: 0.75 },
    scale: 1.24,
    palette: [0x303b33, 0x686a44, 0x9b9861, 0x354c39, 0xbfff69],
    animate: (m, t) => {
      m.scale.setScalar(0.94 + 0.12 * Math.sin(3 * t) + 0.04 * Math.cos(7 * t))
    },
  },
  'e-41': {
    dress: cantor,
    surface: { metalness: 0.52, roughness: 0.33 },
    scale: 1.24,
    palette: [0x351522, 0x993748, 0xd0a077, 0x730e33, 0xff7283],
    animate: (m, t) => {
      m.scale.setScalar(1 + 0.15 * Math.sin(4 * t))
    },
  },
  'e-42': {
    element: 'bell',
    dress: sexton,
    surface: { metalness: 0.58, roughness: 0.47 },
    palette: [0x394848, 0x5c897b, 0xc39357, 0x274047, 0x9cf3cf],
    animate: (m, t) => {
      m.rotation.z = 0.39 * Math.sin(2 * t)
    },
  },
  'e-43': {
    dress: kiln,
    surface: { metalness: 0.45, roughness: 0.56 },
    palette: [0x342826, 0x785345, 0xad653a, 0x54232d, 0xff982c],
    animate: (m, t) => {
      m.scale.y = 0.9 + 0.17 * Math.sin(4.7 * t) + 0.07 * Math.sin(7 * t)
    },
  },
  'e-44': {
    element: 'rime',
    dress: colossus,
    surface: { metalness: 0.24, roughness: 0.19 },
    palette: [0x35475e, 0x73a5c4, 0xc1e4e9, 0x345170, 0x7ffbff],
    animate: (m, t) => {
      m.rotation.y = t * 0.85
      m.position.y = 0.57 + 0.045 * Math.sin(2 * t)
    },
  },
  'e-45': {
    dress: sovereign,
    idleClearance: 0.4, // World-space rise of the outermost feather during the upstroke.
    surface: { metalness: 0.58, roughness: 0.29 },
    palette: [0x302a42, 0x6e6081, 0xc3a767, 0x39243e, 0xc2a2ff],
    animate: (m, t, other) => {
      m.rotation.z = 0.17 * Math.sin(1.7 * t)
      other.rotation.z = -m.rotation.z
    },
  },
  'e-46': {
    dress: keeper,
    surface: { metalness: 0.38, roughness: 0.42 },
    scale: 1.24,
    palette: [0x383c50, 0xb7b1bc, 0xd7b77c, 0x646b88, 0xffe5a8],
    animate: (m, t) => {
      m.rotation.z = t * 0.3
    },
  },
}
const catalog = new Map(
  hunts
    .filter((h) => Object.hasOwn(designs, h.id))
    .map((h) => [h.id, { ...designs[h.id], kind: h.kind, replaceWeapon: true, replaceCrown: true }]),
)
export function guardianFor(kind, id) {
  const design = catalog.get(id)
  return design?.kind === kind ? design : undefined
}
