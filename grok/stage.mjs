import * as T from 'three'
import { technique, timing } from './actors/combat.mjs'
import { strikeEffects } from './actors/strikes.mjs'
import { contact, sigil } from './ornaments.mjs'
import { createActor } from './actors.mjs'
import { landscape, elevation } from './land.mjs'
import {
  aimYaw, combatView, fieldOfView, stageOpponent, stageParty, travelPitch,
} from './framing.mjs'
import { companyStride, exchangeReady } from './travel.mjs'
import { beacons } from './beacons.mjs'
import { hunts } from './regions.mjs'

const eliteNames = new Map(hunts.map((h) => [h.id, h.name]))
const V = (...a) => new T.Vector3(...a)
const { clamp, damp } = T.MathUtils
const motion = matchMedia('(prefers-reduced-motion:reduce)')
export function stage(canvas, labels, onPoint) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
  if (!gl) return null
  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true })
  renderer.shadowMap.enabled = true
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(fieldOfView, 1, 0.08, 300)
  const land = landscape(scene),
    signals = beacons(scene, elevation),
    actors = new Map(),
    fx = strikeEffects(scene),
    replay = []
  let playbackTime = 0
  const ring = new T.Mesh(
    new T.RingGeometry(1.1, 1.18, 48),
    new T.MeshBasicMaterial({ color: 0xff6338, side: T.DoubleSide }),
  )
  ring.rotation.x = -Math.PI / 2
  scene.add(ring)
  const charge = sigil()
  charge.scale.setScalar(0.76)
  charge.material.color.setHex(0xff5938)
  const ward = charge.clone()
  ward.material = charge.material.clone()
  ward.material.color.setHex(0x60e9ff)
  ward.scale.setScalar(0.45)
  scene.add(charge, ward)
  let guarding = false
  const light = new T.PointLight(0xff9e54, 0, 7)
  scene.add(light)
  const shadow = contact()
  const ray = new T.Raycaster()
  let dirty = true
  const invalidate = () => {
    dirty = true
  }
  motion.addEventListener('change', () => {
    if (motion.matches) for (const actor of actors.values()) actor.update(3, false)
    invalidate()
  })
  document.fonts.ready.then(invalidate)
  T.DefaultLoadingManager.onLoad = invalidate
  let preview = true,
    hero = '',
    target = '',
    yaw = 0,
    desiredYaw = 0,
    orbit = 0.34,
    pitch = orbit,
    route,
    formation,
    manualOrbit = false,
    lift = 0,
    pan = 0,
    pullback = 0,
    bar = 0,
    zoom = 10,
    drag,
    start,
    last = 0,
    shake = 0,
    turn = 0
  function resize() {
    dirty = true
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    camera.aspect = w / h
    renderer.setPixelRatio(Math.min(1.6, devicePixelRatio, Math.sqrt(1900000 / (w * h))))
    renderer.setSize(w, h, false)
    camera.updateProjectionMatrix()
  }
  new ResizeObserver(([entry]) => {
    bar = entry.contentRect.height
    invalidate()
  }).observe(document.getElementById('battle'))
  new ResizeObserver(resize).observe(canvas)
  resize()
  function remove(id) {
    const a = actors.get(id)
    a.tag.remove()
    scene.remove(a.shade)
    a.dispose()
    actors.delete(id)
  }
  function entity(data) {
    if (actors.get(data.id)?.dead && data.hp) remove(data.id)
    if (!actors.has(data.id)) {
      const a = createActor(data.kind || data.role, data.name, data.id)
      a.root.traverse((part) => {
        if (part.isMesh && part.material.isMeshStandardMaterial) part.castShadow = true
      })
      a.tag = document.createElement('span')
      a.shade = shadow.clone()
      a.tag.className = data.kind ? 'foe' : 'friend'
      a.tag.hidden = true
      labels.append(a.tag)
      a.root.position.set(data.x, elevation(data.x, data.z), data.z)
      scene.add(a.root, a.shade)
      actors.set(data.id, a)
    }
    const a = actors.get(data.id)
    if (data.role) a.setSigil(data.sigil ?? null)
    a.data = data
    a.tag.textContent = (eliteNames.get(data.id) || data.kind || data.name) + ' · ' + data.level
    a.tag.classList.toggle('elite', eliteNames.has(data.id))
    return a
  }
  let onImpact,
    watchingHistory = false,
    frozen = false,
    cut = false
  function resetScene(history) {
    dirty = true
    route = null
    pitch = orbit
    manualOrbit = false
    formation = null
    onImpact = null
    watchingHistory = history
    frozen = false
    cut = true
    for (const id of actors.keys()) remove(id)
    labels.replaceChildren()
    fx.clear()
    signals.setHunts(null)
    replay.length = 0
    playbackTime = shake = light.intensity = 0
    lift = pan = pullback = 0
  }
  function roster(role, name) {
    resetScene(false)
    preview = true
    hero = 'main'
    turn = 0
    const roles = [role, ...['warden', 'seer', 'ranger'].filter((r) => r !== role)]
    roles.forEach((role, i) => {
      const x = [0, -1.83, 1.83][i]
      const a = entity({
        id: i ? role : hero,
        role,
        name: i ? undefined : name,
        x,
        z: i ? -1.08 : 0.1,
        hp: 1,
      })
      a.root.rotation.y = i ? -x * 0.2 : 0
    })
  }
  function setWorld(s, id, events, notifyImpact) {
    onImpact = notifyImpact
    dirty = true
    if (preview) {
      for (const k of actors.keys()) remove(k)
      yaw = desiredYaw = -0.52
      lift = pan = pullback = 0
      preview = false
    }
    if (route && !s.hunts?.some((h) => h.id === route.id && h.hp && h.contributors)) route = null
    signals.setHunts(watchingHistory ? null : s.hunts)
    guarding = s.tactics?.guarding
    target = id
    hero = s.self.id
    const foe = s.enemies.find((e) => e.id === id && e.inRange && e.hp && e.hp < e.maxHp)
    if (!foe) formation = null
    else {
      const axis = aimYaw(s.self, stageOpponent(s.self, foe), camera.aspect)
      // Ignore small changes in the guardian's idle orbit between polls.
      if (formation?.id !== id || Math.cos(axis - formation.axis) < 0.96)
        formation = { id, axis }
    }
    const arrivals = stageParty(s.self, s.players, formation?.axis)
    const entries = [s.self, ...arrivals, ...s.enemies]
    const keep = new Set(entries.map((d) => d.id))
    for (const k of actors.keys()) if (!keep.has(k)) remove(k)
    for (const d of entries) {
      const pos = d.kind && (d.id === target || !d.hp) ? stageOpponent(s.self, d) : d
      const entering = !actors.has(d.id) || (actors.get(d.id).dead && d.hp)
      const a = entity(d)
      a.destination = pos
      if (entering) a.root.position.set(pos.x, elevation(pos.x, pos.z), pos.z)
      if (!d.hp && !a.dead) {
        a.dead = true
        a.dying = true
      }
      if (d.kind && (!a.faced || watchingHistory))
        a.root.rotation.y = Math.atan2(s.self.x - pos.x, s.self.z - pos.z)
      if (!a.faced && d.id === hero) {
        a.root.rotation.y = Math.PI + yaw
        a.faced = true
      }
    }
    const involvesHero = (event) => event.actor === hero || event.target === hero
    for (const e of events) {
      const a = actors.get(e.actor),
        b = actors.get(e.target)
      if (!a || !b || e.action === 'move') continue
      const nearby = (actor) => Math.hypot(actor.data.x - s.self.x, actor.data.z - s.self.z) < 34
      if (!nearby(a) && !nearby(b)) continue
      if (replay.length >= 12) {
        const remote = replay.findIndex((v) => !involvesHero(v.e))
        if (!involvesHero(e) && remote < 0) continue
        if (remote >= 0) replay.splice(remote, 1)
        else {
          const old = replay.shift()
          if (
            valid(old.b) &&
            old.a !== old.b &&
            technique(old.a.data.kind || old.a.data.role, old.e.action)
          )
            showDamage(old.b.root.position.clone().add(V(0, 1.2, 0)), old.e.amount, true)
        }
      }
      replay.push({ a, b, e })
    }
  }
  const valid = (a) => actors.get(a.data.id) === a
  function showDamage(pos, amount, reduced) {
    const [x, y, out] = project(pos)
    if (out || preview) return
    const tag = document.createElement('b')
    tag.textContent = '−' + amount
    tag.style.cssText = 'left:' + x + 'px;top:' + y + 'px'
    if (reduced) tag.style.animation = 'none'
    labels.append(tag)
    setTimeout(() => tag.remove(), 750)
  }
  function replayEvents(dt, reduced) {
    playbackTime += dt
    const waiting = new Set()
    for (let i = 0; i < replay.length;) {
      const { a, b, e } = replay[i]
      if (!valid(a) || !valid(b)) {
        replay.splice(i, 1)
        continue
      }
      // Concurrent fights may play together. Keep dependent actions in arrival order.
      if (
        !reduced &&
        (a.busyUntil > playbackTime ||
          b.busyUntil > playbackTime ||
          waiting.has(a) ||
          waiting.has(b) ||
          (a !== b && !exchangeReady(a.root.position, b.root.position, a.destination, b.destination)) ||
          !fx.available())
      ) {
        waiting.add(a)
        waiting.add(b)
        i++
        continue
      }
      replay.splice(i, 1)
      const kind = a.data.kind || a.data.role
      const style = a !== b && technique(kind, e.action)
      if (style) {
        const diff = b.root.position.clone().sub(a.root.position)
        a.root.rotation.y = Math.atan2(diff.x, diff.z)
        a.faced = true
        if (reduced) {
          showDamage(b.root.position.clone().add(V(0, 1.2, 0)), e.amount, true)
        } else {
          const profile = timing(style)
          a.busyUntil = b.busyUntil = playbackTime + profile.windup + profile.travel + 0.035
          fx.start(a, b, style, e.amount)
        }
      }
      if (!reduced) a.play(e.action === 'attune' ? 'level' : e.action)
    }
  }
  const center = V()
  const heightOf = (actor) =>
    actor.height ?? (actor.data.kind === 'king' ? 4.6 : actor.data.kind === 'golem' ? 3.35 : 2.65)
  function project(pos) {
    const p = pos.clone().project(camera)
    return [
      (0.5 + 0.5 * p.x) * canvas.clientWidth,
      (0.5 - 0.5 * p.y) * canvas.clientHeight,
      p.z > 1 || p.z < 0,
    ]
  }
  function frame(now) {
    requestAnimationFrame(frame)
    if (document.hidden || now - last < 1000 / (motion.matches ? 24 : 48)) return
    if ((motion.matches || frozen) && !dirty) return
    dirty = false
    const dt = frozen ? 0 : Math.min(0.09, (now - last) * 0.001)
    last = now
    const player = actors.get(hero)
    if (!player) return
    const reduced = motion.matches
    if (reduced) {
      fx.finishStatic(valid, (b, amount) =>
        showDamage(b.root.position.clone().add(V(0, 1.2, 0)), amount, true),
      )
      shake = 0
      light.intensity = 0
    }
    replayEvents(dt, reduced)
    const start = player.root.position
    const end = player.destination
    let stride
    if (!preview && !reduced && end) {
      if (Math.hypot(end.x - start.x, end.z - start.z) >= 4) player.hunting = true
      if (player.hunting) stride = companyStride(start, end, dt)
    }
    player.hunting = !!stride && stride.progress < 1
    for (const a of actors.values()) {
      const p = a.root.position,
        d = a.data
      const point = a.destination ?? d
      const dx = point.x - p.x,
        dz = point.z - p.z,
        dist = Math.hypot(dx, dz)
      const moving = !preview && dist > 0.02
      let distance = 0
      if (moving) {
        const shared = a === player ? stride?.progress : d.role ? stride?.follow(p, point) : undefined
        const snap = reduced || (a !== player && shared === undefined && dist > 22)
        const progress = snap ? 1 : (shared ?? Math.min(1, (dt * 3.25) / dist))
        distance = snap ? 0 : dist * progress
        p.x += dx * progress
        p.z += dz * progress
        if (!d.kind && dist > 0.25 && !(a.busyUntil > playbackTime)) {
          a.root.rotation.y = Math.atan2(dx, dz)
          a.faced = true
        }
      }
      p.y = preview ? 0.1 : elevation(p.x, p.z)
      a.shade.position.set(p.x, p.y + (preview ? 0.01 : 0.06), p.z)
      if (!preview) {
        // Tilt the contact patch to the local slope instead of slicing through hills.
        const dx = elevation(p.x + 0.5, p.z) - elevation(p.x - 0.5, p.z)
        const dz = elevation(p.x, p.z + 0.5) - elevation(p.x, p.z - 0.5)
        a.shade.rotation.set(-Math.PI / 2 - Math.atan(dz), -Math.atan(dx), 0)
      }
      if (a.dying && !fx.pending(a) && !replay.some((v) => v.a === a || v.b === a)) {
        a.play('die')
        a.dying = false
        a.shade.visible = false
      }
      if (a === player || p.distanceToSquared(player.root.position) < 1156 || preview) {
        a.root.visible = true
        a.update(reduced ? 0 : dt, moving, reduced ? 0 : distance)
      } else a.root.visible = false
      if (reduced && a.dead) a.root.visible = false
    }
    if (preview) {
      const aspect = camera.aspect
      const h = aspect < 0.76 ? 6.55 : 6.08
      camera.position.set(0, 1.42, h)
      camera.lookAt(0, aspect < 0.76 ? 1.17 : 1.03, 0)
      player.root.rotation.y = turn
      for (const a of actors.values())
        if (a !== player && aspect < 0.95) {
          a.root.position.x = Math.sign(a.data.x) * Math.max(1.08, aspect * 1.95)
          a.root.position.z = -1.84
          a.shade.position.x = a.root.position.x
          a.shade.position.z = -1.84
        }
    } else {
      center.copy(player.root.position).y += 1.07
      const goal = route
        ? travelPitch(orbit, Math.hypot(route.x - center.x, route.z - center.z))
        : orbit
      pitch = reduced || cut ? goal : damp(pitch, goal, 8, dt)
      const angle = desiredYaw - yaw
      yaw +=
        Math.atan2(Math.sin(angle), Math.cos(angle)) * (reduced || cut ? 1 : 1 - Math.exp(-dt * 7))
      const foe = actors.get(target)
      const view = combatView({
        player: player.root.position,
        foe:
          foe && (watchingHistory || (!foe.dead && eliteNames.has(target)))
            ? foe.root.position
            : null,
        crown: foe && heightOf(foe),
        yaw,
        pitch,
        zoom,
        width: canvas.clientWidth,
        height: canvas.clientHeight,
        bar,
      })
      const ease = (a, b) => (reduced || cut ? b : damp(a, b, 9, dt))
      pan = ease(pan, view.pan)
      lift = ease(lift, view.lift)
      pullback = ease(pullback, view.distance - zoom)
      cut = false
      // Translate both ends along the camera's own right/up axes. Orbit
      // direction stays fixed, so drag and ray picking still agree.
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw)
      center.x += pan * cos - lift * Math.sin(pitch) * sin
      center.z -= pan * sin + lift * Math.sin(pitch) * cos
      center.y += lift * Math.cos(pitch)
      const r = (zoom + pullback) * Math.cos(pitch)
      camera.position.set(
        center.x + r * sin,
        center.y + (zoom + pullback) * Math.sin(pitch),
        center.z + r * cos,
      )
      camera.position.y = Math.max(
        camera.position.y,
        elevation(camera.position.x, camera.position.z) + 0.9,
      )
      if (shake > 0.001) camera.position.x += Math.sin(now * 0.07) * shake
      camera.lookAt(center)
      if (actors.has(target)) ring.position.copy(actors.get(target).root.position).y += 0.09
    }
    ring.visible = !preview && !!actors.get(target)?.data.hp
    const selected = actors.get(target)?.data
    charge.visible =
      ring.visible && selected.forecast?.charged && selected.inRange && !!player.data.hp
    ward.visible = !preview && !!guarding && !!player.data.hp
    if (charge.visible) charge.position.copy(ring.position).y += 0.05
    if (ward.visible) ward.position.copy(player.root.position).y += 0.13
    if (!reduced) {
      charge.rotation.z = -playbackTime * 0.56
      charge.material.opacity = 0.84 + Math.cos(playbackTime * 4) * 0.14
      ward.rotation.z = playbackTime * 0.32
    }
    camera.updateMatrixWorld()
    shake = damp(shake, 0, 12, dt)
    light.intensity = damp(light.intensity, 0, 10, dt)
    fx.update(
      dt,
      valid,
      (b, pos, color, amount) => {
        b.play('hit')
        light.color.setHex(color)
        light.position.copy(pos)
        light.intensity = 14
        if (b === player || b.data.id === target) shake = 0.045
        showDamage(pos, amount, false)
        onImpact?.(b.data.id)
      },
      camera,
    )
    const placed = []
    land.beginView(player.root.position, actors.get(target)?.root.position)
    for (const a of [...actors.values()].sort(
      (a, b) => Number(b.data.id === target) - Number(a.data.id === target),
    )) {
      const height = heightOf(a)
      if (
        !preview &&
        a.root.visible &&
        !a.dead &&
        (a === player || a.data.id === target || !a.data.kind)
      )
        land.reveal(camera, a.root.position, height)
      const [x, y, out] = project(a.root.position.clone().add(V(0, height, 0)))
      a.tag.hidden =
        x < 42 ||
        x > canvas.clientWidth - 42 ||
        preview ||
        a === player ||
        a.dead ||
        out ||
        !a.root.visible ||
        y < (canvas.clientWidth <= 900 ? 178 : 108) ||
        y > canvas.clientHeight - bar - 28 ||
        (x > canvas.clientWidth * 0.81 && y < 260) ||
        (x < canvas.clientWidth * 0.27 && y < 148) ||
        placed.some((p) => Math.abs(x - p.x) < 124 && Math.abs(y - p.y) < 28)
      if (!a.tag.hidden) {
        placed.push({ x, y })
        a.tag.style.transform =
          'translate(-50%,-100%) translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'
        a.tag.classList.toggle('selected', a.data.id === target)
      }
    }
    signals.update(reduced ? 0 : dt, player.root.position)
    land.update(camera, reduced ? 0 : dt, preview, player.root.position)
    renderer.render(scene, camera)
  }
  requestAnimationFrame(frame)
  canvas.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY]
    start = [...drag]
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (!drag) return
    dirty = true
    const dx = e.clientX - drag[0],
      dy = e.clientY - drag[1]
    if (preview) turn += dx * 0.012
    else {
      desiredYaw = yaw -= dx * 0.008
      manualOrbit = true
      route = null
      orbit = pitch = clamp(pitch + dy * 0.006, 0.055, 1.22)
    }
    drag = [e.clientX, e.clientY]
  }
  canvas.onpointercancel = () => (drag = null)
  canvas.onpointerup = (e) => {
    drag = null
    if (preview || !start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6) return
    const r = canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top
    for (const a of actors.values()) {
      if (!a.data.kind || a.dead) continue
      const [sx, sy, out] = project(a.root.position.clone().add(V(0, 1.25, 0)))
      if (!out && Math.hypot(x - sx, y - sy) < 45) return onPoint(a.data)
    }
    ray.setFromCamera(new T.Vector2((2 * x) / r.width - 1, 1 - (2 * y) / r.height), camera)
    const hit = ray.intersectObject(land.floor)[0]
    if (hit) onPoint(hit.point)
  }
  canvas.onwheel = (e) => {
    if (preview || window.parent !== window) return
    e.preventDefault()
    dirty = true
    zoom = clamp(zoom + e.deltaY * 0.012, 5, 20)
  }
  return {
    setWorld,
    roster,
    resetScene,
    freeze(value) {
      frozen = value
      invalidate()
    },
    get time() {
      return playbackTime
    },
    get yaw() {
      return yaw
    },
    followRally(hunt) {
      if (!manualOrbit && route?.id !== hunt.id) this.aim(hunt, true)
    },
    endRoute() {
      route = null
      invalidate()
    },
    aim(d, rally = false) {
      route = rally ? d : null
      // A watch update can contain both travel and combat. Frame from the
      // accepted arrival, even if the walking animation is still catching up.
      const player = actors.get(hero)
      const p = d?.kind && !rally && player?.destination ? player.destination : player?.root.position
      if (p && d) {
        dirty = true
        if (watchingHistory && d.kind && target && !actors.get(target)?.faced) cut = true
        const point = d.kind ? stageOpponent(p, d) : d
        desiredYaw = aimYaw(p, point, camera.aspect, rally)
        actors.get(hero).root.rotation.y = Math.atan2(point.x - p.x, point.z - p.z)
      }
    },
    cue(action) {
      actors.get(hero)?.play(action)
    },
  }
}
