import * as T from 'three'
import { buildAdventurer } from './adventurer.mjs'
import { buildGolem } from './golems.mjs'
import { buildWraith } from './wraith.mjs'
import { buildEffigy } from './effigies.mjs'
import { finishRegalia } from './regalia.mjs'
import { forge, joint } from './forge.mjs'

const palettes = {
  warden: [0x222731, 0x64533b, 0xd5a553, 0x3d1c26, 0xffcf70],
  seer: [0x332a4d, 0x75628a, 0xc4a88c, 0x4a2562, 0xd99aff],
  ranger: [0x253831, 0x4a6959, 0xa2b898, 0x1b5750, 0x79ffdc],
  wraith: [0x141d2d, 0x344554, 0x798694, 0x243348, 0x8ae8ff],
  golem: [0x35333e, 0x685852, 0x997a63, 0x432f36, 0xff8353],
  king: [0x1b202a, 0x49505c, 0xb8874a, 0x50242d, 0xffc65e],
}
export const kinds = Object.keys(palettes)
export const trimColor = (kind) => palettes[kind][2]
export const runeColor = (kind) => palettes[kind][4]

function armament(
  { gem, rod, plate, ring },
  palm,
  kind,
  s,
  design,
  [iron, steel, trim, cloth, rune],
) {
  const king = kind === 'king'
  if (kind === 'warden' && s === 1 && !design?.replaceShield) {
    const face = [
      [-0.21, 0.27],
      [0, 0.36],
      [0.21, 0.27],
      [0.19, -0.12],
      [0, -0.41],
      [-0.19, -0.12],
    ]
    plate(palm, trim, face, 0.1, 0.08)
    plate(
      palm,
      iron,
      face.map(([x, y]) => [x * 0.83, y * 0.88]),
      0.137,
      0.1,
    )
    rod(palm, rune, [0, -0.22, 0.205], [0, 0.22, 0.2], 0.018, 0.018, true)
    for (const sign of [-1, 1])
      rod(palm, trim, [0, 0.005, 0.248], [sign * 0.13, 0.13, 0.175], 0.025, 0.011)
  }
  if ((kind === 'warden' || king) && s === -1 && !design?.replaceWeapon) {
    // Sword held point-up on the outside of the silhouette.
    const blade = joint(palm, 'sword', -0.06, 0, 0.11)
    blade.rotation.z = 0.22
    rod(blade, iron, [0, -0.13, 0], [0, 0.15, 0], 0.037)
    rod(blade, trim, [-0.18, 0.08, 0], [0.18, 0.08, 0], 0.027)
    plate(
      blade,
      steel,
      [
        [-0.068, 0.11],
        [0.068, 0.11],
        [0.045, 0.84],
        [0, 1.06],
        [-0.045, 0.84],
      ],
      0,
      0.043,
    )
    rod(blade, rune, [0, 0.16, 0.04], [0, 0.79, 0.04], 0.011, 0.004, true)
  }
  if (kind === 'seer' && s === -1 && !design?.replaceWeapon) {
    rod(palm, trim, [0, -0.78, 0], [0, 1.13, 0], 0.035, 0.022)
    ring(palm, trim, [0, 1.3, 0], 0.18, 0.027)
    ring(palm, rune, [0, 1.3, 0], 0.11, 0.013, [0, 0.7, 0], true)
    gem(palm, rune, [0, 1.3, 0], [0.054, 0.095, 0.054], null, true)
    for (const sign of [-1, 1]) rod(palm, steel, [0, 1.04, 0], [sign * 0.19, 1.51, 0], 0.047, 0)
  }
  if (kind === 'ranger' && s === -1 && !design?.replaceWeapon) {
    rod(palm, trim, [-0.08, 0.03, 0.08], [0.08, 0.03, 0.08], 0.016)
    plate(
      palm,
      steel,
      [
        [-0.045, 0.03],
        [0.045, 0.03],
        [0.045, 0.24],
        [-0.085, 0.43],
        [-0.052, 0.19],
      ],
      0.08,
      0.035,
    )
  }
  if (kind === 'ranger' && s === 1) {
    for (const sign of [-1, 1]) {
      const elbow = [0.15, sign * 0.34, 0.08],
        tip = [0.04, sign * 0.57, -0.03]
      rod(palm, trim, [0.04, 0, 0.12], elbow, 0.043, 0.032)
      rod(palm, cloth, elbow, tip, 0.032, 0.012)
      rod(palm, rune, tip, [0.04, 0, -0.16], 0.006, 0.006, true)
    }
  }
}

