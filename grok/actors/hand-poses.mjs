import { Vector3 } from 'three'
import { mergeAttributes } from 'three/addons/utils/BufferGeometryUtils.js'

// Sockets are local to each authored prop. Match them to the space between
// thumb and fingers. The floating codex and crystal use the open hand.
const anchors = {
  ironwright: [-0.13, -0.035, 0.08],
  oathkeeper: [-0.08, 0.015, 0.09],
  pathfinder: [-0.025, -0.035, 0.092],
  astrolabe: [-0.069, 0, 0.045],
  augur: [0, -0.121, 0.08],
  goldveil: [0, -0.042, 0.1],
  herald: [0.015, -0.026, 0.06],
}
function socket(role, key, side) {
  if (side === 1) {
    if (role === 'ranger') return [0.04, 0, 0.12]
    if (role === 'warden') return [0, 0, key === 'aegis' ? -0.018 : 0.014]
    return null
  }
  if (key === 'runekeeper' || key === 'glasswing') return null
  if (anchors[key]) return anchors[key]
  if (role === 'warden') return [-0.06, 0, 0.11]
  if (role === 'ranger') return [0, -0.031, 0.08]
  return [0, 0, 0]
}
export function setHandProp({ rod }, grip, role, key, side, ink, gold) {
  const pivot = socket(role, key, side)
  if (!pivot) return false
  const [x, y, z] = pivot
  // Some ornaments used to end at the hand. Give them a short leather
  // wrap and matching ferrules so there is something under the fingers.
  if (side === 1 && role === 'warden') {
    rod(grip, ink, [x, y - 0.078, z], [x, y + 0.078, z], 0.035)
    for (const sign of [-1, 1]) {
      const h = y + sign * 0.076
      rod(grip, gold, [x, h, z], [x, h, z + 0.18], 0.017)
    }
  } else if (side === -1 && ((role === 'ranger' && key !== 'pathfinder') || key === 'augur')) {
    rod(grip, ink, [x, y - 0.093, z], [x, y + 0.078, z], 0.036)
    for (const h of [y - 0.099, y + 0.056]) rod(grip, gold, [x, h, z], [x, h + 0.018, z], 0.043)
  }
  if (side === -1) {
    if (key === 'astrolabe') grip.rotation.x = -0.08
    if (key === 'ironwright') grip.rotation.z = -0.33
    if (key === 'pathfinder') grip.rotation.set(-0.09, 0, -0.28)
  }
  grip.position
    .fromArray(pivot)
    .multiply(grip.scale)
    .applyQuaternion(grip.quaternion)
    .negate()
    .add(new Vector3(0, -0.294, 0.055))
  return true
}

// Pitch oppositely to the elbow bend. Yaw the broad faces out from the
// body and let attack poses take control as the travel weight fades.
export function carryProps([left, right], role, pilot, held, free, drive, step) {
  if (held) {
    const wide = pilot === 'ironwright' || pilot === 'augur'
    const pitch = role === 'ranger' ? 0.35 : pilot === 'augur' ? 0.645 : 0.51
    const bank = role === 'ranger' ? 0.26 : wide ? 0.65 : 0.48
    left.rotation.set(
      pitch * free + (0.51 - 0.27 * step) * drive,
      (wide ? -0.42 : -0.15) * free,
      bank * free,
    )
  } else left.rotation.set(0, -0.84 * free, 0.15 * free)
  const swing = (0.47 + 0.19 * step) * drive
  if (role === 'warden') right.rotation.set(0.1 * free + swing, 1.12 * free, 0)
  if (role === 'ranger') right.rotation.set(0.18 * free + swing, 0, -0.44 * free)
}

// The wrist keeps the same cross section as the open hand. Lower down,
// roll the palm out toward the knuckles and leave room for a curled thumb.
const rings = [
  [-0.202, 0.029, 0.029, 0, 0],
  [-0.23, 0.026, 0.023, 0, 0],
  [-0.248, 0.029, 0.024, 0.003, 0.004],
  [-0.264, 0.028, 0.026, 0.011, 0.009],
  [-0.285, 0.024, 0.026, 0.016, 0.013],
  [-0.306, 0.023, 0.026, 0.018, 0.016],
  [-0.321, 0.02, 0.024, 0.02, 0.018],
  [-0.332, 0.013, 0.017, 0.021, 0.019],
  [-0.335, 0, 0, 0.022, 0.019],
]
export function palmShape(side) {
  return (u, v) => {
    const [y, w, d, x, z] = rings[Math.round(v * (rings.length - 1))]
    const a = u * 2 * Math.PI
    return [side * x + w * Math.sin(a), y, z + d * Math.cos(a)]
  }
}
export function curl(side, index) {
  if (index === 4)
    return [
      [-side * 0.012, -0.252, 0.004],
      [-side * 0.026, -0.258, 0.021],
      [-side * 0.033, -0.265, 0.043],
      [-side * 0.031, -0.275, 0.062],
      [-side * 0.013, -0.286, 0.084],
    ]
  const y = -0.266 - 0.0187 * index
  const k = 1 - index * 0.043
  return [
    [side * 0.029, y, 0.019],
    [side * 0.036 * k, y - 0.002, 0.049],
    [side * 0.021 * k, y - 0.004, 0.081],
    [side * -0.011 * k, y - 0.004, 0.087],
    [side * -0.03 * k, y - 0.002, 0.07],
    [side * -0.028 * k, y + 0.002, 0.048],
  ]
}

// One extra shape on the original mesh. All rigid trims in the batch
// keep their usual positions and normals. Clones share the vertex buffers.
export function bakeHand(merged, pieces) {
  if (!pieces.some((g) => g.userData.fold)) return
  for (const attr of ['position', 'normal']) {
    const folded = mergeAttributes(pieces.map((g) => (g.userData.fold ?? g).attributes[attr]))
    folded.name = 'closed'
    merged.morphAttributes[attr] = [folded]
  }
}
