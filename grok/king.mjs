import * as T from 'three'

const tau = Math.PI * 2
const vector = (x, y, z) => new T.Vector3(x, y, z)
const metal = (color, specular, shininess = 24) =>
  new T.MeshPhongMaterial({ color, specular, shininess, side: T.DoubleSide })
const flat = (color) => new T.MeshBasicMaterial({ color, side: T.DoubleSide })
const steel = metal(0x26313c, 0x9ba5ae),
  gold = metal(0x996732, 0xffda91, 36)
const cloth = metal(0x121321, 0x393141, 12),
  silk = metal(0x46131b, 0x742733, 18)
const voidBlack = flat(0x06050a),
  fire = flat(0xffcc69),
  bronze = metal(0x503424, 0xc09155)
const sphere = new T.SphereGeometry(1, 24, 16)

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material)
  object.position.set(x, y, z)
  parent.add(object)
  return object
}
function oval(parent, material, x, y, z, w, h, d) {
  const part = mesh(parent, sphere, material, x, y, z)
  part.scale.set(w, h, d)
  return part
}
function spike(parent, material, base, tip, width, depth = width) {
  const direction = tip.clone().sub(base)
  const part = mesh(parent, new T.ConeGeometry(1, direction.length(), 6), material)
  part.scale.set(width, 1, depth)
  part.position.lerpVectors(base, tip, 0.5)
  part.quaternion.setFromUnitVectors(vector(0, 1, 0), direction.normalize())
  return part
}
function thread(parent, material, points, thickness) {
  const path = new T.CatmullRomCurve3(points.map((p) => vector(...p)))
  return mesh(parent, new T.TubeGeometry(path, 16, thickness, 5, false), material)
}
function ring(parent, material, x, y, z, r, wire) {
  return mesh(parent, new T.TorusGeometry(r, wire, 6, 96), material, x, y, z)
}
function glowMap() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [radius, opacity] of [
    [0, 1],
    [0.13, 0.7],
    [0.35, 0.26],
    [0.7, 0.06],
    [1, 0],
  ])
    glow.addColorStop(radius, 'rgba(255,255,255,' + opacity + ')')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(canvas)
}
function flare(parent, map, color, x, y, z, size) {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({ map, color, blending: T.AdditiveBlending, depthWrite: false }),
  )
  sprite.position.set(x, y, z)
  sprite.scale.setScalar(size)
  parent.add(sprite)
  return sprite
}

// Each cloak panel is pleated in world space, with a torn hem and pinned shoulders.
function mantle(parent, side, layer) {
  const geometry = new T.PlaneGeometry(1, 1, 42, 28)
  const pos = geometry.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5,
      v = 0.5 - pos.getY(i)
    const folds = Math.sin(u * 37 + v * 2) * 0.11 + Math.sin(u * 85 - v) * 0.035
    const edge = Math.pow(v, 7) * (0.23 * Math.cos(30 * u) + 0.23 * Math.sin(u * 151))
    const spread = layer === 1 ? 0.47 : layer === 2 ? 0.83 : 1
    const x = (0.02 + u * (0.94 + 1.58 * v * v) + 0.18 * Math.sin(v * 5 + u * 2)) * spread
    const y = 1.1 - v * (3.94 - u * u * 1.12) + edge + 0.15 * Math.sin(v * 4 + u)
    const z =
      -0.28 - 0.55 * u + folds * (1 + v) + layer * 0.12 - v * 0.35 + Math.sin(v * 5 + u * 3) * 0.22
    pos.setXYZ(i, side * x, y, z)
  }
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const panel = mesh(parent, geometry, [silk, cloth, cloth][layer])
  return panel
}