export function buildModel(kind, design, alias) {
  if (['warden', 'ranger', 'seer'].includes(kind))
    return buildAdventurer(kind, design, alias, design?.palette ?? palettes[kind], armament)
  const [iron, steel, trim, cloth, rune] = design?.palette ?? palettes[kind]
  const workshop = forge(design?.surface)
  const { gem, rod, ring, plate, finish } = workshop
  const king = kind === 'king',
    stone = kind === 'golem',
    ghost = kind === 'wraith'
  const hood = kind === 'seer' || kind === 'ranger' || ghost
  const model = new T.Group()
  const body = joint(model, 'body')
  const chest = joint(body, 'chest', 0, 1.04, 0)
  const head = joint(chest, 'head', 0, 0.83, 0)
  const mantle = joint(chest, 'mantle', 0, 0.61, -0.1)
  if (stone || ghost || design?.effigy) {
    const build = stone ? buildGolem : ghost ? buildWraith : buildEffigy
    build(workshop, { body, chest, head, mantle }, design, { iron, steel, trim, cloth, rune })
    model.scale.setScalar(design?.scale ?? (king ? 1.75 : stone ? 1.37 : 1))
    finish()
    return model
  }
  const breadth = stone ? 0.46 : king ? 0.36 : 0.29
  const eyes = 0x10131b

  // Undercoat, culet and overlapping chevrons of the breastplate.
  gem(chest, iron, [0, 0.33, 0], [breadth, 0.42, 0.19])
  gem(chest, steel, [0, 0.49, 0.02], [breadth * 1.12, 0.24, 0.21])
  for (let i = 0; i < 3; i++) {
    const h = 0.2 + i * 0.14,
      w = breadth * (0.7 + i * 0.12)
    plate(
      chest,
      i === 2 ? steel : iron,
      [
        [-w, h + 0.13],
        [0, h + 0.08],
        [w, h + 0.13],
        [w * 0.73, h - 0.01],
        [0, h - 0.12],
        [-w * 0.73, h - 0.01],
      ],
      0.16 + i * 0.014,
      0.057,
    )
    for (const side of [-1, 1])
      rod(
        chest,
        trim,
        [0, h - 0.105, 0.205 + i * 0.014],
        [side * w * 0.83, h + 0.008, 0.193 + i * 0.014],
        0.012,
        0.008,
      )
  }
  gem(chest, trim, [0, 0.06, 0.015], [breadth * 0.89, 0.082, 0.2])
  plate(
    chest,
    rune,
    [
      [0, 0.59],
      [0.042, 0.52],
      [0, 0.45],
      [-0.042, 0.52],
    ],
    0.259,
    0.014,
    true,
  )
  // Draped folds and jagged hem; leave the arms and lead foot readable.
  if (!stone) {
    const panels = king || ghost ? 9 : 5
    for (let i = 0; i < panels; i++) {
      const u = (2 * i) / (panels - 1) - 1,
        x = u * breadth
      const hem =
        -(ghost ? 1.49 : king ? 1.47 : kind === 'ranger' ? 0.96 : 1.22) +
        Math.abs(u) * 0.17 +
        (i % 2) * 0.13
      plate(
        mantle,
        i % 2 ? cloth : iron,
        [
          [x - 0.09, 0],
          [x + 0.09, -0.025],
          [x * 1.82 + 0.1, hem + 0.08],
          [x * 1.85, hem - 0.13],
          [x * 1.82 - 0.1, hem + 0.05],
        ],
        -0.16 - 0.095 * (1 - u * u),
        -0.075,
      )
    }
  }
  for (const s of [-1, 1]) {
    const hip = joint(body, 'hip' + s, s * (stone ? 0.25 : 0.15), 0.99, 0)
    const knee = joint(hip, 'knee' + s, 0, -0.45, 0.015)
    if (!ghost) {
      gem(hip, iron, [0, -0.19, 0], [stone ? 0.23 : 0.115, 0.29, stone ? 0.2 : 0.13])
      gem(knee, steel, [0, -0.03, 0.055], [stone ? 0.21 : 0.12, 0.14, 0.14])
      rod(knee, iron, [0, -0.08, 0], [0, -0.43, 0.01], stone ? 0.19 : 0.117, stone ? 0.2 : 0.075)
      const ankle = joint(knee, 'ankle' + s, 0, -0.438, 0)
      gem(ankle, steel, [0, 0, 0.084], [stone ? 0.23 : 0.12, 0.115, stone ? 0.28 : 0.205])
      if (!stone) {
        // Greaves follow the shin; the three sole plates and toe straps follow the ankle.
        for (let i = 0; i < 3; i++) {
          const h = -0.18 - i * 0.095
          rod(
            knee,
            steel,
            [0, h - 0.075, 0],
            [0, h + 0.025, 0],
            0.105 - i * 0.006,
            0.127 - i * 0.006,
            false,
            10,
          )
          rod(
            knee,
            trim,
            [0, h + 0.018, 0],
            [0, h + 0.03, 0],
            0.127 - i * 0.006,
            0.128 - i * 0.006,
            false,
            10,
          )
          gem(knee, trim, [0, h, 0.113 - i * 0.006], [0.022, 0.029, 0.016])
        }
        for (const [height, width, depth, color] of [
          [-0.492, 0.219, 0.38, iron],
          [-0.464, 0.223, 0.388, trim],
          [-0.428, 0.208, 0.36, steel],
        ]) {
          workshop.add(
            ankle,
            new T.BoxGeometry(1, 1, 1),
            color,
            [0, height + 0.438, 0.09],
            [width, 0.046, depth],
          )
        }
        for (let i = 0; i < 3; i++)
          rod(
            ankle,
            trim,
            [-0.087, 0.065 - i * 0.015, 0.13 + i * 0.051],
            [0.087, 0.065 - i * 0.015, 0.13 + i * 0.051],
            0.011,
          )
      }
      rod(knee, trim, [0, -0.08, 0.147], [0, -0.33, 0.094], 0.021, 0.008)
    }
    const arm = joint(chest, 'arm' + s, s * (breadth + 0.07), 0.56, 0)
    const hand = joint(arm, 'hand' + s, 0, -0.35, 0.03)
    gem(arm, iron, [0, -0.16, 0], [stone ? 0.25 : 0.112, 0.235, stone ? 0.2 : 0.115])
    gem(
      arm,
      steel,
      [s * 0.025, -0.015, 0],
      [stone ? 0.31 : king ? 0.24 : 0.18, stone ? 0.23 : 0.14, stone ? 0.26 : 0.17],
    )
    if (kind === 'warden' || king || stone) {
      gem(
        arm,
        trim,
        [s * 0.038, -0.065, 0.005],
        [stone ? 0.3 : king ? 0.235 : 0.178, 0.065, stone ? 0.25 : 0.17],
      )
      rod(
        arm,
        steel,
        [s * 0.075, 0.06, 0],
        [s * (king ? 0.34 : 0.2), king ? 0.36 : 0.2, -0.045],
        stone ? 0.12 : 0.072,
        0,
      )
    }
    gem(hand, steel, [0, -0.12, 0], [stone ? 0.21 : 0.1, 0.19, stone ? 0.2 : 0.108])
    gem(
      hand,
      iron,
      [0, -0.27, 0.01],
      [stone ? 0.245 : 0.094, stone ? 0.22 : 0.105, stone ? 0.21 : 0.095],
    )
    const palm = joint(hand, 'grip' + s, 0, -0.26, 0.03)
    armament(workshop, palm, kind, s, design, [iron, steel, trim, cloth, rune])
    if (ghost) {
      for (let i = 0; i < 3; i++)
        rod(hand, steel, [(i - 1) * 0.044, -0.28, 0.04], [(i - 1) * 0.075, -0.51, 0.12], 0.023, 0)
    }
  }
  if (hood) {
    gem(head, cloth, [0, 0.105, -0.025], [0.224, 0.278, 0.193], null, 'textile')
    gem(head, eyes, [0, 0.075, 0.128], [0.147, 0.17, 0.068])
    for (const s of [-1, 1]) {
      plate(
        head,
        cloth,
        [
          [0, 0.31],
          [s * 0.205, 0.19],
          [s * 0.2, -0.15],
          [s * 0.125, -0.065],
          [s * 0.116, 0.13],
        ],
        0.155,
        0.045,
      )
      rod(head, trim, [0, 0.26, 0.175], [s * 0.139, 0.147, 0.198], 0.014, 0.011)
    }
    if (kind === 'ranger') {
      plate(
        head,
        cloth,
        [
          [-0.147, 0.047],
          [0.147, 0.047],
          [0.102, -0.11],
          [0, -0.16],
          [-0.102, -0.11],
        ],
        0.186,
        0.04,
      )
      for (let i = 0; i < 3; i++)
        rod(
          chest,
          trim,
          [0.11 + i * 0.065, 0.29, -0.15],
          [0.24 + i * 0.065, 0.89 + (i % 2) * 0.07, -0.24],
          0.017,
          0.022,
        )
    }
  } else {
    gem(head, steel, [0, 0.08, 0], [stone ? 0.275 : 0.19, stone ? 0.235 : 0.23, 0.16])
    plate(
      head,
      iron,
      [
        [-0.17, 0.16],
        [0.17, 0.16],
        [0.14, -0.04],
        [0, -0.15],
        [-0.14, -0.04],
      ],
      0.152,
      0.053,
    )
    if (!stone) rod(head, trim, [0, -0.11, 0.202], [0, 0.27, 0.146], 0.023, 0.014)
  }
  for (const s of [-1, 1]) {
    rod(head, rune, [s * 0.025, 0.085, 0.208], [s * 0.136, 0.112, 0.186], 0.018, 0.011, true)
    if (king || kind === 'warden')
      rod(
        head,
        trim,
        [s * 0.13, 0.18, -0.01],
        [s * (king ? 0.25 : 0.18), king ? 0.5 : 0.32, -0.05],
        0.066,
        0,
      )
  }
  if (king && !design?.replaceCrown) {
    ring(head, trim, [0, 0.15, -0.19], 0.406, 0.019)
    for (let i = 0; i < 11; i++) {
      const a = (i * Math.PI) / 10,
        x = Math.cos(a),
        y = Math.sin(a)
      rod(
        head,
        trim,
        [x * 0.395, 0.15 + y * 0.395, -0.19],
        [x * 0.47, 0.15 + y * 0.49, -0.19],
        0.027,
        0,
      )
    }
    rod(head, trim, [0, 0.21, 0.02], [0, 0.48, 0.02], 0.078, 0)
  }
  if (stone)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++)
        rod(
          chest,
          steel,
          [s * (0.16 + i * 0.1), 0.51, -0.13],
          [s * (0.19 + i * 0.19), 1.01 - i * 0.08, -0.22],
          0.14 - i * 0.02,
          0,
          false,
          5,
        )
      rod(chest, rune, [s * 0.06, 0.55, 0.24], [s * 0.25, 0.42, 0.2], 0.023, 0.011, true)
      rod(chest, rune, [s * 0.25, 0.42, 0.2], [s * 0.16, 0.29, 0.215], 0.016, 0.009, true)
    }
  if (ghost || kind === 'seer') {
    ring(head, trim, [0, 0.13, -0.17], ghost ? 0.32 : 0.275, 0.014)
    if (ghost)
      for (const s of [-1, 1])
        rod(head, steel, [s * 0.13, 0.21, -0.04], [s * 0.29, 0.47, -0.13], 0.05, 0)
  }
  if (!stone && !ghost)
    plate(
      chest,
      cloth,
      [
        [-0.12, 0.04],
        [0.12, 0.04],
        [0.095, -0.45],
        [0, -0.57],
        [-0.095, -0.45],
      ],
      0.154,
      0.032,
    )
  if (kind === 'warden') {
    // A swept horsehair crest and a clasped officer's sash.
    for (let i = 0; i < 6; i++) {
      const z = 0.08 - i * 0.052
      gem(
        head,
        i % 2 ? 0x782c36 : 0x592533,
        [0, 0.3 - i * i * 0.007, z],
        [0.045, 0.093, 0.09],
        [0.28, 0, 0],
      )
    }
    for (const side of [-1, 1]) {
      const arm = chest.getObjectByName('arm' + side)
      for (let i = 0; i < 3; i++)
        plate(
          arm,
          i % 2 ? trim : steel,
          [
            [-0.12, -0.03 - i * 0.048],
            [0.12, -0.03 - i * 0.048],
            [0.09, -0.12 - i * 0.048],
            [0, -0.17 - i * 0.048],
            [-0.09, -0.12 - i * 0.048],
          ],
          0.093,
          0.035,
        )
    }
    rod(chest, cloth, [0.21, 0.6, 0.192], [0.025, 0.345, 0.297], 0.041, 0.038)
    rod(chest, cloth, [0.025, 0.345, 0.297], [-0.2, 0.035, 0.2], 0.038, 0.038)
    ring(chest, trim, [0.13, 0.49, 0.269], 0.046, 0.011)
  }
  if (kind === 'seer') {
    // The outer robe opens in front; divergent hems expose the moving boots.
    for (let j = 0; j < 14; j++) {
      const a = ((j + 0.5) * Math.PI * 2) / 14,
        x = Math.sin(a),
        z = Math.cos(a)
      const panel = joint(chest, '', x * 0.2, 0.09, z * 0.12)
      panel.rotation.y = a
      const hem = -0.87 + 0.33 * Math.max(0, z) ** 4 + 0.05 * (j % 2)
      plate(
        panel,
        j % 2 ? cloth : 0x392444,
        [
          [-0.065, 0],
          [0.065, 0],
          [0.135, hem + 0.05],
          [0.06, hem - 0.08],
          [-0.135, hem],
        ],
        0,
        0.07,
      )
      panel.rotation.x = -0.25
      if (j % 3 === 0) rod(panel, trim, [0, -0.13, 0.055], [0.04, hem + 0.035, 0.045], 0.009, 0.006)
    }
    for (const side of [-1, 1]) {
      plate(
        chest,
        trim,
        [
          [side * 0.06, 0.63],
          [side * 0.3, 0.85],
          [side * 0.28, 0.57],
          [side * 0.11, 0.48],
        ],
        0.01,
        0.025,
      )
      plate(
        chest,
        cloth,
        [
          [side * 0.07, 0.63],
          [side * 0.27, 0.8],
          [side * 0.25, 0.55],
          [side * 0.12, 0.51],
        ],
        0.041,
        0.025,
      )
    }
  }
  if (kind === 'ranger') {
    // Asymmetric scarf, quiver with feathered arrows, and a recurved limb visible head-on.
    plate(
      chest,
      cloth,
      [
        [-0.32, 0.54],
        [-0.1, 0.7],
        [0.37, 0.6],
        [0.19, 0.42],
        [-0.1, 0.3],
      ],
      0.18,
      0.12,
    )
    rod(chest, 0x624331, [-0.2, 0.06, -0.19], [0.29, 0.73, -0.23], 0.091, 0.116)
    for (let i = 0; i < 3; i++) {
      const x = 0.22 + i * 0.062,
        y = 0.88 + (i % 2) * 0.07
      for (const side of [-1, 1])
        plate(
          chest,
          trim,
          [
            [x, y - 0.09],
            [x + side * 0.047, y + 0.015],
            [x + side * 0.038, y + 0.075],
            [x, y + 0.039],
          ],
          -0.23,
          0.012,
        )
    }
    for (let i = 0; i < 2; i++)
      gem(chest, 0x744e34, [-0.24 + i * 0.14, 0.025, 0.15], [0.069, 0.083, 0.061])
    const bow = chest.getObjectByName('grip1')
    bow.rotation.z = -0.38
    for (const side of [-1, 1]) {
      rod(bow, trim, [0.13, side * 0.29, 0.08], [0.24, side * 0.49, 0.05], 0.035, 0.018)
      rod(bow, steel, [0.24, side * 0.49, 0.05], [0.04, side * 0.57, -0.03], 0.022, 0.012)
    }
  }
  if (ghost) {
    // An empty rib cage and suspended iron fetters.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++)
        rod(
          chest,
          steel,
          [side * 0.245, 0.47 - i * 0.102, 0.13],
          [side * 0.055, 0.39 - i * 0.1, 0.224],
          0.027,
          0.008,
        )
      for (let i = 0; i < 7; i++)
        ring(
          mantle,
          i % 3 ? steel : rune,
          [side * (0.31 + 0.018 * i), -0.18 - i * 0.103, -0.04],
          0.062,
          0.009,
          [0, (i % 2) * 0.94, 0],
          i === 5,
        )
    }
  }
  if (stone) {
    for (const side of [-1, 1]) {
      const fist = chest.getObjectByName('hand' + side)
      for (let j = 0; j < 3; j++)
        gem(fist, steel, [(j - 1) * 0.12, -0.31, 0.14], [0.072, 0.14, 0.082], [0.22, 0, 0.07 * j])
      gem(chest, iron, [side * 0.29, 0.31, 0.065], [0.18, 0.225, 0.16], [0, 0.25, side * 0.43])
      plate(
        head,
        steel,
        [
          [side * 0.03, 0.15],
          [side * 0.23, 0.2],
          [side * 0.25, 0.065],
          [side * 0.09, 0.075],
        ],
        0.18,
        0.04,
      )
    }
  }
  if (king) {
    // An ermined, split royal mantle with pointed pauldrons and a chain of office.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const panel = joint(mantle, '', side * (0.05 + i * 0.065), -0.008, -0.09)
        panel.rotation.z = side * (0.08 + i * 0.055)
        plate(
          panel,
          i % 2 ? cloth : 0x742c37,
          [
            [-0.06, 0],
            [0.07, 0.01],
            [0.12, -1.13],
            [0.01, -1.52 + i * 0.1],
            [-0.13, -1.21],
          ],
          0,
          0.065,
        )
        rod(panel, trim, [side * 0.055, -0.07, 0.027], [side * 0.1, -1.13, 0.023], 0.013, 0.006)
      }
      for (let i = 0; i < 5; i++) {
        const x = side * (0.055 + i * 0.06)
        ring(chest, trim, [x, 0.44 + i * i * 0.009, 0.255 - i * 0.015], 0.035, 0.008, [
          0,
          side * 0.23,
          0,
        ])
      }
      const shoulder = chest.getObjectByName('arm' + side)
      for (let i = 0; i < 3; i++)
        rod(
          shoulder,
          steel,
          [side * 0.1, 0.02, -0.07 + i * 0.06],
          [side * (0.43 - i * 0.08), 0.25 + i * 0.05, -0.19 + i * 0.09],
          0.079,
          0,
        )
    }
    plate(
      chest,
      rune,
      [
        [0, 0.46],
        [0.043, 0.39],
        [0, 0.3],
        [-0.043, 0.39],
      ],
      0.255,
      0.035,
      true,
    )
  }
  finishRegalia(workshop, { chest, head, mantle, kind, breadth, iron, steel, trim, cloth, rune })
  if (design)
    design.dress({
      ...workshop,
      head,
      chest,
      mantle,
      left: chest.getObjectByName('grip-1'),
      right: chest.getObjectByName('grip1'),
      iron,
      steel,
      trim,
      cloth,
      rune,
    })
  model.scale.setScalar(design?.scale ?? (king ? 1.75 : stone ? 1.37 : 1))
  finish()
  return model
}
