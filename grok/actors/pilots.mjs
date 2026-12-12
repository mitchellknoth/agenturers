// All details are authored in a moving joint's local frame and baked with the base armor.
import { joint } from './forge.mjs'

function marshal({ gem, rod, plate, head, mantle, trim, cloth }) {
  // Transverse fan crest, like a field commander's brush, over the longitudinal helmet ridge.
  for (let j = -4; j <= 4; j++) {
    const x = j * 0.064,
      y = 0.52 - Math.abs(j) * 0.035
    rod(head, trim, [j * 0.023, 0.23, 0], [x, y - 0.035, 0], 0.033, 0.021)
    gem(head, j % 2 ? 0xca443a : 0x8c242e, [x, y, 0.005], [0.061, 0.137, 0.074], [0, 0, -j * 0.112])
  }
  plate(
    mantle,
    cloth,
    [
      [-0.41, 0.06],
      [-0.08, 0.07],
      [-0.22, -0.34],
      [-0.54, -0.48],
      [-0.51, -0.19],
    ],
    0.11,
    0.09,
  )
}

function ironwright({ rod, gem, head, left, chest, iron, steel, trim, rune }) {
  const hammer = joint(left, '', -0.13, -.035, 0.08)
  hammer.rotation.z = 0.46
  rod(hammer, trim, [0, -0.24, 0], [0, 0.79, 0], 0.042, 0.044)
  rod(hammer, iron, [-0.25, 0.7, 0], [0.21, 0.7, 0], 0.175, 0.175, false, 4)
  for (const s of [-1, 1]) {
    rod(hammer, steel, [s * 0.17, 0.7, 0], [s * 0.29, 0.7, 0], 0.191, 0.16, false, 4)
    rod(hammer, rune, [s * 0.12, 0.7, 0], [s * 0.14, 0.7, 0], 0.179, 0.179, true, 4)
    gem(chest, steel, [s * 0.295, 0.51, -0.02], [0.18, 0.18, 0.19])
    rod(chest, trim, [s * 0.24, 0.53, -0.13], [s * 0.31, 0.94, -0.17], 0.076, 0.058)
    rod(chest, iron, [s * 0.31, 0.94, -0.17], [s * 0.31, 1, -0.17], 0.074)
  }
  for (const x of [-0.087, 0.087]) gem(head, rune, [x, 0.1, 0.21], [0.054, 0.043, 0.024], null, true)
}

function watchtower({ rod, plate, gem, right, mantle, iron, steel, trim, rune }) {
  const shield = [
    [-0.22, -0.4],
    [-0.22, 0.38],
    [0.22, 0.38],
    [0.22, -0.4],
    [0, -0.51],
  ]
  plate(right, steel, shield, 0.16, 0.065)
  for (const x of [-0.18, 0, 0.18]) {
    plate(
      right,
      steel,
      [
        [x - 0.04, 0.38],
        [x - 0.04, 0.5],
        [x + 0.04, 0.5],
        [x + 0.04, 0.38],
      ],
      0.16,
      0.065,
    )
  }
  for (const s of [-1, 1]) rod(right, trim, [s * 0.195, -0.39, 0.18], [s * 0.195, 0.38, 0.18], 0.024)
  plate(
    right,
    rune,
    [
      [-0.037, -0.04],
      [-0.037, 0.15],
      [0, 0.21],
      [0.037, 0.15],
      [0.037, -0.04],
    ],
    0.24,
    0.01,
    true,
  )
  const beacon = joint(mantle, '', -0.39, 0.39, -0.13)
  rod(beacon, trim, [0, -0.46, 0], [0, 0.38, 0], 0.037)
  gem(beacon, rune, [0, 0.5, 0], [0.1, 0.145, 0.1], null, true)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    rod(
      beacon,
      iron,
      [0.118 * Math.cos(a), 0.38, 0.118 * Math.sin(a)],
      [0.1 * Math.cos(a), 0.64, 0.1 * Math.sin(a)],
      0.018,
    )
  }
  rod(beacon, steel, [0, 0.64, 0], [0, 0.78, 0], 0.145, 0, false, 4)
}

function aegis({ ring, gem, rod, right, head, steel, trim, rune }) {
  gem(right, steel, [0.025, 0.035, 0.14], [0.335, 0.38, 0.105])
  ring(right, trim, [0.025, 0.035, 0.206], 0.31, 0.024)
  ring(right, rune, [0.025, 0.035, 0.248], 0.203, 0.012, null, true)
  gem(right, trim, [0.025, 0.035, 0.255], [0.105, 0.14, 0.056])
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      x = Math.cos(a),
      y = Math.sin(a)
    rod(
      right,
      trim,
      [0.025 + x * 0.23, 0.035 + y * 0.23, 0.209],
      [0.025 + x * 0.4, 0.035 + y * 0.4, 0.17],
      0.042,
      0,
    )
  }
  for (const s of [-1, 1]) rod(head, trim, [s * 0.15, 0.13, 0], [s * 0.34, 0.36, -0.04], 0.075, 0)
}

