// Service scenery is built once in local coordinates. Each fixed assembly is a
// single vertex-coloured mesh; only the survey needle has a separate pivot.
import { twoLights } from './two-lights.mjs'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const oak = 0x5c3933,
  iron = 0x34404d,
  brass = 0xd5a356,
  edge = 0xf5d49a
const russet = 0xa94132,
  linen = 0xf0d6ad,
  stone = 0x9e8d83,
  moss = 0x526951
const up = new T.Vector3(0, 1, 0)

function workshop(material) {
  const parts = []
  function put(shape, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape
    if (g !== shape) shape.dispose()
    g.deleteAttribute('uv')
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    const rgb = new T.Color(color)
    const colors = new Float32Array(g.attributes.position.count * 3)
    const pos = g.attributes.position
    const tint = new T.Color()
    for (let i = 0; i < pos.count; i++) {
      // Patina pools above the flared lip. On cloth and parchment the
      // lower fold is a slightly cooler, deeper version of the same dye.
      const height = pos.getY(i) - y
      let light = 1
      if (color === 0xb78852) {
        const angle = Math.atan2(pos.getX(i) - x, pos.getZ(i) - z)
        light =
          0.72 + 0.34 * Math.cos(angle - 0.4) - 0.24 * Math.exp(-((height - 0.32) ** 2) / 0.031)
      } else if (color === linen || color === russet || color === moss) {
        light = 1 + 0.19 * Math.tanh(height * 1.8)
      } else if (color === oak) {
        light = 0.93 + 0.11 * Math.tanh(height)
      }
      tint
        .copy(rgb)
        .multiplyScalar(light)
        .toArray(colors, i * 3)
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(g)
  }
  const box = (c, x, y, z, w, h, d, rx = 0) => put(new T.BoxGeometry(w, h, d), c, x, y, z, rx)
  function rod(c, a, b, radius, top = radius, sides = 10) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b)
    const axis = end.clone().sub(start)
    const g = new T.CylinderGeometry(top, radius, axis.length(), sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.normalize()))
    put(g, c, ...start.lerp(end, 0.5).toArray())
  }
  function badge(c, x, y, z, outer, inner) {
    put(new T.TorusGeometry(outer, inner, 4, 28), c, x, y, z)
  }
  function flag(c, x, y, w, h, z) {
    // Sewn swallowtail; a fixed fold gives the cloth depth in still air.
    const pts = [
      [0, 0, 0],
      [w * 0.55, 0, 0.075],
      [w, 0, 0],
      [0, -h, 0.1],
      [w * 0.51, -h * 0.72, 0.23],
      [w, -h * 0.95, 0.08],
    ]
    const g = new T.BufferGeometry()
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5].flatMap((i) => pts[i]),
        3,
      ),
    )
    g.computeVertexNormals()
    put(g, c, x, y, z)
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    for (const g of parts) g.dispose()
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  return { put, box, rod, badge, flag, finish }
}

function drill(w, foot) {
  const { box, rod, badge } = w
  // A raised archery butt with hoops of bound straw, a painted boss and
  // padded sparring arms. Both faces carry the target from opposing roads.
  foot(-0.61, 0)
  foot(0.61, 0)
  for (const x of [-0.61, 0.61]) {
    box(oak, x, 1.41, 0, 0.22, 2.86, 0.25)
    box(brass, x, 0.62, 0, 0.25, 0.09, 0.28)
  }
  rod(iron, [-1.53, 1.56, 0], [1.53, 1.56, 0], 0.09)
  for (const s of [-1, 1]) {
    rod(russet, [s * 0.96, 1.56, 0], [s * 1.51, 1.56, 0], 0.16, 0.13)
    for (const x of [1.04, 1.39]) rod(linen, [s * x, 1.56, 0], [s * (x + 0.055), 1.56, 0], 0.158)
  }
  rod(oak, [0, 2.78, -0.21], [0, 2.78, 0.21], 1.08, 1.08, 36)
  for (const s of [-1, 1]) {
    const z = s * 0.23
    rod(0xc28a50, [0, 2.78, z], [0, 2.78, z + s * 0.035], 1.01, 1.01, 36)
    badge(russet, 0, 2.78, z + s * 0.05, 0.72, 0.075)
    badge(edge, 0, 2.78, z + s * 0.05, 0.91, 0.026)
    for (let i = 0; i < 16; i++) {
      const angle = (i * Math.PI) / 8
      rod(
        linen,
        [0.84 * Math.cos(angle), 2.78 + 0.84 * Math.sin(angle), z + s * 0.05],
        [0.94 * Math.cos(angle + 0.03), 2.78 + 0.94 * Math.sin(angle + 0.03), z + s * 0.05],
        0.013,
        0.012,
        4,
      )
    }
    rod(russet, [0, 2.78, z], [0, 2.78, z + s * 0.08], 0.34, 0.33, 24)
    rod(brass, [0, 2.78, z + s * 0.08], [0, 2.78, z + s * 0.15], 0.15, 0.08)
  }
}

