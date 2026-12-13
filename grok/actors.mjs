import * as T from 'three'
import { buildModel, kinds, runeColor, trimColor } from './actors/models.mjs'
import { guardianFor } from './actors/guardians.mjs'
import { battleCarriage, fieldCarriage, rosterPose } from './actors/poses.mjs'
import { pilotFor } from './actors/pilots.mjs'
import { sweepStep, actStrike, reactToHit, yieldAtKnees } from './actors/acting.mjs'
import { technique, timing } from './actors/combat.mjs'
import { animateSigil, buildSigil, isSigil } from './actors/sigils.mjs'
import { carryProps } from './actors/hand-poses.mjs'
import { bindCostume, waistTurn } from './actors/waist-rig.mjs'
import { bindHair } from './actors/hair-fall.mjs'
import { secondaryMotion } from './actors/drape.mjs'
import { moveGolemHeart } from './actors/golems.mjs'
import { express, perform, portraitExpression } from './actors/expressions.mjs'
import { gesture, listenToPartner } from './actors/gestures.mjs'
import { battleFace, catchWeight, counterPose } from './actors/battle-acting.mjs'
import { buildEffects } from './actors/effects.mjs'

const library = new Map()
const duration = { strike: 0.58, mark: 0.88, guard: 1.04, rest: 1.13 }
const clamp = T.MathUtils.clamp
const thigh = Math.hypot(0.45, 0.015)
const kneeOffset = Math.atan2(0.015, 0.45)
const shin = 0.438