function oathkeeper({ rod, plate, gem, left, chest, steel, trim, cloth, rune }) {
  const blade = joint(left, '', -0.08, 0.015, 0.09)
  blade.rotation.z = 0.19
  rod(blade, cloth, [0, -0.17, 0], [0, 0.14, 0], 0.045)
  for (const s of [-1, 1]) {
    plate(
      blade,
      steel,
      [
        [s * 0.012, 0.1],
        [s * 0.098, 0.11],
        [s * 0.082, 0.92],
        [s * 0.032, 1.14],
      ],
      0.025,
      0.036,
    )
    rod(blade, trim, [0, 0.12, 0], [s * 0.21, 0.24, 0], 0.039, 0.018)
    plate(
      chest,
      0xe7d3a1,
      [
        [s * 0.14, 0.51],
        [s * 0.24, 0.51],
        [s * 0.195, -0.45],
        [s * 0.105, -0.57],
      ],
      0.228,
      0.02,
    )
    for (let i = 0; i < 4; i++)
      rod(chest, trim, [s * 0.157, 0.27 - i * 0.084, 0.251], [s * 0.196, 0.27 - i * 0.084, 0.251], 0.008)
    gem(chest, cloth, [s * 0.19, 0.39, 0.26], [0.046, 0.054, 0.017])
  }
  gem(blade, rune, [0, 0.13, 0.065], [0.035, 0.055, 0.02], null, true)
}

function runekeeper({ plate, rod, ring, head, left, iron, trim, rune }) {
  for (let i = -1; i <= 1; i++) {
    const tablet = joint(head, '', i * 0.31, 0.36 - Math.abs(i) * 0.17, -0.19)
    tablet.rotation.z = -i * 0.32
    plate(
      tablet,
      iron,
      [
        [-0.1, -0.145],
        [0.1, -0.145],
        [0.1, 0.12],
        [0.035, 0.188],
        [-0.1, 0.15],
      ],
      0,
      0.052,
    )
    for (const [a, b] of [
      [
        [0, -0.1],
        [0, 0.1],
      ],
      [
        [0, 0.07],
        [0.056, 0.024],
      ],
      [
        [0, -0.045],
        [-0.058, 0.016],
      ],
    ])
      rod(tablet, rune, [...a, 0.055], [...b, 0.055], 0.012, 0.012, true)
  }
  // A brass-bound codex carried open in the casting hand.
  for (const s of [-1, 1])
    plate(
      left,
      trim,
      [
        [0, -0.11],
        [s * 0.235, -0.067],
        [s * 0.235, 0.24],
        [0, 0.17],
      ],
      0.11,
      0.036,
    )
  ring(left, rune, [0, 0.07, 0.153], 0.064, 0.013, null, true)
}

function glasswing({ plate, rod, mantle, left, rune, trim }) {
  for (const s of [-1, 1]) {
    const wing = joint(mantle, '', s * 0.14, 0, -0.2)
    wing.rotation.y = -s * 0.24
    for (const [i, [x, y]] of [
      [0.78, 0.7],
      [0.88, 0.18],
      [0.65, -0.32],
      [0.41, -0.62],
    ].entries()) {
      const tip = [s * x, y],
        low = [s * (x - 0.17), y - 0.34],
        base = [s * 0.07, -0.09]
      plate(wing, [0x8dd9ce, 0x75a8d0, 0x9586c0, 0x60a6ab][i], [base, tip, low], -0.045 * i, 0.05)
      rod(wing, trim, [...base, -0.045 * i], [...tip, -0.045 * i], 0.018, 0.007)
      rod(wing, rune, [...tip, -0.045 * i], [...low, -0.045 * i], 0.012, 0.005, true)
    }
  }
  plate(
    left,
    rune,
    [
      [0, 0.38],
      [0.095, 0.17],
      [0, -0.01],
      [-0.095, 0.17],
    ],
    0.09,
    0.065,
    true,
  )
}

