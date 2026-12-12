import { Quaternion, Vector3 } from 'three'

// Torso turn, weight shift, gaze, gesture and relative height. Keep the supporting foot
// quiet and counter-rotate the head. The lineup uses unequipped copies.
const poses = {
  marshal: [-0.33, 0.034, 0.06, 'lapel', 1.014],
  ironwright: [0.33, -0.059, -0.096, 'brace', 0.99],
  pathfinder: [0.32, -0.094, 0.055, 'hip', 0.95],
  runekeeper: [-0.31, 0.1, -0.08, 'drape', 0.996],
  glasswing: [-0.2, -0.078, 0.092, 'drape', 0.936],
  watchtower: [-0.23, 0.056, 0.1, 'brace', 1.017],
  aegis: [0.35, 0.036, -0.06, 'lapel', 0.992],
  thorn: [-0.4, 0.071, 0.063, 'hip', 0.977],
  astrolabe: [-0.11, -0.057, -0.077, 'lapel', 1],
  oathkeeper: [0.29, -0.078, 0.04, 'drape', 0.959],
  goldveil: [0.25, 0.11, -0.061, 'hip', 0.977],
  augur: [-0.36, 0.086, 0.095, 'drape', 0.959],
  herald: [0.38, -0.054, 0.099, 'brace', 1.006],
}

const thigh = Math.hypot(0.45, 0.015)
const shin = 0.438
const kneeOffset = Math.atan2(0.015, 0.45)
const up = new Vector3(0, 1, 0)
const inverseHip = new Quaternion()
const toe = new Quaternion()

// Solve in the plane through hip and boot. Rolling that plane about Z
// transfers the pelvis sideways without lifting the free heel.
function plant(bone, side, offsetX, offsetZ, toeOut) {
  const hip = bone['hip' + side], knee = bone['knee' + side], ankle = bone['ankle' + side]
  const drop = hip.position.y + bone.body.position.y - 0.115
  const lateral = offsetX - bone.body.position.x
  const length = Math.hypot(drop, lateral)
  const cosine = (length * length + offsetZ * offsetZ - thigh * thigh - shin * shin) / (2 * thigh * shin)
  const bend = Math.acos(Math.max(-1, Math.min(1, cosine)))
  const pitch = kneeOffset - Math.atan2(offsetZ, length) -
    Math.atan2(shin * Math.sin(bend), thigh + shin * Math.cos(bend))
  hip.rotation.set(pitch, 0, Math.atan2(lateral, drop), 'ZXY')
  knee.rotation.set(bend - kneeOffset, 0, 0)
  inverseHip.copy(hip.quaternion).invert()
  toe.setFromAxisAngle(up, side * toeOut)
  ankle.quaternion.copy(knee.quaternion).invert().multiply(inverseHip).multiply(toe)
}

// Let each companion play to the captain. Stature belongs to the pilot,
// while the chin, head tilt and line of sight depend on the seat.
const glances = [
  [-0.014, -0.05, -0.055],
  [0.055, 0.072, -0.079],
  [-0.07, -0.056, 0.119],
  [0.105, -0.094, 0.101],
]
const neutral = [0, 0, 0]

