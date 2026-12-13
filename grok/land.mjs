import { terrainWidth, terrainSteps, elevation } from './terrain-surface.mjs'
import { canopyMap } from './canopy.mjs'
import { groundCover, vegetationShapes } from './understory.mjs'
import { visibility } from './visibility.mjs'
import { weatherFloor } from './wilderness.mjs'
import { monument } from './monuments.mjs'
import * as T from 'three'
import slate from './art/slate.jpg'
import horizon from './art/highlands.jpg'
import { observatory } from './observatory.mjs'
import { paintedSky, settlements } from './dawn.mjs'
import { overlook } from './overlook.mjs'
import { townInstruments } from './town-instruments.mjs'
import { houseMaterial, townHouses, shadeFoundations } from './town-houses.mjs'
import facades from './art/facades.webp'
import { towns } from './settlements.mjs'
import { furnish, hearth } from './ornaments.mjs'
import { landmarks } from './regions.mjs'
const tau = 2 * Math.PI
export { landmarks, elevation }
export function place(x, z) {
  return landmarks.reduce((a, b) =>
    Math.hypot(x - b[1], z - b[2]) < Math.hypot(x - a[1], z - a[2]) ? b : a,
  )[0]
}
function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
function texture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const g = canvas.getContext('2d'),
    rand = random(231)
  const pixels = g.createImageData(512, 512)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const c = 135 + rand() * 115
    pixels.data.set([c, c, c, 255], i)
  }
  g.putImageData(pixels, 0, 0)
  for (let i = 0; i < 3900; i++) {
    g.fillStyle = rand() > 0.5 ? '#28304533' : '#eae6cf44'
    const w = rand() ** 4 * 31
    g.fillRect(rand() * 512, rand() * 512, w, w * rand())
  }
  const t = new T.CanvasTexture(canvas)
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
export function landscape(scene, dial) {
  const rand = random(28471)
  scene.background = new T.Color(0x748ea1)
  scene.fog = new T.FogExp2(0xb0dbff, 0.027)
  const sky = new T.TextureLoader().load(horizon)
  sky.colorSpace = T.SRGBColorSpace
  sky.wrapS = T.MirroredRepeatWrapping
  const envCanvas = document.createElement('canvas')
  envCanvas.width = 512
  envCanvas.height = 256
  const env = new T.CanvasTexture(envCanvas)
  env.colorSpace = T.SRGBColorSpace
  env.mapping = T.EquirectangularReflectionMapping
  const lightProbe = new Image()
  lightProbe.onload = () => {
    envCanvas.getContext('2d').drawImage(lightProbe, 0, 0, 512, 256)
    env.needsUpdate = true
    env.needsPMREMUpdate = true
    scene.environment = env
    scene.environmentIntensity = 0.34
  }
  lightProbe.src = horizon

  const moon = new T.DirectionalLight(0xffefcd, 3.25)
  moon.position.set(-15, 22, -10)
  scene.add(moon.target)
  moon.castShadow = true
  moon.shadow.mapSize.set(1024, 1024)
  Object.assign(moon.shadow.camera, {
    left: -17,
    right: 17,
    top: 17,
    bottom: -17,
    near: 1,
    far: 68,
  })
  moon.shadow.camera.updateProjectionMatrix()
  moon.shadow.normalBias = 0.04
  moon.shadow.radius = 2.4
  scene.add(moon, new T.HemisphereLight(0xc4e7ff, 0xad94c8, 1.64))
  const key = new T.DirectionalLight(0xfff4e6, 1.38)
  key.position.set(6, 9, 10)
  scene.add(key, key.target)
  const cold = new T.PointLight(0x53cfff, 24, 7)
  cold.position.set(-1, 3, -2)
  scene.add(cold)
  const grit = new T.TextureLoader().load(slate)
  grit.colorSpace = T.NoColorSpace
  grit.wrapS = grit.wrapT = T.MirroredRepeatWrapping
  grit.anisotropy = 4
  const rough = texture()
  const ground = new T.PlaneGeometry(terrainWidth, terrainWidth, terrainSteps, terrainSteps)
  ground.rotateX(-Math.PI / 2)
  const pos = ground.attributes.position,
    colors = [],
    color = new T.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i)
    pos.setY(i, elevation(x, z))
    const road = Math.min(
      Math.abs(x + Math.sin(0.13 * z) * 2),
      Math.abs(z - 2 * Math.sin(0.124 * x)),
      Math.abs(x + z) * 0.64,
    )
    color.set(x < -22 ? 0xabe6aa : z > 25 ? 0xffc1b9 : 0xc9e9fe)
    color
      .lerp(new T.Color(0xffe8cf), Math.max(0, 1 - road / 3))
      .multiplyScalar(0.87 + rand() * 0.12)
    colors.push(...color.toArray())
  }
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  ground.computeVertexNormals()
  const floorMap = new T.TextureLoader().load(slate)
  floorMap.wrapS = floorMap.wrapT = T.MirroredRepeatWrapping
  floorMap.anisotropy = 4
  floorMap.repeat.set(46, 46)
  const floor = new T.Mesh(
    ground,
    new T.MeshStandardMaterial({
      map: floorMap,
      vertexColors: true,
      bumpMap: floorMap,
      bumpScale: 0.024,
      roughnessMap: rough,
      roughness: 0.51,
      metalness: 0.05,
      envMap: env,
      envMapIntensity: 0.52,
    }),
  )
  floor.receiveShadow = true
  const atlas = new T.TextureLoader().load(facades)
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 4
  weatherFloor(floor.material, atlas, towns)
  const arena = observatory(floorMap, rough, env, sky, scene, dial, random(954))
  const dome = paintedSky(arena.vista)
  scene.add(dome, floor)
  const shapes = {
    ...vegetationShapes(),
    ice: new T.OctahedronGeometry(0.55),
    shrub: new T.OctahedronGeometry(0.58),
    halo: new T.TorusGeometry(1, 0.036, 6, 56),

    flame: new T.OctahedronGeometry(0.55),
    block: new T.BoxGeometry(),
    crystal: new T.OctahedronGeometry(0.55),
    spire: new T.ConeGeometry(0.52, 1, 8),
    pine: new T.ConeGeometry(0.56, 1, 6),
    rock: new T.DodecahedronGeometry(0.55),
    tower: new T.CylinderGeometry(0.5, 0.55, 1, 10),
    light: new T.BoxGeometry(),
  }
  const batches = {},
    matrix = new T.Object3D()
  const add = append.bind(null, null)
  function append(fixture, type, c, x, y, z, w, h, d, rot = 0, tilt = 0) {
    if (type === 'flowers') {
      // Spatial variation consumes neither the placement nor the fixture RNG.
      const patch = 0.5 + 0.5 * Math.sin(x * 0.79 + Math.sin(z * 1.17) + z * 0.37)
      c = patch < 0.34 ? 0xd6c5dc : patch < 0.7 ? 0xeddfbf : 0xc5b7d1
      h *= 0.74 + patch * 0.59
    }
    matrix.position.set(x, y, z)
    matrix.rotation.set(0, rot, tilt)
    matrix.scale.set(w, h, d)
    matrix.updateMatrix()
    ;(batches[type] ??= []).push([matrix.matrix.clone(), new T.Color(c), fixture])
  }
  const stone = 0xe6d6bd,
    iron = 0x3a5c87,
    rim = 0xf6af55
  function turret(x, z, w, h, red = false) {
    const y = elevation(x, z) - 1
    add('tower', stone, x, y + h / 2, z, w, h, w)
    for (const scale of [0.22, 0.69, 0.9, 0.96, 1])
      add('tower', iron, x, y + h * scale, z, w * 1.16, 0.23, w * 1.16)
    add('spire', red ? 0x662c36 : 0x34658e, x, y + 1.26 * h, z, 1.28 * w, 0.55 * h, 1.28 * w)
    add('crystal', rim, x, y + 1.56 * h, z, 0.23, 0.23 * h, 0.23)
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10,
        dx = Math.sin(a) * w * 0.5,
        dz = Math.cos(a) * w * 0.5
      add('block', stone, x + dx, y + h, z + dz, 0.18 * w, 0.13 * h, 0.18 * w, a)
      add('spire', iron, x + dx, y + h * 1.12, z + dz, 0.2 * w, h * 0.2, 0.2 * w)
      for (const k of [0.42, 0.77])
        add(
          'light',
          red ? 0xff3321 : 0xffb957,
          x + dx,
          y + h * k,
          z + dz,
          0.08 * w,
          0.105 * h,
          0.1 * w,
          a,
        )
    }
  }
  for (let i = 0; i < 125; i++) {
    const a = i * 2.4,
      r = 119 + rand() * 17,
      h = 3 + rand() * 12
    add(
      'spire',
      0x333842,
      Math.cos(a) * r,
      h * 0.28,
      Math.sin(a) * r,
      13 + rand() * 24,
      h,
      25,
      a,
      rand() * 0.37,
    )
  }
  function arch(x, z, w, h) {
    const y = elevation(x, z)
    for (const s of [-1, 1]) {
      const X = x + s * w
      add('block', stone, X, y + h / 2 - 0.45, z, 1.2, h + 1, 1.34)
      add('block', iron, X, y + h * 0.85, z, 1.55, 0.32, 1.7)
      add('spire', iron, X, y + h + 1.7, z, 1.53, 3.6, 1.53)
      add('block', stone, x + s * w * 0.55, y + h, z, 1, 1.65 * w, 1, s * 0.0, s * 0.78)
      add('block', rim, x + s * w * 0.55, y + h + 0.64, z, 0.22, 1.65 * w, 1.05, 0, s * 0.78)
      add('block', 0x80192d, X, y + h * 0.56, z + 0.72, 0.72, h * 0.51, 0.05)
      add('light', 0xffc477, X, y + h * 0.66, z + 0.78, 0.06, h * 0.12, 0.04)
    }
    add('crystal', rim, x, y + h + w * 0.62, z, 1.6, 2.7, 1.7)
    add('crystal', 0xe79350, x, y + h + w * 0.62, z + 0.74, 0.44, 1.09, 0.43)
  }
  for (const [name, x, z] of landmarks.slice(1)) {
    if (name !== 'The Pale Keep') {
      monument([name, x, z], add, elevation, random(913 + x * 33 + z))
      continue
    }
    for (let i = -2; i <= 2; i++) {
      const h = 17 - Math.abs(i) * 2.9 + rand() * 2.5
      turret(x + i * 4, z - 6 + Math.abs(i) * 3, i === 0 ? 5 : 3, h, x > 0)
    }
    arch(x, z + 4, 3, 6)
    for (const s of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const v = z + 2 + j * 4,
          h = 4 + j * 0.3
        add('tower', 0xc7caef, x + s * 6, h / 2 - 1, v, 1, h + 2, 1)
        add('tower', rim, x + s * 6, h, v, 1.5, 0.21, 1.5)
        add('crystal', 0x559ccf, x + s * 6, h + 1, v, 1, 2, 1)
        add('flame', 0x98efff, x + s * 6, h + 1, v, 1.08, 1.23, 1.08)
      }
  }
  arch(-3, -16, 3.4, 7)
  arch(11, 12, 2.9, 5)
  const outer = landmarks.slice(1)
  const nearSquare = (x, z, r) => towns.some((t) => Math.hypot(x - t.x, z - t.z) < r)
  for (let i = 0; i < 740; i++) {
    const x = rand() * 216 - 108,
      z = rand() * 216 - 108
    if (nearSquare(x, z, 11)) continue
    if (outer.some(([, a, b]) => Math.hypot(x - a, z - b) < 13)) continue
    if (Math.abs(x) < 5 || Math.abs(z) < 5 || Math.abs(x + z) < 4 || Math.hypot(x, z) < 12) continue
    const y = elevation(x, z),
      h = 1.7 + rand() ** 2 * 7
    // Consume the placement roll before trimming the town verge. Otherwise
    // changing a single rock also re-rolls the forest and ruins downstream.
    const spruce = rand() < 0.64
    if (nearSquare(x, z, 14.4 + (spruce ? 0.32 : 0.56) * h)) continue
    if (spruce) {
      const tint = x > 22 ? 0xd68573 : z < -45 && x < -35 ? 0xc9dee3 : 0xb6ffb3
      add('spruce', tint, x, y, z, h, h, h, i)
    } else add('rock', 0x8e9699, x, y, z, h * 0.86, h * 0.65, h, i)
  }
  for (let i = 0; i < 2100; i++) {
    const x = (rand() - 0.5) * 150,
      z = (rand() - 0.5) * 150
    if (Math.hypot(x, z) < 3) continue
    const size = 0.12 + rand() ** 3 * 0.72
    const shade = rand() > 0.38 ? 0xb2b5a0 : 0x949683
    if (nearSquare(x, z, 8)) continue
    add(
      'rock',
      shade,
      x,
      elevation(x, z),
      z,
      size,
      size * 0.5,
      size * 0.83,
      i,
    )
  }
  function verge(type, color, x, y, z, ...args) {
    if (!nearSquare(x, z, 8)) add(type, color, x, y, z, ...args)
  }
  groundCover(verge, elevation, rand, random(7351))
  const fixtures = [],
    gateFires = []
  function roadFixture(x, y, z, radius, height) {
    const bounds = new T.Box3(
      new T.Vector3(x - radius, y - 0.5, z - radius),
      new T.Vector3(x + radius, y + height, z + radius),
    )
    const fixture = { bounds, parts: [], visible: true }
    fixtures.push(fixture)
    return fixture
  }
  function brazier(x, y, z, gate) {
    const fixture = roadFixture(x, y, z, gate ? 2 : 1.6, 4.7)
    const part = append.bind(null, fixture)
    part('block', stone, x, y + 0.42, z, 1, 1.5, 1)
    part('tower', iron, x, y + 1.28, z, 1.43, 0.26, 1.43)
    part('crystal', rim, x, y + 1.6, z, 1.23, 0.72, 1.23)
    // Scale the flame about the bowl lip while keeping hearth's world-space
    // coordinates for its distance check and billboard orientation.
    const fire = new T.Group()
    const scale = 0.57
    fire.scale.setScalar(scale)
    fire.position.set(x, y + 1.62, z).multiplyScalar(1 - scale)
    scene.add(fire)
    fixture.burn = hearth(fire, x, y, z)
    if (gate) gateFires.push(fixture)
    return part
  }
  function column(x, y, z, height) {
    return append.bind(null, roadFixture(x, y, z, 1.2, height + 4.5))
  }
  settlements(add, elevation, towns, (x, y, z, h, radius = 2.5) =>
    append.bind(null, roadFixture(x, y, z, radius, h)),
  )
  const houses = townHouses(scene, towns, elevation, houseMaterial(atlas))
  shadeFoundations(ground, houses.homes)
  const instruments = townInstruments(scene, towns, elevation)
  furnish(add, rand, elevation, brazier, column)
  const hidden = new T.Matrix4().makeScale(0, 0, 0)
  const sight = visibility()
  const terrain = []
  const leafMap = canopyMap()
  for (const [type, items] of Object.entries(batches)) {
    const mat = shapes[type].hasAttribute('color')
      ? new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
      : ['light', 'flame'].includes(type)
        ? new T.MeshBasicMaterial()
        : type === 'ice'
          ? new T.MeshStandardMaterial({
              flatShading: true,
              emissive: 0x124c6c,
              roughness: 0.23,
              metalness: 0.05,
            })
          : new T.MeshLambertMaterial({ map: grit, flatShading: true })
    if (type === 'crown' || type === 'spruce') {
      mat.map = leafMap
      mat.alphaTest = 0.37
    }
    const fixtureMaterial = items.some((item) => item[2]) ? mat.clone() : null
    mat.onBeforeCompile = sight.compile
    const groups = new Map()
    for (const item of items) {
      const [m] = item
      const key =
        Math.floor(m.elements[12] / 32) +
        ',' +
        Math.floor(m.elements[14] / 32) +
        (item[2] ? '/fixture' : '')
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(item)
    }
    for (const group of groups.values()) {
      const batch = new T.InstancedMesh(
        shapes[type],
        group[0][2] ? fixtureMaterial : mat,
        group.length,
      )
      group.forEach(([matrix, color, fixture], i) => {
        batch.setMatrixAt(i, matrix)
        batch.setColorAt(i, color)
        if (fixture) fixture.parts.push({ batch, i, matrix })
      })
      batch.castShadow = ['tower', 'spire', 'crown', 'spruce'].includes(type)
      batch.computeBoundingSphere()
      batch.userData.viewDistance = ['sedge', 'rosette', 'fern', 'flowers'].includes(type) ? 34 : 69
      terrain.push(batch)
      scene.add(batch)
    }
  }
  const court = overlook(grit, random(6529))
  scene.add(court.root)
  const halo = document.createElement('canvas')
  halo.width = halo.height = 128
  const brush = halo.getContext('2d'),
    gradient = brush.createRadialGradient(64, 64, 1, 64, 64, 64)
  gradient.addColorStop(0, '#fffddf')
  gradient.addColorStop(0.13, '#ffa536ce')
  gradient.addColorStop(0.45, '#ff541436')
  gradient.addColorStop(1, '#fd3b0000')
  brush.fillStyle = gradient
  brush.fillRect(0, 0, 128, 128)
  const glow = new T.SpriteMaterial({
    map: new T.CanvasTexture(halo),
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  gateFires.forEach((fixture) => {
    const { x, z } = fixture.bounds.getCenter(new T.Vector3())
    const fire = new T.Sprite(glow)
    fire.scale.set(4.4, 4.4, 1)
    fire.position.set(x, elevation(x, z) + 2, z + 0.25)
    fixture.halo = fire
    scene.add(fire)
    const l = new T.PointLight(0xff882f, 6, 7)
    l.position.set(x, elevation(x, z) + 2.2, z)
    scene.add(l)
    fixture.light = l
    fixture.intensity = l.intensity
  })
  const points = new T.BufferGeometry()
  const fire = Float32Array.from({ length: 3300 }, () => rand() * 34 - 17)
  points.setAttribute('position', new T.BufferAttribute(fire, 3))
  const embers = new T.Points(
    points,
    new T.PointsMaterial({
      color: 0xffb15a,
      map: glow.map,
      depthWrite: false,
      size: 0.042,
      transparent: true,
      opacity: 0.9,
      blending: T.AdditiveBlending,
    }),
  )
  scene.add(embers)
  return {
    env,
    floor,
    setLights: instruments.setLights,
    beginView: sight.beginView,
    reveal: sight.reveal,
    aimArena: arena.aim,
    update(camera, dt, preview, player, battle, inspecting, terraceRise) {
      scene.fog.density = battle ? 0.013 : 0.024
      const red = Math.min(1, Math.max(0, (player.x - 8) / 26))
      const frost = Math.min(1, Math.max(0, (-player.z - 12) / 45))
      scene.fog.color
        .set(0x9ecbec)
        .lerp(new T.Color(0xf6aea2), red)
        .lerp(new T.Color(0xc1f2ff), frost)
      arena.set(battle, red, frost, dt)
      if (battle) scene.fog.color.set(0x93c8eb)
      // Focus the same shadow map on the row of boots in the portrait.
      // Restore its full range when the camera leaves the terrace.
      const radius = preview ? 3.5 : battle ? 11 : 17
      const shadow = moon.shadow.camera
      if (shadow.right !== radius) {
        shadow.left = shadow.bottom = -radius
        shadow.right = shadow.top = radius
        moon.shadow.normalBias = preview ? 0.008 : battle ? 0.018 : 0.04
        shadow.updateProjectionMatrix()
      }
      moon.color.set(0xfff1ce).lerp(new T.Color(0xffbc87), red * 0.6)
      if (battle) {
        arena.light(moon, key, cold)
      } else {
        moon.target.position.copy(player)
        moon.position.set(player.x - 15, player.y + 22, player.z - 10)
        key.target.position.copy(player)
        key.position.set(player.x + 7, player.y + 11, player.z + 12)
        cold.position.set(player.x - 1, player.y + 3, player.z - 2)
      }
      cold.intensity = battle ? 22 : preview ? 6 : 4
      for (const batch of terrain) {
        const sphere = batch.boundingSphere
        batch.visible =
          !preview &&
          !battle &&
          sphere.center.distanceToSquared(camera.position) <
            (sphere.radius + batch.userData.viewDistance) ** 2
      }
      houses.update(camera, !preview && !battle, sight)
      instruments.update(camera, dt, !preview && !battle, sight, player)
      for (const fixture of fixtures) {
        const visible = !preview && !battle && !sight.obstructs(fixture.bounds)
        if (visible !== fixture.visible) {
          fixture.visible = visible
          for (const { batch, i, matrix } of fixture.parts) {
            batch.setMatrixAt(i, visible ? matrix : hidden)
            batch.instanceMatrix.needsUpdate = true
          }
        }
        fixture.burn?.(camera, dt, visible)
        if (fixture.halo) {
          fixture.halo.visible = visible
          fixture.halo.scale.setScalar(1.8)
          fixture.halo.material.opacity = 0.24
          if (dt) fixture.intensity = 5 + 2 * rand()
          fixture.light.intensity = visible ? fixture.intensity : 0
        }
      }
      court.root.visible = preview
      floor.visible = !preview && !battle
      dome.material.uniforms.opening.value = preview || battle ? 1 : 0
      dome.visible = !preview || !court.frame(camera, dt, inspecting, terraceRise)
      embers.visible = !preview
      dome.position.copy(camera.position)
      embers.position.copy(camera.position)
      for (let i = 1; i < fire.length; i += 3) fire[i] = fire[i] > 16 ? -16 : fire[i] + dt * 0.42
      points.attributes.position.needsUpdate = true
    },
  }
}
