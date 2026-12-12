import * as T from 'three'
import { bakeFringe } from './face-paint.mjs'
import { forge, joint } from './forge.mjs'
import { greave, sleeve, waist } from './vestments.mjs'
import { livery } from './livery.mjs'
import { portrait } from './portrait.mjs'

const tau = Math.PI * 2
const dark = 0x222130
// Each ring is [height, half width, half depth, sagittal offset].
function section(w, bone, color, rings) {
  w.shell(
    bone,
    color,
    16,
    rings.length - 1,
    (u, v) => {
      const [y, x, z, d = 0] = rings[Math.round(v * (rings.length - 1))]
      return [x * Math.sin(u * tau), y, z * Math.cos(u * tau) + d]
    },
    true,
  )
}

function legs(w, body, side, style) {
  const { gold, ink, slim } = style
  const hip = joint(body, 'hip' + side, side * (slim ? 0.086 : 0.095), 0.99, 0)
  const knee = joint(hip, 'knee' + side, 0, -0.45, 0.015)
  const ankle = joint(knee, 'ankle' + side, 0, -0.438, 0)
  const high = slim ? 0x453c50 : ink
  section(w, hip, high, [
    [0.066, 0.068, 0.081],
    [0.005, 0.096, 0.106],
    [-0.088, 0.095, 0.1],
    [-0.21, 0.082, 0.086],
    [-0.345, 0.057, 0.062],
    [-0.437, 0.048, 0.052, 0.01],
    [-0.477, 0.043, 0.038, 0.01],
  ])
  section(w, hip, dark, [
    [-0.203, 0.088, 0.093],
    [-0.239, 0.083, 0.089],
    [-0.29, 0.073, 0.078],
    [-0.45, 0.052, 0.052, 0.014],
  ])
  section(w, hip, gold, [
    [-0.216, 0.088, 0.093],
    [-0.221, 0.088, 0.093],
  ])
  section(w, knee, dark, [
    [0.044, 0.045, 0.05],
    [-0.01, 0.054, 0.059],
    [-0.116, 0.063, 0.063, -0.014],
    [-0.19, 0.061, 0.057, -0.02],
    [-0.342, 0.039, 0.045, -0.012],
    [-0.442, 0.039, 0.041, 0],
  ])
  greave(knee, side, style)
  section(w, ankle, dark, [
    [0.069, 0.039, 0.042],
    [0.012, 0.045, 0.055],
    [-0.039, 0.049, 0.1, 0.046],
    [-0.084, 0.052, 0.13, 0.071],
    [-0.101, 0.054, 0.132, 0.071],
  ])
  section(w, ankle, ink, [
    [-0.096, 0.055, 0.134, 0.071],
    [-0.115, 0.055, 0.134, 0.071],
  ])
  w.rod(ankle, gold, [-0.042, -0.038, 0.098], [0.042, -0.038, 0.098], 0.006)
}

function glove(w, hand, side, { skin, slim, gold }) {
  const leather = 0x352e3d
  section(w, hand, leather, [
    [-0.17, 0.031, 0.036],
    [-0.236, 0.029, 0.027],
    [-0.251, 0.031, 0.026],
    [-0.276, 0.038, 0.023],
    [-0.3, 0.037, 0.018, 0.005],
    [-0.312, 0.032, 0.014, 0.007],
  ])
  section(w, hand, gold, [
    [-0.235, 0.032, 0.028],
    [-0.241, 0.032, 0.028],
  ])
  // Stagger the knuckles and curl the outer fingers into the palm.
  for (let j = 0; j < 4; j++) {
    const x = side * (j - 1.5) * 0.017
    const length = [0.072, 0.078, 0.066, 0.048][j]
    const curl = (slim ? 0.013 : 0.026) + j * 0.006
    const knuckle = [x, -0.298 + 0.001 * j, 0.005]
    const mid = [x * 1.19, -0.298 - length * 0.53, 0.005 + 0.35 * curl]
    const tip = [x * 1.25, -0.298 - length * 0.89, 0.005 + curl]
    const last = [x * 1.21, tip[1] - 0.006 + 0.002 * j, tip[2] + 0.011]
    const tone = slim ? skin : leather
    w.rod(hand, tone, knuckle, mid, 0.0096, 0.0083, 'textile')
    w.rod(hand, tone, mid, tip, 0.0086, 0.0068, 'textile')
    w.rod(hand, tone, tip, last, 0.007, 0.004, 'textile')
  }
  const joint = [-side * 0.043, -0.29, 0.03]
  w.rod(hand, leather, [-side * 0.021, -0.265, 0.009], joint, 0.016, 0.012, 'textile')
  w.rod(hand, slim ? skin : leather, joint, [-side * 0.035, -0.312, 0.052], 0.012, 0.007, 'textile')
}