export function rosterPose(bone, alias, angle, age, seat) {
  const [turn, lean, gaze, pose, stature] = poses[alias] || poses.marshal
  const gathered = seat != null
  let yaw = turn
  if (gathered) {
    if (alias === 'goldveil') yaw = seat > 1 ? -0.24 : 0.046
    if (alias === 'thorn') yaw = -0.58
  }
  const [nod, glance, tilt] = glances[seat] || neutral
  const { body, chest, head, mantle } = bone
  const breath = Math.sin(age * 1.42)
  const look = Math.sin(age * 0.71 + 0.6)
  const support = Math.sign(lean)
  const broad = pose === 'brace'
  body.rotation.set(0, 0, 0)
  const shift = gathered ? 0 : 0.045
  body.position.set(support * (shift + Math.abs(lean) * 0.2 + 0.006 * look),
    broad ? -0.013 : -0.003, 0)
  // Counterbalance the raised elbow before solving either boot.
  if (gathered && (alias === 'thorn' || (alias === 'pathfinder' && seat === 0)))
    body.position.x -= alias === 'thorn' ? 0.016 : 0.029
  // Balance the heavier sleeves across the four-person line. Apply the
  // shift before solving the legs so neither foot follows the shoulder.
  if (gathered) {
    if (alias === 'watchtower' && seat === 1) body.position.x -= 0.019
    if (alias === 'ironwright' && seat === 1) body.position.x -= 0.014
    if (alias === 'astrolabe') body.position.x += 0.015
    if (alias === 'augur' && seat === 2) body.position.x += 0.014
  }
  for (const s of [-1, 1]) {
    const loaded = s === support
    plant(bone, s, s * (loaded ? 0.023 : broad ? 0.087 : 0.043),
      loaded ? -0.036 : broad ? 0.066 : 0.093, loaded ? 0.065 : 0.21)
    bone['arm' + s].rotation.set(0.055 - 0.023 * breath, -0.16 * s, s * (0.19 + 0.018 * look))
    bone['hand' + s].rotation.set(-0.24 + 0.025 * breath, -0.52 * s, -0.085 * s)
  }
  chest.position.x = -support * 0.012
  chest.rotation.set(0.018 * breath, yaw + 0.018 * breath, lean * 0.71 + 0.01 * look)
  const focus = gaze - chest.rotation.y * 0.78 - Math.sin(angle) * 0.21 + 0.027 * look
  head.rotation.y = Math.max(-0.74, Math.min(0.74, focus + glance))
  head.rotation.x = nod + (pose === 'drape' ? 0.032 : -0.033) + 0.011 * breath
  head.rotation.z = tilt - 0.63 * chest.rotation.z + 0.01 * look
  mantle.rotation.y = -0.42 * yaw
  if (seat === 1 || seat === 3) {
    // Lay the outer trains toward the company. Ease back to vertical
    // around the profile so the hem does not flare outward in reverse.
    mantle.rotation.z = (seat === 1 ? 1 : -1) * 0.155 * Math.max(0, Math.cos(angle))
  }
  // Keep the lapel and collar visible. Each silhouette has one active hand
  // and a quieter answering shoulder.
  if (alias === 'marshal') {
    // Turn one shoulder away and open the other palm toward the company.
    chest.rotation.z -= 0.045
    bone.arm1.rotation.set(-0.19, 0.22, gathered ? 0.257 : 0.31)
    bone.hand1.rotation.set(-1.52, -0.05, -0.58)
    bone.wrist1.rotation.set(-0.12, 0.23, -0.12)
    bone['arm-1'].rotation.set(0.14, 0.09, gathered ? -0.26 : -0.20)
  } else if (pose === 'lapel') {
    bone.arm1.rotation.set(-0.12, 0.21, 0.34)
    bone.hand1.rotation.set(-1.41, -0.13, -0.77)
    bone['arm-1'].rotation.x = 0.12
    if (alias === 'aegis') bone['arm-1'].rotation.z = -0.25
    if (alias === 'astrolabe') {
      if (gathered) {
        bone['arm-1'].rotation.set(-0.385, 0.134, -0.104)
        bone['hand-1'].rotation.set(-0.176, 0.29, 0.118)
      } else bone['arm-1'].rotation.z = -0.305
    }
  } else if (alias === 'ironwright') {
    // Flare the pocket-side elbow. The low fingers catch the waistband.
    // Fold the elbow toward camera around the shoulder-to-cuff line
    // when there is another pilot to this side. Counter-turn the wrist
    // to keep exactly the same grip on the belt.
    if (gathered && seat !== 1) {
      bone['arm-1'].rotation.set(0.346, 1.032, -1.397)
      bone['wrist-1'].rotation.set(0.195, -0.367, -0.345)
    } else bone['arm-1'].rotation.set(-0.077, 0.566, -0.953)
    bone['hand-1'].rotation.set(gathered ? -2.148 : -2.161, 0.198, 1.271)
    bone.arm1.rotation.set(0.065, 0.16, 0.22)
    bone.hand1.rotation.set(-0.29, -0.30, -0.10)
  } else if (alias === 'pathfinder' && seat > 0) {
    // The geared shoulder leads on the trail. In the second rank,
    // draw the bare arm behind the belt so the next pilot has room.
    bone.arm1.rotation.set(0.212, -0.19, 0.26)
    bone.hand1.rotation.set(-0.36, -0.43, -0.051)
    bone.wrist1.rotation.set(0.15, -0.18, 0.044)
    bone['arm-1'].rotation.set(-0.047, 0.14, -0.236)
    bone['hand-1'].rotation.set(-0.21, 0.44, 0.088)
    head.rotation.z -= 0.032
    head.rotation.x += 0.059
  } else if (alias === 'pathfinder') {
    // The bare elbow opens around the jacket, with the gloved fingertips
    // resting across the front edge of the belt as the chest turns.
    bone.arm1.rotation.set(-0.988, 0.579, 1.063)
    bone.hand1.rotation.set(-0.869, -0.647, -2.211)
    bone['arm-1'].rotation.set(0.10, 0.09, gathered ? -0.252 : -0.23)
    bone['hand-1'].rotation.set(-0.29, 0.36, 0.08)
  } else if (alias === 'runekeeper') {
    bone['arm-1'].rotation.set(0.11, 0.18, gathered ? -0.252 : -0.23)
    bone['hand-1'].rotation.set(-0.27, 0.35, 0.07)
    bone.arm1.rotation.set(-0.08, -0.16, gathered ? 0.206 : 0.32)
    bone.hand1.rotation.set(-0.31, -0.35, gathered ? -0.023 : 0.22)
  } else if (broad) {
    bone['arm-1'].rotation.set(-0.19, -0.28, gathered ? -0.189 : -0.36)
    bone['hand-1'].rotation.set(-1.08, 0.23, 0.55)
    // Leave room for the swinging coat when returning from profile.
    const clearance = alias === 'herald' ? 0.25 : 0.22
    bone.arm1.rotation.set(0.16, -0.11, gathered ? clearance : 0.24)
    if (alias === 'watchtower') {
      // Ease the folded sleeve toward the chest for the scout's elbow,
      // but keep the opposite wrist clear of the coat in profile.
      if (gathered) {
        bone.arm1.rotation.z = 0.209
        bone['arm-1'].rotation.z = -0.147
      }
      bone['hand-1'].rotation.set(-0.94, 0.51, 0.68)
    }
  } else if (alias === 'goldveil' && gathered) {
    // Lean in to listen. Keep the far hand behind the hip and let the
    // forward wrist follow the long placket instead of echoing the scout.
    head.rotation.x += seat === 0 ? 0.025 : 0.078
    head.rotation.y += seat === 1 ? 0.094 : seat === 0 ? 0 : -0.165
    head.rotation.z += seat === 1 ? -0.039 : 0.036
    chest.rotation.z -= 0.038
    bone.arm1.rotation.set(-0.20, -0.12, 0.165)
    bone.hand1.rotation.set(-0.21, -0.43, -0.086)
    bone.wrist1.rotation.set(0.19, 0.26, -0.13)
    bone['arm-1'].rotation.set(0.27, 0.17, -0.237)
    bone['hand-1'].rotation.set(-0.225, 0.11, 0.056)
  } else if (alias === 'goldveil') {
    bone.arm1.rotation.set(-0.171, 0.088, 0.85)
    bone.hand1.rotation.set(0.52, -0.043, -1.564)
    bone.wrist1.rotation.set(0.047, 0.002, -0.105)
    bone['arm-1'].rotation.z = -0.24
  } else if (alias === 'thorn') {
    bone.arm1.rotation.set(-0.123, 0.272, 0.691)
    bone.hand1.rotation.set(-0.03, 0.101, -1.425)
    bone.wrist1.rotation.set(0.042, 0.003, -0.183)
    bone['arm-1'].rotation.z = gathered ? -0.27 : -0.24
  } else if (alias === 'glasswing') {
    // Fold the forearm up toward the collar, clear of the captain's belt.
    if (gathered) {
      bone['arm-1'].rotation.set(-0.192, 0.509, -0.30)
      bone['hand-1'].rotation.set(-1.825, -1.913, 0.153)
    } else {
      bone['arm-1'].rotation.set(-0.132, 0.649, -0.26)
      bone['hand-1'].rotation.set(-2.025, -1.853, 0.233)
    }
    bone['wrist-1'].rotation.set(0.686, 0.117, 0.361)
    bone.arm1.rotation.set(gathered ? -0.083 : 0.06, 0.12, 0.23)
    bone.hand1.rotation.set(-0.42, -0.41, -0.22)
  } else if (alias === 'augur') {
    bone['arm-1'].rotation.set(-0.29, 0.229, -0.348)
    bone['hand-1'].rotation.set(-0.119, 0.735, 0.635)
    bone['wrist-1'].rotation.set(-0.007, 0.013, -0.156)
    bone.arm1.rotation.set(gathered ? -0.164 : 0.06, 0.12, gathered ? 0.207 : 0.32)
    bone.hand1.rotation.set(-0.45, -0.48, -0.23)
  } else {
    if (gathered) {
      bone['arm-1'].rotation.set(0.34, 0.09, -0.208)
      bone['hand-1'].rotation.set(-0.26, 0.38, 0.061)
    } else {
      bone['arm-1'].rotation.set(-0.12, -0.27, -0.41)
      bone['hand-1'].rotation.set(-0.68, 0.81, 0.12)
    }
    bone.arm1.rotation.set(0.06, 0.12, gathered ? 0.26 : 0.23)
    bone.hand1.rotation.set(-0.45, -0.48, -0.23)
  }
  return seat == null ? 1 : stature
}

