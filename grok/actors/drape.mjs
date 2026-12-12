// Bake two relative bends into the existing rigid batches. Pins, costume
// fittings and the upper collar have zero displacement. Matching trim and
// fabric use the same local coordinates, including along duplicated seams.
import { BufferAttribute, MathUtils } from 'three'

export function bakeDrape(bone, merged, sources) {
  const hair = bone === 'tresses'
  if (!hair && !sources.some((g) => g.userData.flexible)) return
  const count = merged.attributes.position.count
  const side = new Int16Array(count * 3),
    trail = new Int16Array(count * 3)
  let offset = 0
  for (const g of sources) {
    const p = g.attributes.position
    if (hair || g.userData.flexible)
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i)
        const length = hair ? 0.6 : bone === 'chest' ? 0.78 : 1.04
        const t = MathUtils.clamp(((hair ? 0.13 : 0.02) - y) / length, 0, 1)
        const w = 32767 * t * t,
          at = (offset + i) * 3
        // Bias the front skirt out around the thigh as it streams backward.
        const front = bone === 'chest' ? MathUtils.smoothstep(z, -0.09, 0.16) : 0
        side[at] = w * (hair ? 0.2 : 0.39)
        side[at + 2] = w * x * 0.22
        trail[at] = w * x * (0.24 + 0.64 * front)
        trail[at + 1] = w * (hair ? 0.08 : 0.17)
        trail[at + 2] = -w * (hair ? 0.25 : 0.45) * (1 - 0.82 * front)
      }
    offset += p.count
  }
  merged.morphTargetsRelative = true
  merged.morphAttributes.position = [
    new BufferAttribute(side, 3, true),
    new BufferAttribute(trail, 3, true),
  ]
  merged.morphAttributes.position[0].name = 'drapeSide'
  merged.morphAttributes.position[1].name = 'drapeTrail'
}

// Closed-form damped spring with a fixed target over one sample. Angular
// impulses respond to the shortest turn even across the -π / π boundary.
function spring(damping, frequency) {
  let speed = 0
  return {
    value: 0,
    advance(target, dt, impulse = 0) {
      if (dt > 0.24) {
        this.value = target
        speed = 0
        return
      }
      const gap = this.value - target,
        v = speed + impulse
      const c = Math.cos(frequency * dt),
        s = Math.sin(frequency * dt),
        decay = Math.exp(-damping * dt)
      this.value = target + decay * (gap * c + ((v + damping * gap) * s) / frequency)
      speed =
        decay *
        (v * c -
          ((damping * v + (damping * damping + frequency * frequency) * gap) * s) / frequency)
    },
  }
}

export function secondaryMotion(rig) {
  const hair = [],
    fabric = [],
    scarf = []
  rig.traverse((mesh) => {
    // Gloves and other pose shapes have their own animation drivers.
    if (mesh.morphTargetDictionary?.drapeSide === 0 && mesh.morphTargetDictionary.drapeTrail === 1)
      (mesh.parent.name === 'tresses' ? hair : mesh.parent.name === 'mantle' ? scarf : fabric).push(
        mesh.morphTargetInfluences,
      )
  })
  const locks = spring(7, 11),
    ends = spring(5.8, 8),
    waist = spring(5.8, 8),
    hairLift = spring(8, 12),
    hemLift = spring(5.4, 9),
    scarfSwing = spring(4.8, 7.2),
    scarfLift = spring(5, 7.7)
  let lastHeading, lastWaist
  return {
    update(dt, heading, sway, drive, waistHeading = heading) {
      if (!dt) {
        if (lastHeading !== undefined) {
          lastHeading = heading
          lastWaist = waistHeading
        }
        return
      }
      const delta = heading - (lastHeading ?? heading)
      const beltDelta = waistHeading - (lastWaist ?? waistHeading)
      lastHeading = heading
      lastWaist = waistHeading
      const turn = MathUtils.clamp(Math.atan2(Math.sin(delta), Math.cos(delta)), -1.8, 1.8)
      // Rearward fibers initially swing toward local +X as the rig turns right.
      locks.advance(sway * 0.72, dt, 8.6 * turn)
      ends.advance(sway, dt, 12.8 * turn)
      const beltTurn = Math.atan2(Math.sin(beltDelta), Math.cos(beltDelta))
      waist.advance(sway, dt, 12.8 * MathUtils.clamp(beltTurn, -1.8, 1.8))
      hairLift.advance(drive, dt)
      hemLift.advance(drive, dt)
      // The loose shoulder streamers follow the coat, then overtake it
      // slightly as the body brakes or the striking arm comes back.
      scarfSwing.advance(0.68 * ends.value + 0.32 * sway, dt, 9.5 * turn)
      scarfLift.advance(0.62 * hemLift.value + 0.38 * drive, dt)
      for (const weights of scarf) {
        weights[0] = MathUtils.clamp(scarfSwing.value, -1, 1)
        weights[1] = MathUtils.clamp(scarfLift.value, -0.35, 1.2)
      }
      for (const weights of hair) {
        weights[0] = MathUtils.clamp(locks.value, -1, 1)
        weights[1] = MathUtils.clamp(hairLift.value, -0.35, 1.2)
      }
      for (const weights of fabric) {
        weights[0] = MathUtils.clamp(waist.value, -1, 1)
        weights[1] = MathUtils.clamp(hemLift.value, -0.35, 1.2)
      }
    },
    get hairSwing() {
      return locks.value
    },
    get clothSwing() {
      return ends.value
    },
  }
}
