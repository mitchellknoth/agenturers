import { Quaternion, Vector3 } from 'three'

// Torso turn, weight shift, gaze and gesture. Keep the supporting foot
// quiet and counter-rotate the head. The lineup uses unequipped copies.
const poses = {
  marshal: [-0.33, 0.034, 0.06, 'lapel'],
  ironwright: [0.33, -0.059, -0.096, 'brace'],
  pathfinder: [0.32, -0.094, 0.055, 'hip'],
  runekeeper: [-0.31, 0.1, -0.08, 'drape'],
  glasswing: [-0.2, -0.078, 0.092, 'drape'],
  watchtower: [-0.23, 0.056, 0.1, 'brace'],
  aegis: [0.35, 0.036, -0.06, 'lapel'],
  thorn: [-0.4, 0.071, 0.063, 'hip'],
  astrolabe: [-0.11, -0.057, -0.077, 'lapel'],
  oathkeeper: [0.29, -0.078, 0.04, 'drape'],
  goldveil: [0.25, 0.11, -0.061, 'hip'],
  augur: [-0.36, 0.086, 0.095, 'drape'],
  herald: [0.38, -0.054, 0.099, 'brace'],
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

export function rosterPose(bone, alias, angle, age) {
  const [yaw, lean, gaze, pose] = poses[alias] || poses.marshal
  const { body, chest, head, mantle } = bone
  const breath = Math.sin(age * 1.42)
  const look = Math.sin(age * 0.71 + 0.6)
  const support = Math.sign(lean)
  const broad = pose === 'brace'
  body.rotation.set(0, 0, 0)
  body.position.set(support * (0.045 + Math.abs(lean) * 0.2 + 0.006 * look),
    broad ? -0.013 : -0.003, 0)
  for (const s of [-1, 1]) {
    const loaded = s === support
    plant(bone, s, s * (loaded ? 0.023 : broad ? 0.087 : 0.043),
      loaded ? -0.036 : broad ? 0.066 : 0.093, loaded ? 0.065 : 0.21)
    bone['arm' + s].rotation.set(0.055 - 0.023 * breath, -0.16 * s, s * (0.19 + 0.018 * look))
    bone['hand' + s].rotation.set(-0.24 + 0.025 * breath, -0.52 * s, -0.085 * s)
  }
  chest.position.x = -support * 0.012
  chest.rotation.set(0.018 * breath, yaw + 0.018 * breath, lean * 0.71 + 0.01 * look)
  head.rotation.y = gaze - chest.rotation.y * 0.78 - Math.sin(angle) * 0.21 + 0.027 * look
  head.rotation.x = (pose === 'drape' ? 0.032 : -0.033) + 0.011 * breath
  head.rotation.z = -0.63 * chest.rotation.z + 0.01 * look
  mantle.rotation.y = -0.42 * yaw
  // Keep the lapel and collar visible. Each silhouette has one active hand
  // and a quieter answering shoulder.
  if (alias === 'marshal') {
    // Turn one shoulder away and open the other palm toward the company.
    chest.rotation.z -= 0.045
    bone.arm1.rotation.set(-0.19, 0.22, 0.31)
    bone.hand1.rotation.set(-1.52, -0.05, -0.58)
    bone.wrist1.rotation.set(-0.12, 0.23, -0.12)
    bone['arm-1'].rotation.set(0.14, 0.09, -0.20)
  } else if (pose === 'lapel') {
    bone.arm1.rotation.set(-0.12, 0.21, 0.34)
    bone.hand1.rotation.set(-1.41, -0.13, -0.77)
    bone['arm-1'].rotation.x = 0.12
    if (alias === 'aegis') bone['arm-1'].rotation.z = -0.25
    if (alias === 'astrolabe') bone['arm-1'].rotation.z = -0.33
  } else if (alias === 'ironwright') {
    // Flare the pocket-side elbow. The low fingers catch the waistband.
    bone['arm-1'].rotation.set(-0.077, 0.566, -0.953)
    bone['hand-1'].rotation.set(-2.161, 0.198, 1.271)
    bone.arm1.rotation.set(0.065, 0.16, 0.22)
    bone.hand1.rotation.set(-0.29, -0.30, -0.10)
  } else if (alias === 'pathfinder') {
    // The bare elbow opens around the jacket, with the gloved fingertips
    // resting across the front edge of the belt as the chest turns.
    bone.arm1.rotation.set(-0.988, 0.579, 1.063)
    bone.hand1.rotation.set(-0.869, -0.647, -2.211)
    bone['arm-1'].rotation.set(0.10, 0.09, -0.23)
    bone['hand-1'].rotation.set(-0.29, 0.36, 0.08)
  } else if (alias === 'runekeeper') {
    bone['arm-1'].rotation.set(0.11, 0.18, -0.23)
    bone['hand-1'].rotation.set(-0.27, 0.35, 0.07)
    bone.arm1.rotation.set(-0.08, -0.16, 0.32)
    bone.hand1.rotation.set(-0.31, -0.35, 0.22)
  } else if (broad) {
    bone['arm-1'].rotation.set(-0.19, -0.28, -0.36)
    bone['hand-1'].rotation.set(-1.08, 0.23, 0.55)
    bone.arm1.rotation.set(0.16, -0.11, 0.24)
    if (alias === 'watchtower') {
      // The front view used to see four fingertip ends in a row.
      bone['hand-1'].rotation.set(-0.94, 0.51, 0.68)
    }
  } else if (pose === 'hip') {
    // Turn the elbow out so the fingertips rest on the outside of the
    // hip. Goldveil puts her weight over that side and needs more room.
    bone.arm1.rotation.set(0.12, -0.13, alias === 'goldveil' ? 0.85 : 0.81)
    bone.hand1.rotation.set(-0.93, 0.1, -1.1)
    bone['arm-1'].rotation.z = -0.24
    if (alias === 'goldveil') bone.hand1.rotation.set(-0.88, -0.09, -1.03)
  } else {
    bone['arm-1'].rotation.set(-0.12, -0.27, -0.41)
    bone['hand-1'].rotation.set(-0.68, 0.81, 0.12)
    bone.arm1.rotation.set(0.06, 0.12, alias === 'augur' ? 0.32 : 0.23)
    bone.hand1.rotation.set(-0.45, -0.48, -0.23)
  }
}

// Leave room for the equipped weapon on the road. These offsets ease away
// with the action envelope so contact poses can use the full shoulder turn.
export function fieldCarriage(role, weight, chest, head, arms, hands) {
  const guardSide = role === 'ranger' ? 1 : -1
  const lead = guardSide === 1 ? 1 : 0
  chest.rotation.y += guardSide * 0.13 * weight
  head.rotation.y -= guardSide * 0.10 * weight
  arms[lead].rotation.z += guardSide * (role === 'seer' ? 0.26 : 0.18) * weight
  hands[lead].rotation.x -= (role === 'warden' ? 0.37 : role === 'seer' ? 0.51 : 0.19) * weight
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
