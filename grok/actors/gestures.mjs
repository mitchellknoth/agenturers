// Use the director's single acknowledgement and held expression, never
// the speaker's syllables. Sample after rosterPose so holds cannot drift.
export function listenToPartner(bone, cue) {
  const { side, beat, lower, turn, smile, brow } = cue
  // Give the authored look away (the ford, the berry confession) priority.
  const facing = Math.min(1, Math.max(0, (turn * side - 0.09) / 0.11))
  if (!facing) return cue
  const warm = Math.max(0, smile - 0.15) * facing
  const quiet = lower * brow * facing
  const attention = facing * (1 - lower)

  // Eyes engage first. The shoulder follows the nod into a smile, or
  // rolls forward and slightly away as the listener lowers their eyes.
  const lean = 0.023 * beat * facing + 0.13 * warm * warm - 0.066 * quiet
  bone.chest.rotation.z -= side * lean
  bone.chest.rotation.x += 0.11 * quiet + 0.02 * warm
  bone.chest.rotation.y += side * (0.048 * warm - 0.12 * quiet)
  bone.head.rotation.z += side * (0.79 * lean + 0.26 * quiet)
  bone.head.rotation.y += side * (0.044 * attention - 0.065 * warm)
  bone.head.rotation.x -= 0.052 * warm

  // Keep the smile open enough to see the point of focus. Never edit
  // the shot's shared mark or borrow a speaking mouth.
  return {
    ...cue,
    wide: cue.wide + 0.39 * warm,
    gaze: cue.gaze + side * (attention * (0.005 - 0.009 * beat) - 0.035 * quiet),
    lower: lower + 0.3 * quiet - 0.14 * attention * (1 - beat),
  }
}

// Arm side, followed by XYZ Euler angles in radians for the shoulder,
// forearm, and wrist on the portrait rig. Blend from the current idle.
const signs = {
  herald: [-1, -1.723, 0.309, -1.789, -2.524, 1.26, -0.095, 0.256, 0.288, 0.478],
  oathkeeper: [-1, -0.6, 0.628, -0.218, -2.153, 0.81, -0.019, -0.48, -0.142, 0.315],
  astrolabe: [1, -0.965, 0.202, 0.695, -1.997, 0.004, -0.075, 0.013, 0.045, -0.18],
}

function reach(bone, angles, { raise, curl }) {
  const arm = angles[0]
  function pose(name, at, k) {
    const r = bone[name + arm].rotation
    r.set(r.x + (angles[at] - r.x) * k, r.y + (angles[at + 1] - r.y) * k, r.z + (angles[at + 2] - r.z) * k)
  }
  pose('arm', 1, raise)
  pose('hand', 4, curl)
  pose('wrist', 7, curl)
}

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
  if (acting.rescue) {
    if (pilot === 'runekeeper' || pilot === 'glasswing' || pilot === 'goldveil') {
      // Turn the long locks away from the muzzle. Runekeeper's inside
      // curl falls farther forward when braced against a partner.
      bone.tresses.rotation.y += acting.rescue * 0.21
      if (pilot === 'runekeeper' && side) bone.tresses.rotation.x += 0.11
    }
    // Open the elbows around the puppy as it springs up. The long
    // gesturing arc of a normal line would go straight through its head.
    for (const s of [-1, 1]) {
      const near = s === acting.rescue
      bone['arm' + s].rotation.set(near ? 0.16 : 0.235, -s * 0.13,
        s * (0.32 + (near ? 0.17 : 0.24) * lift))
      bone['hand' + s].rotation.set(near ? -0.4 : -0.37 - 0.28 * lift, -s * 0.38, -s * 0.09)
      bone['wrist' + s].rotation.set(0.14, -s * 0.12, s * 0.11 * finish)
    }
    return
  }
  if (acting.raise !== undefined && signs[pilot]) return reach(bone, signs[pilot], acting)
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