function survey(w, foot) {
  const { box, rod } = w
  foot(0, 0)
  rod(oak, [0, 0, 0], [0, 2.99, 0], 0.19, 0.12)
  for (const y of [0.55, 1.9, 2.56, 2.86]) rod(brass, [0, y, 0], [0, y + 0.11, 0], 0.19, 0.2)
  // Route engraving and brass pins lie on the same sloped field board.
  const tilt = -0.36,
    boardY = 1.13
  const point = (x, y, h) => [
    x,
    boardY + y * Math.cos(tilt) - h * Math.sin(tilt),
    0.29 + y * Math.sin(tilt) + h * Math.cos(tilt),
  ]
  box(iron, 0, boardY, 0.29, 2.38, 1.49, 0.16, tilt)
  box(linen, ...point(0, 0, 0.096), 2.21, 1.32, 0.06, tilt)
  // Engrave the watershed beneath the marked trails and orient the map
  // with a small brass compass rose set into the north-west corner.
  for (const ridge of [
    [
      [-0.96, -0.16],
      [-0.68, 0.02],
      [-0.45, -0.025],
      [-0.19, 0.12],
      [0.02, 0.09],
    ],
    [
      [-0.92, -0.26],
      [-0.66, -0.065],
      [-0.43, -0.12],
      [-0.21, 0.03],
    ],
    [
      [0.22, -0.41],
      [0.42, -0.25],
      [0.58, -0.31],
      [0.76, -0.15],
      [0.98, -0.22],
    ],
  ]) {
    ridge
      .slice(1)
      .forEach(([x, y], i) =>
        rod(0xb6a180, point(...ridge[i], 0.133), point(x, y, 0.133), 0.011, 0.011, 4),
      )
  }
  for (const [dx, dy] of [
    [0, 0.16],
    [0.12, 0],
    [0, -0.1],
    [-0.12, 0],
  ]) {
    rod(brass, point(-0.85, 0.43, 0.15), point(-0.85 + dx, 0.43 + dy, 0.15), 0.039, 0.004, 4)
  }
  for (const [route, color] of [
    [
      [
        [-0.92, -0.44],
        [-0.52, -0.14],
        [-0.12, -0.21],
        [0.32, -0.12],
        [0.83, 0.37],
      ],
      russet,
    ],
    [
      [
        [-0.93, 0.38],
        [-0.62, 0.23],
        [-0.17, 0.32],
        [0.32, -0.12],
        [0.85, -0.33],
      ],
      moss,
    ],
  ]) {
    route
      .slice(1)
      .forEach(([x, y], i) => rod(color, point(...route[i], 0.14), point(x, y, 0.14), 0.026))
    for (const [x, y] of route) rod(brass, point(x, y, 0.14), point(x, y, 0.19), 0.052)
  }
}

function needle(w) {
  const { rod, flag, put } = w
  rod(brass, [-1.65, 0, 0], [1.22, 0, 0], 0.064)
  rod(edge, [1.05, 0, 0], [1.74, 0, 0], 0.24, 0.008, 4)
  for (const z of [-0.035, 0.035]) {
    flag(moss, -1.48, 0.49, 0.77, 0.44, z)
    flag(0x9ab57c, -1.48, -0.03, 0.77, 0.43, z)
  }
  put(new T.TorusGeometry(0.46, 0.046, 6, 32), brass, 0, 0, 0)
  rod(edge, [0, -0.38, 0], [0, 0.69, 0], 0.055, 0.012)
}