function regent(root, map) {
  const body = new T.Group()
  root.add(body)
  const panels = [],
    arms = []
  const halo = new T.Group()
  body.add(halo)
  halo.position.set(0, 0.97, -0.58)
  for (const r of [1.36, 1.42, 1.48]) ring(halo, r === 1.42 ? fire : gold, 0, 0, 0, r, 0.011)
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48,
      polar = (r) => vector(Math.cos(a) * r, Math.sin(a) * r, 0)
    spike(
      halo,
      gold,
      polar(1.45),
      polar(i % 6 === 0 ? 1.86 : i % 3 === 0 ? 1.66 : 1.54),
      i % 3 === 0 ? 0.054 : 0.02,
    )
    if (i % 3 === 0) spike(halo, bronze, polar(1.38), polar(1.23), 0.04)
  }
  oval(body, cloth, 0, 0.13, 0, 0.72, 1.14, 0.49)
  oval(body, cloth, 0, 1.42, 0, 0.49, 0.63, 0.47)
  oval(body, voidBlack, 0, 1.37, 0.28, 0.396, 0.52, 0.28)
  for (let i = 0; i < 6; i++) {
    const y = 0.64 - i * 0.21
    oval(body, steel, 0, y, 0.2, 0.79 - i * 0.052, 0.38, 0.44 - i * 0.022)
    for (const s of [-1, 1]) {
      thread(
        body,
        i % 2 === 0 ? bronze : gold,
        [
          [0, y - 0.34, 0.495],
          [s * 0.36, y - 0.18, 0.605 - i * 0.023],
          [s * (0.76 - i * 0.045), y + 0.05, 0.31],
        ],
        0.019,
      )
    }
  }
  for (const s of [-1, 1]) {
    for (let layer = 0; layer < 3; layer++) panels.push(mantle(body, s, layer))
    // Fluted procession of plates, each with a raised edge and horn.
    for (let i = 0; i < 4; i++) {
      const x = s * (0.79 + i * 0.13),
        y = 1.02 - i * 0.16
      oval(body, steel, x, y, 0.06, 0.51 - i * 0.045, 0.29, 0.49 - i * 0.045).rotation.z = s * 0.26
      thread(
        body,
        gold,
        [
          [x - s * 0.4, y - 0.1, 0.29],
          [x, y - 0.18, 0.46 - i * 0.05],
          [x + s * (0.5 - i * 0.04), y + 0.09, 0.19],
        ],
        0.025,
      )
      spike(
        body,
        i % 2 ? bronze : steel,
        vector(x + s * 0.23, y + 0.05, 0.1),
        vector(x + s * (0.45 + 0.09 * i), y + 0.67 - 0.08 * i, -0.05),
        0.147,
      )
    }
    for (let i = 0; i < 3; i++) {
      const start = s * (0.34 + i * 0.094)
      spike(
        body,
        steel,
        vector(start, 1, 0.03),
        vector(s * (0.66 + i * 0.15), 1.81 - i * 0.13, -0.18),
        0.116,
      )
      thread(
        body,
        gold,
        [
          [s * 0.08, 0.21 - i * 0.12, 0.64],
          [s * 0.51, 0.31 - i * 0.1, 0.59],
          [s * 0.94, 0.94 - i * 0.085, 0.47],
        ],
        0.021,
      )
    }
    const arm = new T.Group()
    body.add(arm)
    arms.push(arm)
    arm.position.set(s * 1.05, 0.65, 0)
    oval(arm, cloth, s * 0.158, -0.42, 0, 0.256, 0.61, 0.28).rotation.z = s * 0.32
    for (let i = 0; i < 4; i++) {
      oval(
        arm,
        steel,
        s * (0.28 + 0.115 * i),
        -0.8 + i * 0.044,
        0.13 + i * 0.155,
        0.25 - i * 0.025,
        0.24 - i * 0.019,
        0.24,
      )
      ring(
        arm,
        bronze,
        s * (0.28 + 0.115 * i),
        -0.8 + i * 0.044,
        0.15 + i * 0.155,
        0.24 - i * 0.024,
        0.026,
      ).rotation.y = s * 0.56
    }
    oval(arm, steel, s * 0.72, -0.62, 0.78, 0.24, 0.105, 0.26)
    for (let k = 0; k < 5; k++) {
      const x = s * (0.52 + k * 0.095),
        y = -0.62 + Math.abs(k - 2) * 0.032
      const mid = vector(x + s * (k - 2) * 0.035, y + 0.093, 0.99)
      spike(arm, gold, vector(x, y, 0.8), mid, 0.059)
      spike(arm, steel, mid, vector(mid.x + s * 0.01, y + 0.28 - k * 0.013, 1.04), 0.053)
    }
    flare(arm, map, 0xff5717, s * 0.74, -0.23, 0.85, 1.22)
    const coal = mesh(arm, new T.OctahedronGeometry(0.098), fire, s * 0.74, -0.23, 0.85)
    coal.scale.y = 1.8
    // The crown wraps around the head. The visor hangs below the brow.
    for (let k = 0; k < 5; k++) {
      const a = (k + 0.46) * 0.43,
        x = s * Math.sin(a),
        z = Math.cos(a)
      const height = [0.72, 0.47, 0.66, 0.43, 0.31][k]
      spike(
        body,
        gold,
        vector(0.46 * x, 1.65, 0.5 * z),
        vector(0.71 * x, 1.8 + height, 0.66 * z),
        0.155,
        0.095,
      )
      spike(
        body,
        steel,
        vector(0.47 * x, 1.71, 0.53 * z),
        vector(0.66 * x, 1.76 + height, 0.67 * z),
        0.091,
        0.045,
      )
      spike(
        body,
        steel,
        vector(0.465 * x, 1.63, 0.55 * z),
        vector(0.29 * x, 1.01 + 0.16 * k, 0.62 * z),
        0.12,
        0.083,
      )
    }
    thread(
      body,
      gold,
      [
        [0, 1.46, 0.59],
        [s * 0.24, 1.6, 0.5],
        [s * 0.47, 1.72, 0.12],
      ],
      0.041,
    )
    thread(
      body,
      bronze,
      [
        [s * 0.1, 1.08, 0.54],
        [s * 0.31, 1.36, 0.43],
        [s * 0.45, 1.65, 0.24],
      ],
      0.035,
    )
    oval(body, fire, s * 0.146, 1.394, 0.565, 0.094, 0.021, 0.029).rotation.z = s * 0.26
    flare(body, map, 0xff4a07, s * 0.146, 1.394, 0.6, 0.5)
    for (let k = 0; k < 4; k++) {
      const x = s * (0.14 + 0.078 * k)
      spike(
        body,
        k % 2 ? steel : bronze,
        vector(x, 1.27 + k * 0.05, 0.57 - 0.045 * k),
        vector(x * 0.66, 0.91 + k * 0.072, 0.58 - k * 0.036),
        0.07,
        0.045,
      )
    }
    for (let k = 0; k < 8; k++) {
      spike(
        body,
        k % 2 ? bronze : steel,
        vector(s * (0.036 + k * 0.066), -0.51, 0.43 - 0.027 * k),
        vector(s * (0.08 + k * 0.109), -1.54 + k * 0.081, 0.5 - 0.061 * k),
        0.122,
        0.072,
      )
    }
  }
  spike(body, gold, vector(0, 1.66, 0.51), vector(0, 2.68, 0.61), 0.116, 0.08)
  spike(body, gold, vector(0, 1.62, 0.57), vector(0, 0.99, 0.68), 0.084, 0.05)
  const jewel = mesh(body, new T.OctahedronGeometry(0.18), fire, 0, 0.55, 0.73)
  jewel.scale.set(0.68, 1.55, 0.7)
  ring(body, gold, 0, 0.55, 0.69, 0.261, 0.032).scale.y = 1.38
  const core = flare(body, map, 0xff5813, 0, 0.55, 0.86, 1.7)
  return { body, panels, arms, halo, core }
}

