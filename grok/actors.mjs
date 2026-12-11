import * as T from 'three'
import { buildModel, kinds, runeColor } from './actors/models.mjs'
import { pilotFor } from './actors/pilots.mjs'
import { buildEffects } from './actors/effects.mjs'

const library = new Map()
const duration = { strike: 0.58, mark: 0.88, guard: 0.85, rest: 1.6 }
const clamp = T.MathUtils.clamp

// Feet at local zero, forward +Z. Only the caller moves/turns root.
export function createActor(kind, alias) {
  if (!kinds.includes(kind)) throw new RangeError('Unknown actor kind')
  const pilot = pilotFor(kind, alias)
  const key = pilot ?? kind
  let entry = library.get(key)
  if (!entry) {
    const template = buildModel(kind, pilot)
    buildEffects(template, pilot?.palette[4] ?? runeColor(kind))
    entry = { template, users: 0 }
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
  const arms = [bone['arm-1'], bone.arm1],
    hands = [bone['hand-1'], bone.hand1]
  const hips = [bone['hip-1'], bone.hip1],
    knees = [bone['knee-1'], bone.knee1]
  const floating = kind === 'wraith'
  let age = Math.random() * 4,
    gait = 0,
    stride = 0,
    action = '',
    elapsed = 0
  let hurt = 1,
    level = 2,
    death = -1,
    moveTime = 0,
    disposed = false

  function play(next) {
    if (disposed || death >= 0) return
    if (next === 'die') {
      death = 0
      action = ''
      level = 2
      hurt = 1
    } else if (next === 'move') moveTime = 0.32
    else if (next === 'hit') hurt = 0
    else if (next === 'level') level = 0
    else if (Object.hasOwn(duration, next)) {
      action = next
      elapsed = 0
    }
  }
  function update(dt, moving = false) {
    if (disposed || death >= 0.82 || !Number.isFinite(dt) || dt < 0) return
    age += dt
    moveTime = Math.max(0, moveTime - dt)
    stride = T.MathUtils.damp(stride, (moving || moveTime > 0) && death < 0 ? 1 : 0, 9, dt)
    gait += dt * (kind === 'golem' ? 5.8 : 8.3) * stride
    hurt += dt
    level += dt
    elapsed += dt
    if (death >= 0) death += dt
    if (action && elapsed >= duration[action]) action = ''
    const p = action ? elapsed / duration[action] : 0
    const pulse = Math.sin(p * Math.PI)
    const attack = action === 'strike'
    const cut = attack ? Math.sin(Math.PI * clamp((p - 0.18) / 0.82, 0, 1)) : 0
    const wind = attack ? Math.sin(Math.PI * clamp(p / 0.45, 0, 1)) : 0
    const guard = action === 'guard' ? pulse : 0
    const cast = action === 'mark' ? pulse : 0
    const rest = action === 'rest' ? pulse : 0
    const recoil = hurt < 0.36 ? Math.sin((Math.PI * hurt) / 0.36) * (1 - hurt / 0.36) : 0
    const fall = clamp(death / 0.82, 0, 1)
    const easeFall = fall * fall * (3 - 2 * fall)
    const step = Math.sin(gait)
    const breathe = Math.sin(age * 2.05)
    body.position.set(
      0,
      (floating ? 0.09 + 0.085 * Math.sin(age * 2.6) : 0.012 * (1 + breathe)) +
        stride * Math.abs(Math.cos(gait)) * 0.048 -
        0.25 * rest -
        0.32 * easeFall,
      0.41 * cut - 0.17 * wind - 0.22 * recoil,
    )
    body.rotation.set(-0.06 * stride + 0.15 * cut - 0.22 * recoil, 0, -1.39 * easeFall)
    // Lift the pelvis as it turns onto its side so the fallen shoulder rests on the floor.
    body.position.y += 0.68 * easeFall
    chest.rotation.set(
      0.024 * breathe + 0.16 * rest,
      0.1 * step * stride + 0.62 * wind - 0.78 * cut,
      0.045 * step * stride,
    )
    head.rotation.set(
      0.028 * breathe - 0.095 * cast + 0.28 * rest,
      -chest.rotation.y * 0.55,
      0.03 * Math.sin(age),
    )
    mantle.rotation.set(0.045 + 0.075 * stride + 0.06 * breathe, 0, -chest.rotation.z * 0.7)
    for (let i = 0; i < 2; i++) {
      const sign = i ? 1 : -1,
        leg = step * sign * stride
      hips[i].rotation.x = -leg * 0.68 - 0.57 * rest
      knees[i].rotation.x = Math.max(0, -leg) * 0.75 + rest * 0.87
      arms[i].rotation.set(
        leg * 0.54 - 0.12 - 0.87 * guard - 1.26 * cast,
        0,
        sign * (0.13 + 0.07 * breathe + 0.34 * cast),
      )
      hands[i].rotation.x = -0.2 - 0.16 * Math.max(0, -leg) - 0.89 * guard - 0.41 * cast
    }
    // Lift, twist, and sweep the weapon hand across the forward plane.
    arms[0].rotation.x -= 1.67 * wind + 1.12 * cut
    arms[0].rotation.z -= 0.64 * wind - 0.4 * cut
    hands[0].rotation.x -= 0.48 * wind
    slash.visible = attack && p > 0.23 && p < 0.93
    if (slash.visible) {
      const t = (p - 0.23) / 0.7
      slash.rotation.set(-0.71, 0.31, 1.22 - t * 3.2)
      slash.scale.setScalar(0.36 + 0.74 * Math.sin(Math.PI * t))
    }
    ward.visible = guard > 0.05
    if (ward.visible) {
      ward.scale.setScalar(0.3 + guard * 0.81)
      ward.rotation.z = 0.08 * Math.sin(p * 6)
    }
    seal.visible = cast > 0.05
    if (seal.visible) {
      seal.rotation.set(-0.18, 0.24, p * 3.8)
      seal.scale.setScalar(0.22 + cast)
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
  }
  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    root.clear()
    if (--entry.users === 0) {
      const geometry = new Set(),
        materials = new Set()
      entry.template.traverse((part) => {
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
  return { root, update, play, dispose }
}