function belfry(w, foot) {
  const { box, rod, put, flag } = w
  // Hang the bell within reach on the level terrace. The yoke sits
  // below the braces and leaves the lip clear from the incoming road.
  const lip = 1.1
  for (const x of [-1.46, 1.46]) {
    foot(x, 0)
    box(oak, x, 1.91, 0, 0.32, 3.92, 0.45)
    for (const y of [0.54, 2.21, 3.5]) box(brass, x, y, 0, 0.36, 0.115, 0.49)
    rod(iron, [x, 2.41, 0], [x * 0.48, 3.53, 0], 0.105)
  }
  box(iron, 0, 3.65, 0, 4.17, 0.35, 0.55)
  box(brass, 0, 3.86, 0, 4.33, 0.09, 0.62)
  for (const side of [-1, 1]) rod(iron, [side * 0.36, lip + 1.38, 0], [side * 0.51, 3.6, 0], 0.049)
  box(oak, 0, lip + 1.36, 0, 1.08, 0.21, 0.31)
  rod(brass, [0, lip + 1.19, 0], [0, lip + 1.53, 0], 0.13)
  const profile = [
    [0.02, 0],
    [0.69, 0],
    [0.86, 0.06],
    [0.84, 0.18],
    [0.69, 0.3],
    [0.56, 0.65],
    [0.48, 1.06],
    [0.37, 1.22],
    [0.14, 1.28],
    [0.02, 1.28],
  ]
  put(
    new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      28,
    ),
    0xb78852,
    0,
    lip,
    0,
  )
  for (const [y, r] of [
    [lip + 0.11, 0.845],
    [lip + 0.32, 0.69],
    [lip + 0.99, 0.51],
  ]) {
    put(new T.TorusGeometry(r, 0.035, 4, 24), edge, 0, y, 0, Math.PI / 2)
  }
  rod(iron, [0, lip - 0.33, 0], [0, lip + 0.02, 0], 0.09)
  put(new T.SphereGeometry(0.176, 12, 8), brass, 0, lip - 0.33, 0)
  // Cast lozenges break the skirt where the lip flares into the mouth.
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6
    put(
      new T.OctahedronGeometry(0.087),
      brass,
      0.64 * Math.sin(a),
      lip + 0.4,
      0.64 * Math.cos(a),
      0,
      a,
    )
  }
  for (const x of [-2.04, 1.58]) {
    flag(russet, x, 3.47, 0.47, 2.28, 0.15)
    flag(brass, x + 0.08, 3.39, 0.115, 1.62, 0.19)
  }
}

export function townInstruments(scene, towns, ground) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.16,
    side: T.DoubleSide,
  })
  const sites = [
    [-6.89, -4.88, 0.9],
    [-6.25, -3.82, 0.98],
    [9.15, 5.55, -2.03],
  ]
  const fixtures = towns.map(({ x, z }, i) => {
    const [dx, dz, yaw] = sites[i]
    const root = new T.Group()
    root.position.set(x + dx, ground(x + dx, z + dz), z + dz)
    root.rotation.y = yaw
    const w = workshop(material)
    const foot = (u, v) => {
      const fx = root.position.x + u * Math.cos(yaw) + v * Math.sin(yaw)
      const fz = root.position.z - u * Math.sin(yaw) + v * Math.cos(yaw)
      const bottom = ground(fx, fz) - root.position.y - 0.35
      const top = Math.max(0.24, bottom + 0.66)
      w.box(stone, u, (bottom + top) / 2, v, 0.7, top - bottom, 0.74)
      w.box(iron, u, top, v, 0.64, 0.1, 0.69)
    }
    ;[drill, survey, belfry][i](w, foot)
    root.add(w.finish())
    let vane
    if (i === 1) {
      const rotating = workshop(material)
      needle(rotating)
      vane = rotating.finish()
      vane.position.y = 3.06
      root.add(vane)
    }
    scene.add(root)
    // The needle sweeps horizontally; include its full arc in the bound.
    const bounds = new T.Box3().setFromObject(root)
    if (vane)
      for (const delta of [-1.85, 1.85]) {
        bounds.expandByPoint(
          new T.Vector3(
            root.position.x + delta,
            root.position.y + vane.position.y,
            root.position.z + delta,
          ),
        )
      }
    return { root, bounds, vane }
  })
  const stand = twoLights(scene, ground, workshop(material))
  let time = 0
  return {
    fixtures,
    setLights: stand.setLights,
    update(camera, dt, field, sight, player = camera.position) {
      stand.update(player, dt, field, sight)
      time += dt
      for (const { root, bounds, vane } of fixtures) {
        root.visible =
          field &&
          camera.position.distanceToSquared(root.position) < 58 ** 2 &&
          !sight.obstructs(bounds)
        if (vane && root.visible)
          vane.rotation.y = -0.2 + 0.27 * Math.sin(time * 0.51) + 0.08 * Math.sin(time * 0.99)
      }
    },
  }
}