// Leave room for the equipped weapon on the road. These offsets ease away
// with the action envelope so contact poses can use the full shoulder turn.
export function fieldCarriage(role, weight, chest, head, arms, hands, relaxed = 0) {
  const guardSide = role === 'ranger' ? 1 : -1
  const lead = guardSide === 1 ? 1 : 0
  chest.rotation.y += guardSide * 0.13 * weight
  head.rotation.y -= guardSide * 0.10 * weight
  arms[lead].rotation.z += guardSide * (role === 'seer' ? 0.26 : 0.18) * weight
  const bend = role === 'warden' ? 0.37 : role === 'seer' ? 0.51 - 0.35 * relaxed : 0.19
  hands[lead].rotation.x -= bend * weight
  arms[1 - lead].rotation.x += 0.09 * weight
}

// Layer a quiet guard over the equipped carriage. The torso shows a flank;
// the eyes still follow the target as the elbows rise with the breath.
export function battleCarriage(role, weight, breath, chest, head, arms, hands) {
  const ranger = role === 'ranger', warden = role === 'warden'
  const twist = ranger ? 0.34 : warden ? -0.23 : -0.18
  chest.rotation.y += twist * weight
  head.rotation.y -= twist * weight
  chest.rotation.x += (warden ? 0.095 : 0.042) * weight
  head.rotation.x -= 0.055 * weight
  const rise = 0.034 * breath
  if (warden) {
    // Present the shield and keep the weapon elbow low, ready to sweep.
    arms[1].rotation.x -= (0.62 + rise) * weight
    hands[1].rotation.x -= 0.43 * weight
    arms[0].rotation.z -= 0.14 * weight
    hands[0].rotation.x -= (0.39 - rise) * weight
  } else if (ranger) {
    // Carry the bow forward, with the drawing elbow leaving the rib cage.
    arms[1].rotation.x -= (0.86 + rise) * weight
    arms[0].rotation.z -= 0.30 * weight
    hands[0].rotation.x -= 0.76 * weight
  } else {
    // A low, open casting palm balances the lifted focus.
    arms[0].rotation.x -= (0.39 + rise) * weight
    hands[0].rotation.x -= 0.32 * weight
    arms[1].rotation.z += 0.36 * weight
    hands[1].rotation.x -= (0.64 - rise) * weight
  }
}