function astrolabe({ rod, ring, gem, left, head, trim, steel, rune }) {
  const orb = joint(left, '', -0.18, 0.92, 0.1)
  rod(left, steel, [0.02, -0.57, 0], [-0.18, 0.71, 0.1], 0.028, 0.039)
  for (const rotation of [
    [0, 0, 0.3],
    [0, 1.04, 0.42],
    [1.16, 0.35, 0],
  ])
    ring(orb, trim, [0, 0, 0], 0.275, 0.019, rotation)
  gem(orb, rune, [0, 0, 0], [0.081, 0.081, 0.081], null, true)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    gem(orb, rune, [0.275 * Math.cos(a), 0.275 * Math.sin(a), 0], [0.024, 0.024, 0.024], null, true)
  }
  ring(head, trim, [0, 0.19, -0.09], 0.31, 0.023, [0.84, 0.21, -0.17])
}

function augur({ rod, plate, gem, head, chest, left, trim, cloth, rune }) {
  for (const s of [-1, 1]) {
    // Branching ivory crescent and a votive bead hanging from each tip.
    rod(head, trim, [s * 0.12, 0.18, -0.05], [s * 0.32, 0.38, -0.08], 0.071, 0.043)
    rod(head, trim, [s * 0.32, 0.38, -0.08], [s * 0.27, 0.56, -0.12], 0.047, 0)
    rod(head, trim, [s * 0.26, 0.32, -0.05], [s * 0.44, 0.4, -0.08], 0.033, 0)
    rod(head, trim, [s * 0.32, 0.35, 0], [s * 0.32, 0.17, 0], 0.008)
    gem(head, rune, [s * 0.32, 0.14, 0], [0.025, 0.045, 0.025], null, true)
  }
  plate(
    head,
    trim,
    [
      [-0.14, 0.12],
      [0, 0.17],
      [0.14, 0.12],
      [0.058, -0.025],
      [0, -0.15],
      [-0.055, -0.025],
    ],
    0.21,
    0.085,
  )
  gem(head, rune, [0, 0.12, 0.282], [0.039, 0.021, 0.014], null, true)
  for (let i = -2; i <= 2; i++)
    rod(left, cloth, [0, -0.07, 0.08], [i * 0.094, 0.34 - Math.abs(i) * 0.045, 0.08], 0.035, 0.056)
  gem(chest, rune, [0, 0.34, 0.27], [0.07, 0.036, 0.024], null, true)
}

function pathfinder({ rod, ring, gem, chest, left, mantle, trim, steel, rune }) {
  const pack = joint(mantle, '', -0.27, 0.12, -0.18)
  for (let j = 0; j < 2; j++) {
    rod(pack, 0xb99268, [-0.13, j * 0.117, 0], [0.55, j * 0.117, 0], 0.071)
    for (const x of [0, 0.42]) rod(pack, steel, [x, j * 0.117, 0], [x + 0.032, j * 0.117, 0], 0.082)
  }
  rod(left, trim, [0, -0.1, 0.085], [-0.18, 0.35, 0.13], 0.045, 0.081)
  gem(left, rune, [-0.18, 0.35, 0.13], [0.065, 0.028, 0.062], null, true)
  ring(chest, trim, [0, 0.31, 0.26], 0.087, 0.018)
  rod(chest, rune, [-0.036, 0.26, 0.281], [0.038, 0.36, 0.281], 0.018, 0, true)
}

function thorn({ rod, gem, head, right, trim, cloth }) {
  for (const s of [-1, 1]) {
    const root = [s * 0.14, 0.2, -0.04],
      fork = [s * 0.27, 0.4, -0.065],
      tip = [s * 0.4, 0.55, -0.11]
    rod(head, trim, root, fork, 0.048, 0.028)
    rod(head, trim, fork, tip, 0.032, 0)
    rod(head, trim, fork, [s * 0.25, 0.56, -0.09], 0.025, 0)
    rod(head, cloth, [s * 0.33, 0.47, -0.09], [s * 0.49, 0.46, -0.06], 0.027, 0)
    for (let i = 1; i < 4; i++) {
      rod(
        right,
        trim,
        [0.15, s * i * 0.12, 0.065],
        [0.26 + i * 0.025, s * (i * 0.12 + 0.064), 0.09],
        0.027,
        0,
      )
      gem(right, cloth, [0.16, s * i * 0.12, 0.08], [0.025, 0.029, 0.02])
    }
  }
}

function goldveil({ plate, rod, gem, head, left, trim, rune }) {
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.042,
      bottom = -0.19 + 0.014 * Math.abs(i)
    rod(head, trim, [x, 0.06, 0.222], [x, bottom, 0.24], 0.011, 0.007)
    gem(head, rune, [x, bottom, 0.24], [0.015, 0.026, 0.01], null, true)
  }
  plate(
    left,
    trim,
    [
      [-0.038, 0.01],
      [0.043, 0.02],
      [0.095, 0.19],
      [0.069, 0.39],
      [-0.14, 0.59],
      [-0.041, 0.32],
    ],
    0.1,
    0.045,
  )
  for (const s of [-1, 1])
    plate(
      head,
      trim,
      [
        [s * 0.13, 0.17],
        [s * 0.29, 0.3],
        [s * 0.23, 0.1],
        [s * 0.16, 0.08],
      ],
      0.03,
      0.033,
    )
}

