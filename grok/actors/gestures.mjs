// Applied to the freshly sampled roster pose after perform(). The elbow
// leads the wrist. No local time or vowel-driven hand movement.
export function gesture(bone, pilot, acting) {
  const { beat = 0, listen, smile = 0, brow = 0, side = 0 } = acting
  const lift = beat * (2 - beat)
  const finish = beat * beat
  const weight = listen ? 0.2 : 1
  bone.chest.rotation.y += side * lift * 0.046 * weight
  bone.chest.rotation.z -= side * finish * 0.039 * weight
  if (pilot === 'glasswing') {
    bone['arm-1'].rotation.x -= 0.54 + 0.12 * lift * weight
    bone['arm-1'].rotation.z += 0.09 + 0.07 * lift * weight
    bone['hand-1'].rotation.x += 0.28
    bone['wrist-1'].rotation.z -= 0.17 * finish * weight
  }
  if (pilot === 'pathfinder') {
    // Keep the far elbow down when the listener is on the right.
    if (side > 0) {
      bone.arm1.rotation.set(0.212, -0.19, 0.26)
      bone.hand1.rotation.set(-0.36, -0.43, -0.051)
      bone.wrist1.rotation.set(0.15, -0.18, 0.044)
    }
    bone['arm-1'].rotation.z -= 0.13
    bone['arm-1'].rotation.x -= 0.24
  }
  if (pilot === 'ironwright' && listen && side < 0) {
    bone['arm-1'].rotation.set(0.346, 1.032, -1.397)
    bone['hand-1'].rotation.x = -2.148
    bone['wrist-1'].rotation.set(0.195, -0.367, -0.345)
  }
  if (pilot === 'augur' && side > 0) bone.arm1.rotation.set(-0.164, 0.12, 0.207)
  // The lowered forelock sweeps the returning sleeve between accents.
  if (pilot === 'runekeeper' && !listen) bone.arm1.rotation.z += side ? 0.24 - 0.12 * lift : 0.24
  // A downward glance otherwise takes this lock through the shoulder braid.
  if (pilot === 'goldveil') {
    bone.tresses.rotation.x -= side ? 0.09 : 0.19
    // Lower the inside elbow below the answering hand in the two-shot.
    if (side > 0) {
      bone.arm1.rotation.set(-0.35, -0.35, 0.12)
      bone.hand1.rotation.set(-0.4, -0.43, -0.08)
      bone.wrist1.rotation.set(0.12, 0.15, -0.1)
    }
  }
  if (listen || !beat) return

  if (pilot === 'marshal') {
    bone.arm1.rotation.x -= (0.97 + 0.05 * smile) * lift
    bone.arm1.rotation.y -= 0.31 * lift
    bone.arm1.rotation.z -= 0.25 * lift
    bone.hand1.rotation.x += 0.29 * lift
    bone.hand1.rotation.z += 0.18 * lift
    bone.wrist1.rotation.x += (0.54 - 0.16 * brow) * finish
    bone.wrist1.rotation.y += 0.15 * finish
  } else if (pilot === 'ironwright') {
    bone.arm1.rotation.x -= 0.9 * lift
    bone.hand1.rotation.x -= 1.1 * lift
    bone.hand1.rotation.z -= 0.3 * lift
    bone.wrist1.rotation.y -= 0.32 * finish
  } else if (pilot === 'pathfinder') {
    bone['arm-1'].rotation.x -= 0.77 * lift
    bone['hand-1'].rotation.x -= 1.48 * lift
    bone['hand-1'].rotation.z += 0.36 * lift
    bone['wrist-1'].rotation.z += 0.2 * finish
  } else if (pilot === 'runekeeper') {
    bone.arm1.rotation.x -= 0.92 * lift
    bone.hand1.rotation.x -= 0.44 * lift
    bone.arm1.rotation.z += 0.14 * lift
    bone.wrist1.rotation.z -= 0.27 * finish
  }
}