export function createKing(canvas) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!context) return null
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.1, 65)
  const map = glowMap()
  const { body, panels, arms, halo, core } = regent(scene, map)
  const ambient = new T.HemisphereLight(0xdcecff, 0x685457, 1.3)
  scene.add(ambient)
  for (const [x, y, z, color, power] of [
    [-5, 7, 4, 0xddeaff, 2.3],
    [3, 4, -3, 0xb5eaff, 5],
    [4, 1, 1, 0xff8f58, 1.6],
  ]) {
    const light = new T.DirectionalLight(color, power)
    light.position.set(x, y, z)
    scene.add(light)
  }
  const burst = new T.PointLight(0xff753a, 0, 6)
  burst.position.set(0, 1, 2)
  scene.add(burst)
  const mark = ring(scene, flat(0xe2a9ff), 0, 0.56, 1, 0.65, 0.022)
  mark.visible = false
  const embers = new T.BufferGeometry()
  const ash = Float32Array.from({ length: 1050 }, () => Math.random() * 15 - 7.5)
  embers.setAttribute('position', new T.BufferAttribute(ash, 3))
  scene.add(
    new T.Points(
      embers,
      new T.PointsMaterial({
        color: 0xffab53,
        size: 0.105,
        map,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  )
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let yaw = 0,
    dragging = false,
    dragStart = 0,
    last = 0,
    effect = '',
    started = -10000,
    dead = false
  canvas.onpointerdown = (e) => {
    dragging = true
    dragStart = e.clientX - yaw * 220
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onlostpointercapture = () => {
    dragging = false
  }
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId))
      yaw = Math.max(-1.3, Math.min(1.3, (e.clientX - dragStart) / 220))
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    camera.aspect = w / h
    const view = Math.max(6.22, 5.6 / camera.aspect)
    camera.position.set(0, 0, view / (2 * Math.tan(Math.PI / 10)))
    camera.setViewOffset(w, h, 0, h * 0.047, w, h)
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
  }
  new ResizeObserver(resize).observe(canvas)
  resize()
  function frame(now) {
    requestAnimationFrame(frame)
    if (document.hidden || now - last < 1000 / 45) return
    const dt = Math.min(0.08, (now - last) / 1000)
    last = now
    const t = motion.matches ? 0 : now / 1000
    const pulse = motion.matches ? 0 : Math.sin(Math.PI * Math.min(1, (now - started) / 490))
    body.rotation.y = yaw + Math.sin(t * 0.57) * 0.09
    body.position.y = 0.085 * Math.sin(t * 1.45) - 0.17
    body.position.z = effect === 'end' ? pulse * 1.9 : -0.47 * pulse
    body.rotation.x = effect === 'strike' ? -0.21 * pulse : 0
    body.visible = !dead || pulse > 0
    halo.rotation.z = t * 0.047
    panels.forEach((p, i) => (p.rotation.y = Math.sin(t * 1.39 + i) * 0.09))
    arms.forEach((a, i) => (a.position.y = 0.65 + 0.095 * Math.sin(t * 1.8 + i * 3)))
    core.scale.setScalar(1.35 + Math.sin(t * 2) * 0.26 + pulse)
    burst.intensity = pulse * 15
    if (!motion.matches) {
      for (let i = 1; i < ash.length; i += 3) {
        ash[i] += dt * (0.36 + (i % 11) * 0.07)
        if (ash[i] > 7.5) ash[i] = -7.5
      }
      embers.attributes.position.needsUpdate = true
      if (!dragging) yaw *= Math.exp(-dt * 0.72)
    }
    renderer.render(scene, camera)
  }
  requestAnimationFrame(frame)
  return (move, state) => {
    effect = move
    started = performance.now()
    mark.visible = Boolean(state.mark && state.boss)
    dead = !state.boss
    burst.color.set({ guard: 0x649aff, mark: 0xc16aff }[move] ?? 0xff6126)
  }
}
