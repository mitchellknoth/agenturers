// Equipment stays on the grip so the selection pose can stow it.
import { joint } from './forge.mjs'

function ironwright({ rod, left, iron, steel, trim, rune }) {
  const hammer = joint(left, '', -0.13, -0.035, 0.08)
  hammer.rotation.z = 0.46
  rod(hammer, trim, [0, -0.24, 0], [0, 0.79, 0], 0.042, 0.044)
  rod(hammer, iron, [-0.25, 0.7, 0], [0.21, 0.7, 0], 0.175, 0.175, false, 4)
  for (const s of [-1, 1]) {
    rod(hammer, steel, [s * 0.17, 0.7, 0], [s * 0.29, 0.7, 0], 0.191, 0.16, false, 4)
    rod(hammer, rune, [s * 0.12, 0.7, 0], [s * 0.14, 0.7, 0], 0.179, 0.179, true, 4)
  }
}

function watchtower({ rod, plate, right, steel, trim, rune }) {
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
  for (const s of [-1, 1])
    rod(right, trim, [s * 0.195, -0.39, 0.18], [s * 0.195, 0.38, 0.18], 0.024)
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
}

function aegis({ ring, gem, rod, right, steel, trim, rune }) {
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
}

function oathkeeper({ rod, plate, gem, left, steel, trim, cloth, rune }) {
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
  }
  gem(blade, rune, [0, 0.13, 0.065], [0.035, 0.055, 0.02], null, true)
}

function runekeeper({ plate, ring, left, trim, rune }) {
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

function glasswing({ plate, left, rune }) {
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

function astrolabe({ rod, ring, gem, left, trim, steel, rune }) {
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
}

function augur({ rod, left, cloth }) {
  for (let i = -2; i <= 2; i++)
    rod(left, cloth, [0, -0.07, 0.08], [i * 0.094, 0.34 - Math.abs(i) * 0.045, 0.08], 0.035, 0.056)
}

function pathfinder({ rod, gem, left, trim, rune }) {
  rod(left, trim, [0.013, -0.133, 0.082], [-0.056, 0.04, 0.099], 0.036, 0.037)
  rod(left, trim, [-0.056, 0.04, 0.099], [-0.18, 0.35, 0.13], 0.043, 0.081)
  gem(left, rune, [-0.18, 0.35, 0.13], [0.065, 0.028, 0.062], null, true)
}

function thorn({ rod, gem, right, trim, cloth }) {
  for (const s of [-1, 1]) {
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

function goldveil({ plate, left, trim }) {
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
}

function herald({ rod, left, trim }) {
  const horn = joint(left, '', -0.035, 0.03, 0.06)
  rod(horn, trim, [0.05, 0, 0], [-0.13, 0.2, 0.08], 0.025, 0.046)
  rod(horn, trim, [-0.13, 0.2, 0.08], [-0.34, 0.34, 0.14], 0.045, 0.135)
}

const byAlias = new Map([
  ['marshal', { role: 'warden', palette: [0x2c303d, 0x606170, 0xe3bb67, 0x942831, 0xffd38c] }],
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
  [
    'thorn',
    { role: 'ranger', palette: [0x302937, 0x46574a, 0x9f855a, 0x65364d, 0xef90ad], dress: thorn },
  ],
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