// Feet at local zero, forward +Z. Only the caller moves/turns root.
export function createActor(kind, alias, id) {
  if (!kinds.includes(kind)) throw new RangeError('Unknown actor kind')
  const guardian = guardianFor(kind, id)
  const design = guardian ?? pilotFor(kind, alias)
  const key = design ?? kind
  let entry = library.get(key)
  if (!entry) {
    const template = buildModel(kind, design, alias)
    // Measure before adding combat FX. Include the floating idle offset and
    // room for the moving headdress above the standing silhouette.
    const idleClearance = guardian?.idleClearance ?? (kind === 'wraith' ? 0.25 : 0.16)
    // Measure horizontal reach before particles are installed. Keep an
    // allowance for swaying wings and gauntlets as the guardian faces a seat.
    const box = guardian && new T.Box3().setFromObject(template, true)
    const height = box && Math.ceil((box.max.y + idleClearance) * 10) / 10
    const reach = box && Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) + 0.32
    buildEffects(template, design?.palette[4] ?? runeColor(kind))
    entry = { template, height, reach, sigils: new Map(), users: 0 }
    library.set(key, entry)
  }
  entry.users++
  const root = new T.Group()
  root.name = kind
  const rig = entry.template.clone(true)
  root.add(rig)
  const bone = {}
  rig.traverse((part) => {
    if (part.name) bone[part.name] = part
  })
  const { body, chest, head, mantle, slash, ward, seal, ascent, sparks } = bone
  const combatPose = bone.facePaint ? {} : null
  let acting
  if (bone.facePaint) {
    // Copies share a material, while each rig has its own blink phase.
    bone.facePaint.onBeforeRender = function () {
      const { openLid, vowel, feeling, lowerGaze } = this.material.uniforms
      openLid.value = bone.lashes.scale.y
      lowerGaze.value = acting?.lower ?? 0
      this.material.uniforms.fluster.value = acting?.fluster ?? 0
      this.material.uniforms.riverLight.value = acting?.glint ?? 0
      if (acting) {
        vowel.value.set(acting.open, acting.round, acting.teeth, acting.tongue)
        feeling.value.set(acting.smile, acting.brow, acting.wide, acting.gaze)
      } else {
        vowel.value.set(0, 0, 0, -1)
        feeling.value.set(0, 0, 0, 0)
      }
      this.material.uniformsNeedUpdate = true
    }
  }
  const arms = [bone['arm-1'], bone.arm1],
    hands = [bone['hand-1'], bone.hand1]
  const wrists = [bone['wrist-1'], bone.wrist1]
  const gloves = wrists.map((wrist) =>
    wrist?.children.find((mesh) => mesh.morphTargetDictionary?.closed !== undefined),
  )
  function closeHands(value) {
    for (const glove of gloves)
      if (glove) glove.morphTargetInfluences[glove.morphTargetDictionary.closed] = value
  }
  function relaxHands() {
    closeHands(0)
    for (const wrist of wrists) wrist?.rotation.set(0, 0, 0)
  }
  const hips = [bone['hip-1'], bone.hip1],
    knees = [bone['knee-1'], bone.knee1]
  const floating = kind === 'wraith'
  let attackStyle = null
  let actionLength = 0
  let age = Math.random() * 4,
    gait = 0,
    stride = 0,
    run = 0,
    action = '',
    elapsed = 0
  let impactStyle,
    hurt = 1,
    level = 2,
    death = -1,
    moveTime = 0,
    disposed = false

  const canEquip = ['warden', 'ranger', 'seer'].includes(kind)
  const sweep = bone.looseHair?.morphTargetDictionary?.bracerSweep
  const hairRig = bindHair(bone)
  const costume = canEquip ? bindCostume(chest, hips) : undefined
  const drape = canEquip && secondaryMotion(rig)
  const knee = canEquip && new T.Vector3()
  const toChest = canEquip && new T.Quaternion()
  let equipped = null,
    badge,
    motif
  function setSigil(type) {
    if (disposed || !canEquip || type === equipped || (type !== null && !isSigil(type))) return
    badge?.removeFromParent()
    equipped = type
    badge = motif = undefined
    if (type === null) return
    if (!entry.sigils.has(type)) {
      const trim = design?.palette[2] ?? trimColor(kind)
      entry.sigils.set(type, buildSigil(type, trim))
    }
    badge = entry.sigils.get(type).clone(true)
    motif = badge.getObjectByName('sigil-motif')
    mantle.add(badge)
    animateSigil(motif, type, age, 0)
  }

  function play(next, delivered) {
    if (disposed || death >= 0) return
    if (next === 'die') {
      death = 0
      action = ''
      level = 2
      hurt = 1
    } else if (next === 'move') moveTime = 0.32
    else if (next === 'hit') {
      hurt = 0
      impactStyle = delivered
    } else if (next === 'level') level = 0
    else if (Object.hasOwn(duration, next)) {
      action = next
      attackStyle = technique(kind, next)
      const profile = attackStyle && timing(attackStyle)
      actionLength = profile ? profile.windup + profile.travel + profile.recover : duration[next]
      elapsed = 0
    }
  }
  let posedForRoster = false
  function update(dt, moving = false, distance, inBattle = false, span = 0) {
    if (disposed || death >= 0.82 || !Number.isFinite(dt) || dt < 0) return
    acting = undefined
    if (posedForRoster) {
      root.scale.setScalar(1)
      for (let i = 0; i < 2; i++) {
        hips[i].rotation.set(0, 0, 0, 'XYZ')
        bone['ankle' + (i ? 1 : -1)].rotation.set(0, 0, 0)
        hands[i].rotation.set(0, 0, 0)
      }
      posedForRoster = false
    }
    age += dt
    if (guardian && death < 0) guardian.animate(bone.guardianMotif, age, bone.guardianMirror)
    moveTime = Math.max(0, moveTime - dt)
    stride = T.MathUtils.damp(stride, (moving || moveTime > 0) && death < 0 ? 1 : 0, 9, dt)
    const sprint = distance > 0 && dt > 0 ? T.MathUtils.smoothstep(distance / dt, 3.25, 12) : 0
    run = T.MathUtils.damp(run, moving ? sprint : 0, 12, dt)
    const stepReach = 0.32 + 0.1 * sprint
    const localSpeed = Number.isFinite(distance) && dt > 0 ? distance / (rig.scale.x * dt) : 0
    const cadence = Math.min((Math.PI * localSpeed) / (2 * stepReach), 21)
    gait += Number.isFinite(distance) ? cadence * dt : dt * 15.95 * stride
    hurt += dt
    level += dt
    elapsed += dt
    if (death >= 0) death += dt
    if (action && elapsed >= actionLength) action = ''
    const p = action ? elapsed / actionLength : 0
    const pulse = Math.sin(p * Math.PI)
    const attack = !!action && !!attackStyle
    const style = attack && attackStyle
    const profile = attack && timing(style)
    const stepIn =
      style === 'sweep' && inBattle && span > 0 ? sweepStep(elapsed, profile, span) : null
    rig.position.set(0, stepIn?.rise ?? 0, stepIn?.distance ?? 0)
    const draw = attack
      ? T.MathUtils.smoothstep(elapsed, 0, profile.windup) *
        (1 - T.MathUtils.smoothstep(elapsed, profile.windup, profile.windup + 0.12))
      : 0
    const ease = T.MathUtils.smoothstep
    const cut = attack
      ? ease(elapsed, profile.windup - 0.05, profile.windup + 0.1) *
        (1 - ease(elapsed, profile.windup + profile.travel * 0.7, actionLength))
      : 0
    const wind = attack ? Math.sin(Math.PI * clamp(p / 0.45, 0, 1)) : 0
    const guard = action === 'guard' ? ease(p, 0, 0.21) * (1 - ease(p, 0.78, 1)) : 0
    const casting = style === 'spell' || style === 'brand'
    if (sweep !== undefined) {
      // Gather the locks before either arm crosses the chest, then let
      // them drop as both hands settle.
      const gather = casting ? ease(p, 0, 0.22) * (1 - ease(p, 0.78, 1)) : 0
      bone.looseHair.morphTargetInfluences[sweep] = Math.max(guard, gather)
    }
    const cast = casting ? pulse : 0
    const rest = action === 'rest' ? ease(p, 0, 0.36) * (1 - ease(p, 0.57, 1)) : 0
    const recoil =
      hurt < 0.36 ? (0.58 + 0.42 * ease(hurt, 0, 0.055)) * (1 - ease(hurt, 0.055, 0.36)) : 0
    const fall = clamp(death / 0.82, 0, 1)
    const easeFall = fall * fall * (3 - 2 * fall)
    const step = Math.sin(gait)
    const breathe = Math.sin(age * 2.05)
    const ready = canEquip && inBattle && death < 0 ? 1 - stride : 0
    body.position.set(
      0,
      (floating ? 0.09 + 0.085 * Math.sin(age * 2.6) : 0.012 * (1 + breathe)) +
        stride * Math.abs(Math.cos(gait)) * 0.048 -
        0.25 * rest -
        0.32 * easeFall,
      0,
    )
    body.rotation.set(-0.06 * stride + 0.15 * cut - 0.22 * recoil, 0, -1.39 * easeFall)
    // Lift the pelvis as it turns onto its side so the fallen shoulder rests on the floor.
    body.position.y += 0.68 * easeFall
    chest.position.z =
      (style === 'sweep' || style === 'rend' ? 0.19 * cut - 0.1 * wind : 0) - 0.1 * recoil
    chest.rotation.set(
      0.024 * breathe + 0.16 * rest + 0.17 * sprint,
      0.1 * step * stride + 0.62 * wind - 0.78 * cut,
      0.045 * step * stride,
    )
    head.rotation.set(
      0.028 * breathe - 0.095 * cast + 0.28 * rest,
      -chest.rotation.y * 0.55,
      0.03 * Math.sin(age),
    )
    mantle.rotation.set(0.045 + 0.075 * stride + 0.06 * breathe, 0, -chest.rotation.z * 0.7)
    if (bone.faultHeart && dt > 0 && death < 0) moveGolemHeart(bone.faultHeart, dt, draw, cut, guard, recoil)
    if (floating && dt > 0 && death < 0) {
      const wake = bone.spiritWake
      const twist = -0.36 * chest.rotation.y + 0.054 * Math.sin(age * 1.8)
      wake.rotation.y = T.MathUtils.damp(wake.rotation.y, twist, 6, dt)
      const lift = 0.12 * stride + 0.15 * cut - 0.13 * recoil
      wake.rotation.x = T.MathUtils.damp(wake.rotation.x, lift, 4, dt)
    }
    for (let i = 0; i < 2; i++) {
      const sign = i ? 1 : -1,
        leg = step * sign * stride
      hips[i].rotation.x = -leg * 0.68 - 0.57 * rest
      knees[i].rotation.x = Math.max(0, -leg) * 0.75 + rest * 0.87
      // The tracing arm has its own shoulder arc below. Adding the full
      // two-arm cast sends the hand behind the head at the launch frame.
      const lift = style === 'brand' && i === 0 ? 0 : 1.26 * cast
      arms[i].rotation.set(
        (canEquip ? -leg : leg) * 0.54 - 0.12 - 0.87 * guard - lift,
        0,
        sign * (0.13 + 0.07 * breathe + 0.34 * cast),
      )
      hands[i].rotation.x = -0.2 - 0.16 * Math.max(0, -leg) - 0.89 * guard - 0.41 * cast
    }
    const reacting = canEquip && inBattle && hurt < 0.38
    const weight = reacting ? catchWeight(hurt) : 0
    const sink = canEquip ? 0.102 * weight : floating ? 0 : yieldAtKnees(impactStyle, hurt)
    if (!floating && death < 0) {
      const driving = style === 'sweep' || style === 'rend'
      let transfer = 0.055 * cut
      if (driving) transfer = 0.29 * cut - 0.1 * draw
      if (style === 'flight') transfer = 0.03 * cut - 0.095 * draw
      if (style === 'spell') transfer = 0.145 * cut - 0.09 * draw
      const shift = transfer - 0.13 * recoil - 0.068 * guard
      body.position.z = shift
      body.rotation.x = 0
      const crouch =
        0.045 +
        0.055 * stride +
        0.085 * draw +
        0.034 * sprint +
        0.18 * rest +
        0.12 * guard +
        0.055 * recoil +
        sink
      // Extend the settled pilot stance. Fade back to the combat and stride
      // height before loading a planted leg into a lunge or a full step.
      const upright = canEquip ? 0.042 * (1 - stride) *
        (1 - Math.max(draw, cut, rest, guard, recoil)) : 0
      const passingRise = canEquip ? 0.027 * stride * (1 - step * step) * (1 - sprint) : 0
      body.position.y = upright + passingRise - crouch + 0.022 * Math.abs(Math.cos(gait)) * stride
      // Keep the stagger through the whole turn. The leg solve handles the
      // breathing pelvis and the action transfer above these planted boots.
      const brace = kind === 'seer' ? 0.038 : 0.067
      body.position.y -= ready * (brace + 0.006 * breathe + (driving ? 0.03 * cut : 0))
      if (stepIn) body.position.y -= stepIn.sink
      for (let i = 0; i < 2; i++) {
        const phase = gait + i * Math.PI
        let reach = (2 / Math.PI) * Math.asin(Math.sin(phase)) * stepReach * stride
        let lift = Math.max(0, Math.cos(phase)) ** 2 * 0.15 * stride
        if (sprint > 0) {
          // At hunt speed, shorten ground contact and allow an airborne phase.
          // The leg travels backwards at the root's forward speed during stance.
          const stance = Math.min(Math.PI, (2 * stepReach * cadence) / localSpeed)
          const cycle = T.MathUtils.euclideanModulo(phase - Math.PI + stance / 2, 2 * Math.PI)
          if (cycle < stance) {
            reach = stepReach * (1 - (2 * cycle) / stance)
            lift = 0
          } else {
            const swing = (cycle - stance) / (2 * Math.PI - stance)
            reach = stepReach * (2 * T.MathUtils.smoothstep(swing, 0, 1) - 1)
            lift = (0.15 + 0.13 * sprint) * Math.sin(Math.PI * swing)
          }
        }
        const lead = kind === 'ranger' ? 1 : 0
        reach += ready * (i === lead ? 1 : -1) * (kind === 'seer' ? 0.105 : 0.17)
        reach -= shift
        if (i === 0 && driving && !moving) {
          // The leading foot lifts into a short advance and again on its return.
          const motion = stepIn?.fraction ?? cut
          reach += 0.24 * motion
          lift += 0.065 * Math.sin(Math.PI * motion)
        }
        if (stepIn) {
          // Lead with the knee on the way out, reverse the tuck on the way back.
          const { launch: out, returnArc: back } = stepIn
          reach += i === 0 ? 0.12 * out - 0.08 * back : -0.08 * out + 0.18 * back
          lift += i === 0 ? 0.117 * out + 0.063 * back : 0.085 * out + 0.104 * back
        }
        const down = 0.99 + body.position.y - 0.115 - lift
        const bend = Math.acos(
          clamp(
            (down * down + reach * reach - thigh * thigh - shin * shin) / (2 * thigh * shin),
            -1,
            1,
          ),
        )
        hips[i].rotation.x =
          kneeOffset -
          Math.atan2(reach, down) -
          Math.atan2(shin * Math.sin(bend), thigh + shin * Math.cos(bend))
        knees[i].rotation.x = bend - kneeOffset
        bone['ankle' + (i ? 1 : -1)].rotation.x = -hips[i].rotation.x - knees[i].rotation.x
      }
    } else if (!floating) {
      bone['ankle-1'].rotation.x = bone.ankle1.rotation.x = 0
    }
    bone.nock.visible = style === 'flight' && elapsed < profile.windup
    if (style === 'flight') {
      arms[1].rotation.x -= 1.45 * pulse
      arms[1].rotation.z -= 0.48 * draw
      arms[0].rotation.x -= 1.35 * draw
      arms[0].rotation.z += 0.6 * draw
      hands[0].rotation.x -= 1.1 * draw
      chest.rotation.y = 0.48 * draw - 0.2 * cut
    } else if (style === 'brand') {
      // Trace the outer seal with one arm; stamp it forward on release.
      arms[0].rotation.x -= (1.35 * draw + 1.6 * cut) / Math.max(1, draw + cut)
      arms[0].rotation.z -= 0.9 * draw - 0.18 * cut - 0.09 * cast
      arms[1].rotation.x -= 0.64 * draw
      chest.rotation.y = 0.41 * draw - 0.49 * cut
    } else if (style === 'spell') {
      arms[0].rotation.z -= 0.58 * draw
      arms[1].rotation.z += 0.58 * draw
      hands[1].rotation.x -= 0.7 * draw
      chest.rotation.y = 0.17 * draw - 0.28 * cut
    } else if (attack) {
      arms[0].rotation.x -= 1.67 * draw + 1.12 * cut
      arms[0].rotation.z -= 0.92 * draw - 0.62 * cut
      hands[0].rotation.x -= 0.48 * wind
      if (style === 'rend') {
        // Loom before the downstroke. The lighter Wraith dives through it,
        // while the stone and crowned rigs settle over their planted legs.
        arms[1].rotation.x -= 1.78 * draw + 0.65 * cut
        chest.rotation.x += -0.25 * draw + 0.47 * cut
        head.rotation.x += -0.22 * draw + 0.16 * cut
        if (floating) {
          body.position.y += 0.35 * draw - 0.16 * cut
          body.position.z += -0.14 * draw + 0.43 * cut
        }
      }
    }
    if (style === 'sweep' || style === 'flight' || style === 'spell')
      actStrike(style, elapsed, profile, chest, head, arms, hands)
    if (recoil && !canEquip) reactToHit(kind, impactStyle, hurt, recoil, body, chest, head, arms)
    if (kind === 'king') {
      // Gather the long hem as the knees bend. Counter the torso roll
      // so it clears the terrace on both the hit and the reply.
      mantle.scale.y = 0.985 - 0.146 * draw - 0.149 * recoil - 0.52 * sink
      mantle.rotation.x += (0.22 - 0.88 * chest.rotation.x) * recoil
      mantle.rotation.z -= chest.rotation.z * 0.78
    }
    chest.rotation.x += 0.24 * rest + 0.24 * guard - 0.34 * recoil
    head.rotation.x -= 0.17 * guard + 0.19 * recoil
    arms[1].rotation.x -= 0.86 * guard + 0.48 * rest
    hands[1].rotation.x -= 0.61 * guard
    arms[0].rotation.z -= 0.5 * rest
    arms[1].rotation.z += 0.5 * rest
    const renewal = bone.renewal
    renewal.visible = rest > 0.015
    if (renewal.visible) {
      renewal.position.y = 0.08 + p * 1.02
      renewal.rotation.y = 3.4 * p
      renewal.scale.setScalar(Math.sin(Math.PI * p) ** 0.7)
    }
    slash.visible = (style === 'sweep' || style === 'rend') && elapsed >= profile.windup && p < 0.93
    if (slash.visible) {
      const t = (p - 0.23) / 0.7
      if (style === 'sweep') {
        bone['grip-1'].getWorldPosition(slash.position)
        slash.parent.worldToLocal(slash.position)
      }
      slash.rotation.set(-0.71, 0.31, 1.22 - t * 3.2)
      slash.scale.setScalar((style === 'sweep' ? 0.68 : 1) * (0.36 + 0.74 * Math.sin(Math.PI * t)))
    }
    ward.visible = guard > 0.05
    if (ward.visible) {
      ward.scale.setScalar(0.3 + guard * 0.81)
      ward.rotation.set(-0.18 - 0.16 * recoil, 0.24 * (1 - guard), 0.08 * Math.sin(p * 6))
      ward.position.z = 0.51 + 0.24 * guard - 0.14 * recoil
    }
    seal.visible = cast > 0.05
    if (seal.visible) {
      seal.rotation.set(-0.18, 0.24, p * 3.8)
      seal.scale.setScalar(0.22 + cast)
    }
    if (canEquip) {
      const free = 1 - Math.max(draw, cut, wind, pulse, guard, rest, recoil, easeFall)
      // Let the open palm fall below the split sleeve when the focus
      // is stowed. Use the full elbow bend in combat and on a sprint.
      const splitCuff = pilot === 'glasswing' || pilot === 'astrolabe'
      const relaxed = splitCuff && !bone['grip-1'].visible ? 1 - run : 0
      fieldCarriage(kind, free * (1 - 0.6 * stride), chest, head, arms, hands, relaxed)
      // Breathing draws the elbows toward the body. Reduce its excursion
      // at rest and ease into the widest part of the swing when running.
      const space = free * (0.04 + 0.03 * stride) * (1 - breathe)
      arms[0].rotation.z -= space
      arms[1].rotation.z += space
      // Augur's flared cuff extends past the palm on the trailing side.
      if (pilot === 'augur') arms[1].rotation.z += 0.103 * free
      // Keep the scout's free elbow outside the hip pouch on the return swing.
      if (pilot === 'pathfinder') {
        arms[0].rotation.z -= 0.087 * free + (style === 'flight' ? 0.29 * cut + 0.245 * wind : 0)
      }
      // Fold the forearms as speed builds. Send the elbow back so the
      // wrist stays forward on the passing step. Ease out before a gesture.
      const drive = run * free
      for (let i = 0; i < 2; i++) {
        const forward = i ? step : -step
        arms[i].rotation.z += (i ? 0.093 : -0.085) * drive
        arms[i].rotation.x += (0.35 - 0.11 * forward) * drive
        hands[i].rotation.x -= (0.89 + 0.13 * forward) * drive
      }
      // The field stows both props during party travel and restores
      // them on entry into an encounter, including a frozen replay.
      if (bone['grip-1'].visible) {
        closeHands(1)
        carryProps(wrists, kind, pilot, gloves[0], drive, step)
      } else relaxHands()
      head.rotation.x -= 0.102 * drive
      if (ready) battleCarriage(kind, ready * free, breathe, chest, head, arms, hands)
      if (reacting) counterPose(kind, hurt, recoil, weight, guard, chest, head, arms, hands)
      const breath = Math.sin(age * 1.8)
      const sway = Math.sin(age * 1.28 + 0.7)
      // The planted legs stay on the IK chain. Upper-body counterweight and
      // lagging ribbons carry the recoil through softer overlapping arcs.
      chest.rotation.z += 0.025 * sway * (1 - stride) + 0.095 * draw - 0.065 * cut
      head.rotation.y += 0.095 * sway * (1 - stride) * (1 - pulse)
      const gaitRoll = Math.sin(gait + 0.5) * stride
      drape.update(
        dt,
        root.rotation.y + chest.rotation.y,
        0.48 * gaitRoll + 0.27 * draw - 0.48 * cut + 0.16 * rest,
        stride * (0.85 + 0.15 * Math.cos(2 * gait)) +
          0.55 * cut -
          0.23 * draw +
          0.72 * recoil -
          0.2 * rest,
        root.rotation.y + waistTurn * chest.rotation.y,
      )
      // The ribcage transfers over the supporting leg; the head stays
      // comparatively level and the trailing forearm finishes the backswing.
      chest.position.x = 0.033 * gaitRoll
      chest.rotation.z += 0.063 * gaitRoll
      toChest.copy(chest.quaternion).invert()
      for (let i = 0; i < 2; i++) {
        // Find the knee in the same local frame as the fabric, including
        // twists of the upper body and the lunge of a sweeping attack.
        knee
          .copy(knees[i].position)
          .applyQuaternion(hips[i].quaternion)
          .add(hips[i].position)
          .sub(chest.position)
          .applyQuaternion(toChest)
        bone.panels.morphTargetInfluences[i + 2] = clamp((knee.z - 0.139) * 3.25, 0, 1)
      }
      const forearm = 0.19 * Math.sin(gait - 0.53) * stride
      hands[0].rotation.x -= forearm
      hands[1].rotation.x += forearm
      // Counter-rotate the shoulders against the advancing knee. Let the
      // gaze follow less than the collar throughout the walking cycle.
      chest.rotation.y += 0.10 * Math.sin(gait - 0.22) * stride
      costume.sample(Math.max(stride, ready, rest, pulse, recoil))
      head.rotation.y -= 0.067 * Math.sin(gait - 0.32) * stride
      head.rotation.z -= 0.047 * gaitRoll
      head.rotation.y -= 0.13 * drape.hairSwing
      bone.tresses.rotation.y = -0.32 * drape.hairSwing
      bone.tresses.rotation.x = 0.035 * breath + 0.2 * stride + 0.12 * recoil
      bone.tresses.rotation.z = 0.035 * sway - 0.12 * chest.rotation.y
      // Keep the side tie above Pathfinder's moving storm flap. The
      // broad Mark arc lifts it further than an ordinary strike.
      if (pilot === 'pathfinder' && (attack || action === 'guard'))
        bone.tresses.rotation.x += (style === 'brand' ? 0.27 : 0.11) * pulse
      mantle.rotation.x += 0.14 * stride + 0.14 * wind + 0.05 * breath
      // Keep the lower locks along the back at a walk. Restore the full
      // wind angle as the pilot breaks into a run.
      if (hairRig) mantle.rotation.x -= 0.167 * stride * (1 - run)
      mantle.rotation.y = -0.26 * chest.rotation.y + 0.045 * sway - 0.23 * drape.clothSwing
      hairRig?.sample()
      const tension = attack
        ? ease(elapsed, 0, profile.windup * 0.78) *
          (1 - ease(elapsed, profile.windup + profile.travel, actionLength))
        : guard
      const smile = Math.max(rest, ease(level, 0, 0.22) * (1 - ease(level, 0.58, 1.18)))
      const focus = Math.max(tension, ready * 0.38 * (1 - smile), stride * 0.24)
      express(bone.facePaint, focus, recoil, smile)
      if (inBattle && death < 0 && combatPose) {
        acting = battleFace(combatPose, style, draw, cut, focus, guard, rest, hurt, recoil, smile)
        bone.facePaint.morphTargetInfluences[3] = acting.open
      }
      const blink = T.MathUtils.euclideanModulo(age, 4.3)
      // Reduced-motion and paused views can keep a single pose indefinitely.
      const close = Math.max(
        inBattle && (attack || guard || reacting) ? 0 : 1 - Math.abs(blink - 0.08) / 0.08,
        ease(hurt, 0.038, 0.094) * (1 - ease(hurt, 0.125, 0.243)),
        rest * 0.96,
        0.18 * focus,
      )
      bone.lashes.scale.y = dt > 0 ? 1 - 0.92 * close : 1
      arms[1].rotation.y += 0.09 * sway + 0.2 * wind
    }
    if (motif && dt > 0 && death < 0) {
      const power =
        equipped === 'ember' ? cut : equipped === 'stone' ? Math.max(guard, recoil) : rest
      animateSigil(motif, equipped, age, power)
    }
    sparks.visible = hurt < 0.27
    if (sparks.visible) {
      sparks.scale.setScalar(0.16 + 3.2 * hurt)
      sparks.rotation.z = hurt * 2
    }
    ascent.visible = level < 1.15
    if (ascent.visible) {
      const t = level / 1.15
      ascent.position.y = 1.28 * t
      ascent.rotation.y = t * 4
      ascent.scale.setScalar(Math.max(0.03, Math.sin(Math.PI * t)))
    }
    return rig.position.z
  }
  // Apply the selection pose after the animation sample. Preview instances
  // are discarded when entering the world, so field grips remain equipped.
  const pilot = design && canEquip ? alias.trim().toLowerCase() : 'marshal'
  function poseForRoster(seat, count, performance) {
    relaxHands()
    if (sweep !== undefined) bone.looseHair.morphTargetInfluences[sweep] = 0
    // In a pair, the companion stands to the captain's right.
    const place = count === 1 ? undefined : count === 2 && seat === 1 ? 3 : seat
    costume.reset()
    portraitExpression(bone.facePaint, pilot, age)
    root.scale.setScalar(rosterPose(bone, pilot, root.rotation.y, age, place))
    acting = performance?.listen ? listenToPartner(bone, performance) : performance
    if (acting) {
      perform(bone, acting)
      gesture(bone, pilot, acting)
      // The captain glances at a fixed mark in the shot. Account for
      // the actor's own shoulders and leave some of their resting turn.
      if (acting.focusYaw != null) {
        const heading = root.rotation.y + chest.rotation.y + head.rotation.y
        head.rotation.y += (acting.focusYaw - heading) * 0.84
      }
    }
    hairRig?.sample()
    posedForRoster = true
  }
  function dispose() {
    if (disposed) return
    disposed = true
    costume?.dispose()
    hairRig?.dispose()
    root.removeFromParent()
    root.clear()
    if (--entry.users === 0) {
      const geometry = new Set(),
        materials = new Set()
      for (const asset of [entry.template, ...entry.sigils.values()])
        asset.traverse((part) => {
          if (part.isMesh) {
            geometry.add(part.geometry)
            materials.add(part.material)
          }
        })
      for (const g of geometry) g.dispose()
      for (const m of materials) m.dispose()
      library.delete(key)
    }
  }
  update(0)
  return guardian
    ? { root, height: entry.height, reach: entry.reach, update, play, setSigil, dispose }
    : { root, update, play, setSigil, dispose, poseForRoster }
}