function herald({ rod, plate, ring, left, mantle, trim, cloth, rune }) {
  const horn = joint(left, '', -0.035, 0.03, 0.06)
  rod(horn, trim, [0.05, 0, 0], [-0.13, 0.2, 0.08], 0.025, 0.046)
  rod(horn, trim, [-0.13, 0.2, 0.08], [-0.34, 0.34, 0.14], 0.045, 0.135)
  const pole = joint(mantle, '', 0.3, 0, -0.2)
  rod(pole, trim, [0, -0.68, 0], [0, 0.91, 0], 0.025)
  rod(pole, trim, [-0.045, 0.78, 0], [0.5, 0.78, 0], 0.024)
  plate(
    pole,
    cloth,
    [
      [0.03, 0.75],
      [0.47, 0.75],
      [0.45, 0.3],
      [0.34, 0.36],
      [0.28, 0.21],
      [0.19, 0.36],
      [0.03, 0.29],
    ],
    0,
    0.043,
  )
  ring(pole, rune, [0.245, 0.56, 0.046], 0.079, 0.011, null, true)
}

const byAlias = new Map([
  [
    'marshal',
    { role: 'warden', palette: [0x2c303d, 0x606170, 0xe3bb67, 0x942831, 0xffd38c], dress: marshal },
  ],
  [
    'ironwright',
    {
      role: 'warden',
      palette: [0x302d2e, 0x6f6460, 0xb77952, 0x4a3530, 0xff903e],
      dress: ironwright,
      replaceWeapon: true,
    },
  ],
  [
    'watchtower',
    {
      role: 'warden',
      palette: [0x202d42, 0x4f697f, 0xa0adae, 0x213a54, 0x9ddeff],
      dress: watchtower,
      replaceShield: true,
    },
  ],
  [
    'aegis',
    {
      role: 'warden',
      palette: [0x344a47, 0x708a82, 0xe3be68, 0x316256, 0xb9ffdd],
      dress: aegis,
      replaceShield: true,
    },
  ],
  [
    'oathkeeper',
    {
      role: 'warden',
      palette: [0x3f293a, 0x786776, 0xd2b592, 0x8b2842, 0xffb1cb],
      dress: oathkeeper,
      replaceWeapon: true,
    },
  ],
  [
    'runekeeper',
    {
      role: 'seer',
      palette: [0x262944, 0x545779, 0xb6a482, 0x353564, 0xb2b6ff],
      dress: runekeeper,
      replaceWeapon: true,
    },
  ],
  [
    'glasswing',
    {
      role: 'seer',
      palette: [0x304353, 0x7894a6, 0xbbcad4, 0x427c86, 0xabfff3],
      dress: glasswing,
      replaceWeapon: true,
    },
  ],
  [
    'astrolabe',
    {
      role: 'seer',
      palette: [0x1d3047, 0x435f7f, 0xd5a253, 0x204169, 0xffda80],
      dress: astrolabe,
      replaceWeapon: true,
    },
  ],
  [
    'augur',
    {
      role: 'seer',
      palette: [0x422e3c, 0x776367, 0xc9ad86, 0x763d4d, 0xffa788],
      dress: augur,
      replaceWeapon: true,
    },
  ],
  [
    'pathfinder',
    {
      role: 'ranger',
      palette: [0x3c3d32, 0x727858, 0xc29560, 0x5d6440, 0xffcf81],
      dress: pathfinder,
      replaceWeapon: true,
    },
  ],
  ['thorn', { role: 'ranger', palette: [0x302937, 0x46574a, 0x9f855a, 0x65364d, 0xef90ad], dress: thorn }],
  [
    'goldveil',
    {
      role: 'ranger',
      palette: [0x393039, 0x6b5853, 0xd6aa47, 0x60414f, 0xffdb77],
      dress: goldveil,
      replaceWeapon: true,
    },
  ],
  [
    'herald',
    {
      role: 'ranger',
      palette: [0x272f48, 0x526587, 0xdcc292, 0x9a313c, 0xffecbf],
      dress: herald,
      replaceWeapon: true,
    },
  ],
])
export function pilotFor(kind, alias) {
  if (typeof alias !== 'string') return
  const pilot = byAlias.get(alias.trim().toLowerCase())
  if (pilot?.role === kind) return pilot
}
