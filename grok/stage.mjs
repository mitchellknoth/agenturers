import * as T from 'three'
import { contact } from './ornaments.mjs'
import { createActor } from './actors.mjs'
import { landscape, elevation } from './land.mjs'

const V = (...a) => new T.Vector3(...a)
const { clamp, damp } = T.MathUtils
const motion = matchMedia('(prefers-reduced-motion:reduce)')
export function stage(canvas, labels, onPoint) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
  if (!gl) return null
  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(45, 1, 0.08, 300)
  const land = landscape(scene),
    actors = new Map(),
    bursts = []
  const ring = new T.Mesh(
    new T.RingGeometry(1.1, 1.18, 48),
    new T.MeshBasicMaterial({ color: 0xff6338, side: T.DoubleSide }),
  )
  ring.rotation.x = -Math.PI / 2
  scene.add(ring)
  const light = new T.PointLight(0xff9e54, 0, 7)
  scene.add(light)
  const shadow = contact()
  const ray = new T.Raycaster()
  let dirty = true
  const invalidate = () => {
    dirty = true
  }
  document.fonts.ready.then(invalidate)
  T.DefaultLoadingManager.onLoad = invalidate
  let preview = true,
    hero = '',
    target = '',
    yaw = 0,
    desiredYaw = 0,
    pitch = 0.34,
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
      const a = createActor(data.kind || data.role, data.name)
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
    a.data = data
    a.tag.textContent = (data.kind ? data.kind : data.name) + ' · ' + data.level
    return a
  }
  function roster(role, name) {
    dirty = true
    for (const id of actors.keys()) remove(id)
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
  function setWorld(s, id, events) {
    dirty = true
    if (preview) {
      for (const k of actors.keys()) remove(k)
      yaw = desiredYaw = -0.52
      preview = false
    }
    target = id
    hero = s.self.id
    // Separate coincident arrivals visually without changing authoritative positions.
    const arrivals = s.players.map((other, i) => {
      if (Math.hypot(other.x - s.self.x, other.z - s.self.z) > 1.2) return other
      const a = i * 2.4 + 1.2,
        r = 2 + Math.sqrt(i) * 0.75
      return { ...other, x: other.x + Math.sin(a) * r, z: other.z + Math.cos(a) * r }
    })
    const entries = [s.self, ...arrivals, ...s.enemies]
    const keep = new Set(entries.map((d) => d.id))
    for (const k of actors.keys()) if (!keep.has(k)) remove(k)
    for (const d of entries) {
      const a = entity(d)
      if (!d.hp && !a.dead) {
        a.dead = true
        a.dieAt = performance.now() + (events.length ? 510 : 0)
      }
      if (d.kind && !a.faced) a.root.rotation.y = Math.atan2(s.self.x - d.x, s.self.z - d.z)
      if (!a.faced && d.id === hero) {
        a.root.rotation.y = Math.PI + yaw
        a.faced = true
      }
    }
    let delay = 0
    for (const e of events.slice(-12)) {
      const a = actors.get(e.actor),
        b = actors.get(e.target)
      if (!a || !b || e.action === 'move') continue
      const act = () => {
        if (actors.get(e.actor) !== a || actors.get(e.target) !== b) return
        if (a !== b && ['mark', 'strike'].includes(e.action)) {
          const diff = b.root.position.clone().sub(a.root.position)
          a.root.rotation.y = Math.atan2(diff.x, diff.z)
          a.faced = true
          if (!motion.matches) bolt(a, b, e)
          else b.play('hit')
        }
        a.play(e.action)
      }
      if (delay) setTimeout(act, delay)
      else act()
      if (e.action === 'strike' || e.action === 'mark') delay += 305
    }
  }
  function bolt(a, b, e) {
    const c = e.action === 'mark' ? 0xdf71ff : a.data.kind ? 0xff401a : 0xffc354
    const mesh = new T.Mesh(new T.OctahedronGeometry(0.17), new T.MeshBasicMaterial({ color: c }))
    const sparks = new T.BufferGeometry()
    const velocity = [],
      points = new Float32Array(102)
    for (let i = 0; i < points.length; i += 3) {
      velocity.push((Math.random() - 0.5) * 7, Math.random() * 6 - 1, (Math.random() - 0.5) * 7)
    }
    sparks.setAttribute('position', new T.BufferAttribute(points, 3))
    const trail = new T.Points(
      sparks,
      new T.PointsMaterial({
        color: c,
        transparent: true,
        depthWrite: false,
        size: 0.098,
        blending: T.AdditiveBlending,
      }),
    )
    scene.add(trail)
    mesh.scale.z = 3
    const from = a.root.position.clone().add(V(0, 1.42, 0)),
      to = b.root.position.clone().add(V(0, 1.12, 0))
    mesh.position.copy(from)
    mesh.lookAt(to)
    scene.add(mesh)
    trail.position.copy(from)
    bursts.push({ mesh, trail, velocity, points, from, to, t: -0.15, b, c, amount: e.amount })
  }
  const center = V()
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
    if (motion.matches && !dirty) return
    dirty = false
    const dt = Math.min(0.09, (now - last) * 0.001)
    last = now
    const player = actors.get(hero)
    if (!player) return
    const reduced = motion.matches
    for (const a of actors.values()) {
      const p = a.root.position,
        d = a.data
      const dx = d.x - p.x,
        dz = d.z - p.z,
        dist = Math.hypot(dx, dz)
      const moving = !preview && dist > 0.02
      if (moving) {
        const progress = reduced || dist > 22 ? 1 : Math.min(1, (dt * 10) / dist)
        p.x += dx * progress
        p.z += dz * progress
        if (!d.kind && dist > 0.25) {
          a.root.rotation.y = Math.atan2(dx, dz)
          a.faced = true
        }
      }
      p.y = preview ? 0.1 : elevation(p.x, p.z)
      a.shade.position.set(p.x, p.y + 0.01, p.z)
      if (a.dead && now >= a.dieAt) {
        a.play('die')
        a.dieAt = Infinity
        a.shade.visible = false
      }
      if (a === player || p.distanceToSquared(player.root.position) < 1156 || preview) {
        a.root.visible = true
        a.update(reduced ? 0 : dt, moving)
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
      const angle = desiredYaw - yaw
      yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * (reduced ? 1 : 1 - Math.exp(-dt * 7))
      const r = zoom * Math.cos(pitch)
      camera.position.set(
        center.x + r * Math.sin(yaw),
        center.y + zoom * Math.sin(pitch),
        center.z + r * Math.cos(yaw),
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
    camera.updateMatrixWorld()
    shake = damp(shake, 0, 12, dt)
    light.intensity = damp(light.intensity, 0, 10, dt)
    for (let i = bursts.length - 1; i >= 0; i--) {
      const v = bursts[i]
      v.t += dt
      v.mesh.visible = v.t > 0
      v.mesh.position.lerpVectors(v.from, v.to, clamp(v.t / 0.28, 0, 1))
      v.trail.visible = v.t > 0
      v.trail.position.copy(v.mesh.position)
      const age = Math.max(0, v.t - 0.28)
      for (let j = 0; j < v.points.length; j += 3) {
        if (v.t < 0.28) {
          const lag = (j / 103) * Math.min(0.68, Math.max(0, v.t / 0.28))
          for (let k = 0; k < 3; k++)
            v.points[j + k] =
              (v.from.getComponent(k) - v.to.getComponent(k)) * lag + v.velocity[j + k] * 0.034
        } else {
          v.points[j] = v.velocity[j] * age
          v.points[j + 1] = v.velocity[j + 1] * age - 6 * age * age
          v.points[j + 2] = v.velocity[j + 2] * age
        }
      }
      v.trail.geometry.attributes.position.needsUpdate = true
      v.trail.material.opacity = Math.max(0, 1 - age * 1.8)
      if (v.t < 0.28) continue
      if (v.impact) {
        if (age > 0.6) {
          scene.remove(v.trail)
          v.trail.geometry.dispose()
          v.trail.material.dispose()
          bursts.splice(i, 1)
        }
        continue
      }
      v.impact = true
      v.b.play('hit')
      light.color.setHex(v.c)
      light.position.copy(v.to)
      light.intensity = 25
      shake = 0.1
      const [x, y, out] = project(v.to)
      if (!out && !preview) {
        const tag = document.createElement('b')
        tag.textContent = '−' + v.amount
        tag.style.cssText = 'left:' + x + 'px;top:' + y + 'px'
        labels.append(tag)
        setTimeout(() => tag.remove(), 950)
      }
      scene.remove(v.mesh)
      v.mesh.geometry.dispose()
      v.mesh.material.dispose()
    }
    const placed = []
    for (const a of [...actors.values()].sort(
      (a, b) => Number(b.data.id === target) - Number(a.data.id === target),
    )) {
      const [x, y, out] = project(
        a.root.position.clone().add(V(0, a.data.kind === 'king' ? 4.6 : 2.65, 0)),
      )
      a.tag.hidden =
        x < 42 ||
        x > canvas.clientWidth - 42 ||
        preview ||
        a === player ||
        a.dead ||
        out ||
        !a.root.visible ||
        y < 100 ||
        placed.some((p) => Math.abs(x - p.x) < 124 && Math.abs(y - p.y) < 28)
      if (!a.tag.hidden) {
        placed.push({ x, y })
        a.tag.style.transform =
          'translate(-50%,-100%) translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'
        a.tag.classList.toggle('selected', a.data.id === target)
      }
    }
    land.update(
      camera,
      reduced ? 0 : dt,
      preview,
      player.root.position,
      actors.get(target)?.root.position,
    )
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
      pitch = clamp(pitch + dy * 0.006, 0.08, 1.22)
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
    get yaw() {
      return yaw
    },
    aim(d) {
      const p = actors.get(hero)?.root.position
      if (p && d) {
        dirty = true
        desiredYaw = Math.atan2(p.x - d.x, p.z - d.z) + (camera.aspect < 0.76 ? 0.18 : 0.36)
        actors.get(hero).root.rotation.y = Math.atan2(d.x - p.x, d.z - p.z)
      }
    },
    cue(action) {
      actors.get(hero)?.play(action)
    },
  }
}