const cuts = [
  'marshal',
  'ironwright',
  'pathfinder',
  'runekeeper',
  'glasswing',
  'watchtower',
  'aegis',
  'thorn',
  'astrolabe',
  'oathkeeper',
  'goldveil',
  'augur',
  'herald',
]
export function buildAdventurer(kind, design, alias, palette, equip) {
  const w = forge({ metalness: 0.32, roughness: 0.42, illustrated: true })
  const key = design ? alias.trim().toLowerCase() : null
  const order = cuts.indexOf(key),
    artist = kind === 'seer',
    scout = kind === 'ranger'
  const slim = artist || (scout && key !== 'herald') || key === 'oathkeeper' || key === 'aegis'
  const model = new T.Group(),
    body = joint(model, 'body')
  const chest = joint(body, 'chest', 0, 0.99, 0)
  const head = joint(chest, 'head', 0, slim ? 0.691 : 0.719, 0.023)
  const mantle = joint(chest, 'mantle', 0, 0.509, -0.105)
  head.scale.setScalar(slim ? 0.533 : 0.54)
  const [base, , gold, cloth, glow] = palette
  const ink = new T.Color(base).lerp(new T.Color(0x110f1f), 0.52).getHex()
  const accent =
    [
      0x9c273c, 0x3c4757, 0x536253, 0x695793, 0xdaf5f1, 0x345379, 0x3b766e, 0x952d50, 0x2c5a87,
      0xf2e6da, 0xdaab65, 0x7f374f, 0xa53640,
    ][order] ?? cloth
  const skin = portrait(w, head, kind, key, glow)
  // Warm reflected light below the jaw keeps the chin legible during turns.
  section(
    w,
    chest,
    (_u, v) =>
      new T.Color(skin)
        .multiply(new T.Color(1, 0.92 - 0.27 * v, 0.9 - 0.18 * v))
        .multiplyScalar(1.01 - 0.36 * v)
        .getHex(),
    [
      [0.497, 0.084, 0.063],
      [0.558, 0.048, 0.048],
      [0.615, 0.044, 0.048, 0.004],
      [0.704, 0.055, 0.064, 0.013],
    ],
  )
  const style = { skin, slim, artist, scout, order, ink, gold, cloth, glow, accent }
  livery(w, chest, mantle, style)
  const hands = []
  for (const side of [-1, 1]) {
    legs(w, body, side, style)
    const arm = joint(chest, 'arm' + side, side * (slim ? 0.172 : 0.193), slim ? 0.48 : 0.506, 0)
    const hand = joint(arm, 'hand' + side, 0, -0.309, 0.008)
    sleeve(w, arm, hand, side, style)
    glove(w, hand, side, style)
    const grip = joint(hand, 'grip' + side, 0, -0.31, 0.036)
    grip.scale.setScalar(0.76)
    hands.push(grip)
    equip(w, grip, kind, side, design, palette)
  }
  design?.dress?.({
    ...w,
    left: hands[0],
    right: hands[1],
    iron: ink,
    steel: palette[1],
    trim: gold,
    cloth,
    rune: glow,
  })
  w.finish()
  waist(chest, style)
  bakeFringe(head)
  return model
}
