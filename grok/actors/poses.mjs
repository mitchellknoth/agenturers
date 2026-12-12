// Torso turn, weight shift, gaze and gesture. Keep the supporting foot
// quiet and counter-rotate the head. The lineup uses unequipped copies.
const poses = {
  marshal: [-0.22, 0.034, 0.06, 'lapel'],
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

export function rosterPose(bone, alias, angle, age) {
  const [yaw, lean, gaze, pose] = poses[alias] || poses.marshal
  const { chest, head, mantle } = bone
  const breath = Math.sin(age * 1.8)
  const look = Math.sin(age * 1.17)
  chest.rotation.y = yaw + 0.021 * breath
  chest.rotation.z = lean + 0.014 * look
  head.rotation.y = gaze - chest.rotation.y * 0.85 - Math.sin(angle) * 0.21 + 0.035 * look
  head.rotation.x = (pose === 'drape' ? 0.065 : -0.027) + 0.02 * breath
  head.rotation.z = (pose === 'hip' ? 0.052 : -0.013) - 0.49 * lean - 0.016 * look
  mantle.rotation.y -= 0.42 * yaw
  // Set these explicitly each sample, including frames with a zero delta.
  for (const s of [-1, 1]) {
    const planted = s * lean > 0
    bone['hip' + s].rotation.z = s * (planted ? 0.043 : pose === 'brace' ? 0.23 : 0.125)
    const ankle = bone['ankle' + s]
    ankle.rotation.z = -bone['hip' + s].rotation.z
    ankle.rotation.y = s * (planted ? 0.16 : 0.37)
    bone['arm' + s].rotation.set(0.025 - 0.035 * breath, -0.13 * s, s * (0.125 + 0.017 * look))
    bone['hand' + s].rotation.set(-0.27 + 0.021 * breath, -0.88 * s, -0.026 * s)
  }
  if (pose === 'lapel') {
    bone.arm1.rotation.set(-0.31, 0.07, 0.21)
    bone.hand1.rotation.set(-2.02, -0.09, -0.72)
  } else if (pose === 'brace') {
    bone['arm-1'].rotation.set(-0.18, -0.24, -0.17)
    bone['hand-1'].rotation.set(-0.86, 0.4, 0.43)
    bone.arm1.rotation.x = 0.23
  } else if (pose === 'hip') {
    bone.arm1.rotation.set(0.08, -0.21, 0.55)
    bone.hand1.rotation.set(-0.61, 0.02, -1.13)
  } else {
    bone['arm-1'].rotation.set(-0.05, -0.12, -0.31)
    bone['hand-1'].rotation.set(-0.44, 0.68, 0.14)
    bone.arm1.rotation.set(-0.25, 0.06, 0.1)
    bone.hand1.rotation.set(-0.79, -0.52, -0.56)
  }
}
