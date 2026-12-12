import * as T from 'three'

// One building is one mesh. Roof, windows and metalwork share both its
// depth bounds and the player's visibility decision when walking behind it.
const windowArch = 0,
  shutters = 1,
  door = 2,
  plaster = 3,
  slate = 4,
  oak = 5,
  stone = 6,
  paving = 7,
  paint = -1
const dark = 0x422f38,
  gilt = 0xe4b666,
  cream = 0xebd4b2,
  iron = 0x30384b
const styles = [
  { roof: 0x3d597f, rail: 0x274364, flag: 0x9d3c34, wall: 0xf5f6ff, trim: gilt },
  { roof: 0x3e7266, rail: 0x37594c, flag: 0x2a6b62, wall: 0xefe9d5, trim: 0xd4b16e },
  { roof: 0xad5546, rail: 0x693538, flag: 0xbc532d, wall: 0xffdbbb, trim: 0xf0bb63 },
]

export function houseMaterial(atlas) {
  const mat = new T.MeshLambertMaterial({ map: atlas, vertexColors: true, side: T.DoubleSide })
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec3 dyed = texture2D(map, vMapUv).rgb;
      if(vMapUv.x<0.0) dyed=vec3(1.);
      else if(vMapUv.x<.25 && vMapUv.y<.5) {
        // Retain the chipped edges and shadows when glazing regional tile.
        dyed=vec3(.16 + 3.2*dyed.b + 1.2*dyed.g);
      }
      diffuseColor.rgb*=dyed;
      if(vMapUv.x>0. && vMapUv.x<.5 && vMapUv.y>.5) {
        float amber=smoothstep(.16,.62,dyed.r-dyed.b);
        totalEmissiveRadiance+=vec3(.27,.107,.021)*amber;
      }
    `,
    )
  }
  return mat
}

function joinery() {
  const positions = [],
    colors = [],
    uv = [],
    faces = []
  const pigment = new T.Color()
  // A quarter turn around the building rather than four subtly different
  // wall functions. Positive Z always faces the square in the first bay.
  const turn = (side, x, y, z) =>
    side === 1 ? [z, y, -x] : side === 2 ? [-x, y, -z] : side === 3 ? [-z, y, x] : [x, y, z]
  function face(tile, color, quad, rect = [0, 0, 1, 1], light = [1, 1, 1, 1]) {
    const offset = positions.length / 3
    pigment.set(color)
    const [l, b, r, t] = rect
    for (let i = 0; i < 4; i++) {
      positions.push(...quad[i])
      const value = light[i]
      colors.push(pigment.r * value, pigment.g * value, pigment.b * value)
      const u = i === 0 || i === 3 ? l : r,
        v = i < 2 ? b : t
      // Sample into the painted gutter so neighbouring cells stay out
      // of the lower mips. Solid trim uses a sentinel outside the atlas.
      uv.push(
        tile < 0 ? -1 : ((tile % 4) + 0.019 + 0.962 * u) / 4,
        tile < 0 ? 0 : (1 - Math.floor(tile / 4) + 0.016 + 0.968 * v) / 2,
      )
    }
    faces.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3)
  }
  function bay(side) {
    const p = (...v) => turn(side, ...v)
    function panel(tile, color, x, bottom, z, w, h, light, rect) {
      face(
        tile,
        color,
        [
          p(x - w / 2, bottom, z),
          p(x + w / 2, bottom, z),
          p(x + w / 2, bottom + h, z),
          p(x - w / 2, bottom + h, z),
        ],
        rect,
        light,
      )
    }
    function beam(color, x, y, z, w, h, d, angle = 0, tile = paint) {
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const point = (dx, dy, dz) =>
        p(x + (dx * w * c - dy * h * s) / 2, y + (dx * w * s + dy * h * c) / 2, z + (dz * d) / 2)
      const a = point(-1, -1, 1),
        b = point(1, -1, 1),
        c1 = point(1, 1, 1),
        d1 = point(-1, 1, 1)
      const e = point(-1, -1, -1),
        f = point(1, -1, -1),
        g = point(1, 1, -1),
        j = point(-1, 1, -1)
      face(tile, color, [a, b, c1, d1])
      face(tile, color, [f, e, j, g])
      face(tile, color, [b, f, g, c1])
      face(tile, color, [e, a, d1, j])
      face(tile, color, [d1, c1, g, j])
      face(tile, color, [e, f, b, a], undefined, [0.47, 0.47, 0.47, 0.47])
    }
    return { p, panel, beam, face }
  }
  function finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setIndex(faces)
    g.computeVertexNormals()
    g.computeBoundingBox()
    return g
  }
  return { bay, finish }
}

// The carved surround protrudes from the plaster. A separate sill and
// hood catch light along the opening, even far off the facade's normal.
function windowBay({ panel, beam }, style, x, y, depth, width, h, green) {
  const z = depth + 0.045
  panel(paint, dark, x, y - 0.055, z - 0.01, width + 0.12, h + 0.12)
  panel(green ? shutters : windowArch, 0xfff4d9, x, y, z, width, h, [0.78, 0.86, 1.08, 1.03])
  beam(style.rail, x, y - 0.055, z + 0.035, width + 0.24, 0.105, 0.23)
  beam(cream, x, y + 0.005, z + 0.046, width + 0.17, 0.052, 0.238)
  beam(style.rail, x, y + h + 0.04, z + 0.005, width + 0.2, 0.12, 0.21)
  for (const s of [-1, 1]) {
    beam(0x847982, x + (s * (width + 0.062)) / 2, y + h / 2, z - 0.04, 0.08, h, 0.14, 0, oak)
    beam(style.trim, x + s * 0.35 * width, y - 0.143, z + 0.032, 0.093, 0.12, 0.14)
  }
}

function lantern({ beam, p, face }, style, x, y, z) {
  beam(dark, x, y + 0.165, z - 0.18, 0.072, 0.087, 0.49)
  beam(iron, x, y + 0.035, z, 0.026, 0.23, 0.027)
  const r = 0.123
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3,
      b = ((i + 1) * Math.PI) / 3
    const at = (v, h, f = 1) => p(x + Math.sin(v) * r * f, y + h, z + Math.cos(v) * r * f)
    face(paint, i % 2 ? 0xffbd55 : 0xffdd97, [
      at(a, -0.413),
      at(b, -0.413),
      at(b, -0.12),
      at(a, -0.12),
    ])
    face(paint, style.rail, [
      at(a, -0.12, 1.26),
      at(b, -0.12, 1.26),
      at(b, -0.018, 0.32),
      at(a, -0.018, 0.32),
    ])
  }
  beam(style.trim, x, y - 0.411, z, 0.23, 0.04, 0.23)
  beam(style.flag, x, y - 0.53, z, 0.039, 0.21, 0.039)
}

// Bow the awning between two brackets. Each scallop shares its top edge
// with its stripe and the lower gold band follows the cut of the cloth.
function market(bay, style, index, d) {
  const { p, panel, face, beam } = bay
  panel(paint, 0x352538, 0, 0.71, d + 0.035, 2.44, 1.78)
  const width = 2.74
  for (const s of [-1, 1]) {
    beam(0x836964, s * 1.223, 1.51, d + 0.09, 0.105, 2.1, 0.155, 0, oak)
    windowBay(bay, style, 0.56 * s, 1.065, d + 0.032, 0.836, 1.108, index === 0)
    beam(dark, 1.18 * s, 2.226, d + 0.39, 0.109, 0.143, 0.864)
  }
  beam(0x816576, 0, 0.793, d + 0.113, 2.77, 0.246, 0.377, 0, oak)
  beam(style.trim, 0, 0.922, d + 0.12, 2.827, 0.041, 0.411)
  const count = index === 0 ? 7 : 9
  const stripe = width / count
  for (let j = 0; j < count; j++) {
    const cloth = j % 2 === 0 ? style.flag : cream
    const pt = (u, t, fall = 0) =>
      p(
        (u + j) * stripe - width / 2,
        2.609 - 0.418 * t - 0.072 * Math.sin(Math.PI * t) - fall,
        d + 0.064 + 0.788 * t + 0.017 * fall,
      )
    for (let t of [0, 0.5])
      face(
        paint,
        cloth,
        [pt(0, t + 0.5), pt(1, t + 0.5), pt(1, t), pt(0, t)],
        undefined,
        [1, 0.96, 0.83, 0.79],
      )
    const drop = (u) => 0.084 + 0.08 * Math.sin(Math.PI * u)
    for (let i = 0; i < 4; i++) {
      const a = i / 4,
        b = (i + 1) / 4
      face(
        paint,
        cloth,
        [pt(a, 1, drop(a)), pt(b, 1, drop(b)), pt(b, 1), pt(a, 1)],
        undefined,
        [0.72, 0.81, 0.59, 0.63],
      )
      face(paint, gilt, [
        pt(a, 1, drop(a) + 0.018),
        pt(b, 1, drop(b) + 0.018),
        pt(b, 1, drop(b)),
        pt(a, 1, drop(a)),
      ])
    }
  }
}

function pennant(bay, style, x, y, z) {
  const { beam, face, p } = bay
  beam(style.rail, x, y, z - 0.073, 0.566, 0.085, 0.226)
  const pt = (u, v, front = 0) =>
    p(x + 0.408 * u, y - v - 0.028, z + 0.021 * Math.sin(6 * u + v * 4) + 0.039 * v + front)
  for (let i = 0; i < 4; i++) {
    const a = i / 4 - 0.5,
      b = a + 0.25
    const hem = (u) => 1.31 - 0.35 * Math.abs(u)
    face(
      paint,
      style.flag,
      [pt(a, hem(a)), pt(b, hem(b)), pt(b, 0), pt(a, 0)],
      undefined,
      [0.75, 1, 0.85, 0.66],
    )
    face(paint, style.trim, [
      pt(a, hem(a) + 0.043),
      pt(b, hem(b) + 0.043),
      pt(b, hem(b)),
      pt(a, hem(a)),
    ])
  }
  for (const direction of [-1, 1]) {
    const half = (u, v) => pt(u * direction, v, 0.029)
    // Split the open lozenge at its waist. A concave quad can fill its own cutout.
    for (const tip of [0.2, 0.94]) {
      const mid = (v) => (v + 0.57) / 2
      face(paint, style.trim, [
        half(0, tip),
        half(0.174, mid(tip)),
        half(0.316, 0.57),
        half(0.085, 0.57),
      ])
    }
  }
}

function facade(bay, style, town, index, side, w, d, b, h, up) {
  const { panel, beam } = bay
  const face = side === 0
  const wood = 0x86747a
  // Slight baked bounce light at the sill, shadow below the eave.
  panel(plaster, style.wall, 0, b, d, 2 * w, h, [0.83, 0.88, 0.61, 0.5])
  if (!up) {
    panel(stone, 0xbdc6d0, 0, -1.18, d + 0.019, 2 * w + 0.04, 1.74, [0.31, 0.34, 0.96, 0.91])
    beam(style.rail, 0, 0.55, d + 0.03, 2 * w + 0.1, 0.107, 0.153)
  }
  for (const s of [-1, 1]) {
    beam(wood, s * (w - 0.034), b + h / 2, d, 0.14, h, 0.155, 0, oak)
    beam(
      style.rail,
      s * (w - 0.028),
      b + (up ? 0.2 : -0.39),
      d + 0.018,
      0.191,
      up ? 0.4 : 1.58,
      0.184,
    )
    beam(style.trim, s * (w - 0.028), b + 0.404, d + 0.015, 0.19, 0.038, 0.193)
    beam(style.rail, s * (w - 0.284), b + h - 0.33, d + 0.043, 0.117, 0.77, 0.122, s * 0.82)
  }
  beam(style.rail, 0, b + h - 0.09, d, 2 * w + 0.27, 0.184, 0.245)
  beam(style.trim, 0, b + h - 0.201, d + 0.023, 2 * w + 0.194, 0.041, 0.196)
  if (face && !up && (index === 0 || index === 1)) market(bay, style, index, d)
  else if (face && !up) {
    const left = index === 4 ? 0 : -0.33
    const doorH = 2.34
    panel(door, 0xf4efec, left, 0.091, d + 0.116, 1.57, doorH, [0.76, 0.76, 1, 1])
    beam(0xb9bccb, left, -0.215, d + 0.158, 1.79, 0.63, 0.43, 0, paving)
    beam(0xe8ded2, left, 0.146, d + 0.108, 1.62, 0.104, 0.36, 0, stone)
    for (const s of [-1, 1]) beam(wood, left + s * 0.837, 1.23, d + 0.085, 0.139, 2.4, 0.19, 0, oak)
    beam(style.rail, left, 2.467, d + 0.12, 1.91, 0.128, 0.3)
    beam(style.trim, left, 2.542, d + 0.146, 1.98, 0.046, 0.355)
    if (index === 4) {
      for (const sign of [-1, 1]) {
        pennant(bay, style, sign * 1.25, 2.367, d + 0.168)
        lantern(bay, style, sign * 0.71, 2.389, d + 0.374)
      }
    } else {
      windowBay(bay, style, w - 0.56, 0.852, d, 0.676, 1.18, town === 1)
      lantern(bay, style, -w + 0.142, 2.293, d + 0.353)
    }
  } else {
    const twin = (face && index !== 2) || (side + index) % 3 === 1
    const tall = h > 2.8
    const sill = b + (tall ? 0.879 : 0.38)
    for (const s of twin ? [-1, 1] : [0])
      windowBay(
        bay,
        style,
        s * w * 0.45,
        sill,
        d,
        twin ? 0.82 : 1.13,
        tall ? 1.47 : 1.28,
        town === 1 || (index + side) % 4 === 2,
      )
    if (!twin) {
      for (const s of [-1, 1]) {
        const x = s * (w - 0.376)
        beam(style.rail, x, b + h * 0.5, d + 0.025, 0.083, h - 0.2, 0.113)
      }
    }
  }
}

function eaves(kit, style, w, d, y, rise, culmen, lift) {
  // Four continuous sloped panels. The short ends converge at the
  // ridge while the long sides retain a small raised spine.
  for (let s = 0; s < 4; s++) {
    const bay = kit.bay(s)
    const { p, face, beam } = bay
    const width = s % 2 ? d : w,
      depth = s % 2 ? w : d
    const end = s % 2 ? 0.014 : culmen
    const ridge = s % 2 ? culmen : 0
    function roof(u, v, offset = 0) {
      const x = (2 * u - 1) * T.MathUtils.lerp(width, end, v)
      const z = T.MathUtils.lerp(depth, ridge, v)
      const h =
        y + rise * (0.24 * v + 0.76 * v * v) + lift * (2 * u - 1) ** 4 * (1 - v) ** 2 + offset
      return p(x, h, z)
    }
    const count = 8
    const color = style.roof
    for (let i = 0; i < count; i++) {
      const a = i / count,
        b = (i + 1) / count
      for (let j = 0; j < 4; j++) {
        const l = j * 0.25,
          h = l + 0.25
        const u = i < 4 ? 2 * a : 2 * a - 1
        face(
          slate,
          color,
          [roof(a, l), roof(b, l), roof(b, h), roof(a, h)],
          [u, l, u + 0.25, h],
          [1, 0.91, 0.88, 0.94],
        )
      }
      const hem = (t, h) => roof(t, 0, h)
      face(paint, style.rail, [hem(a, -0.136), hem(b, -0.136), hem(b, -0.021), hem(a, -0.021)])
      face(paint, style.trim, [hem(a, -0.021), hem(b, -0.021), hem(b, 0.012), hem(a, 0.012)])
      face(oak, 0x675968, [
        hem(a, -0.136),
        hem(b, -0.136),
        p((2 * b - 1) * width, y - 0.24, depth - 0.51),
        p((2 * a - 1) * width, y - 0.24, depth - 0.51),
      ])
    }
    for (let i = 0; i < 4; i++) {
      const lo = i / 4,
        hi = lo + 0.25
      face(paint, style.trim, [
        roof(0, lo, 0.016),
        roof(0.022, lo, 0.018),
        roof(0.022, hi, 0.018),
        roof(0, hi, 0.016),
      ])
    }
    for (const a of [-1, 1]) {
      beam(style.rail, 0.62 * a * width, y - 0.18, depth - 0.346, 0.136, 0.172, 0.624)
      beam(style.trim, 0.62 * a * width, y - 0.18, depth - 0.027, 0.121, 0.107, 0.035)
    }
  }
  const { beam } = kit.bay(0)
  beam(iron, 0, y + rise + 0.03, 0, 2 * culmen + 0.28, 0.14, 0.184)
  beam(style.trim, 0, y + rise + 0.116, 0, 2 * culmen + 0.23, 0.034, 0.128)
  for (const sign of [-1, 1])
    beam(style.trim, sign * (culmen + 0.09), y + rise + 0.15, 0, 0.11, 0.32, 0.11, -sign * 0.61)
}

function house(town, index) {
  const kit = joinery(),
    style = styles[town]
  const tower = index === 4
  const double = tower || index === 0 || index === 2
  const w = tower ? 1.77 : 1.64,
    d = 1.32
  const wallH = tower ? 3.18 : 2.88
  const top = wallH + (double ? (tower ? 2.56 : 2.23) : 0)
  for (let s = 0; s < 4; s++) {
    const width = s % 2 ? d : w,
      depth = s % 2 ? w : d
    const wall = kit.bay(s)
    facade(wall, style, town, index, s, width, depth, 0, wallH, false)
    if (double) {
      const { beam } = wall
      beam(style.rail, 0, wallH + 0.046, depth, 2 * width + 0.285, 0.159, 0.279)
      facade(
        wall,
        style,
        town,
        index,
        s,
        width + 0.104,
        depth + 0.104,
        wallH + 0.11,
        top - wallH - 0.11,
        true,
      )
    }
  }
  const roofW = w + (double ? 0.558 : 0.424),
    roofD = d + (tower ? 0.587 : 0.46)
  eaves(
    kit,
    style,
    roofW,
    roofD,
    top + 0.128,
    tower ? 1.92 : 1.53,
    town === 1 ? 1.461 : town === 2 ? 0.43 : 0.93,
    town === 1 ? 0.33 : 0.19,
  )
  if (tower && town !== 1) {
    const y = top + 1.786
    // The dormer enters the hip below the roof line on every side.
    for (let s = 0; s < 4; s++) {
      const { beam } = kit.bay(s)
      beam(style.rail, 0, y - 0.36, 0.57, 1.35, 1.044, 0.19)
      beam(style.rail, 0, y + 0.11, 0.61, 1.53, 0.21, 0.25)
      beam(style.trim, 0, y + 0.26, 0.59, 1.4, 0.09, 0.21)
      beam(style.rail, 0.54, y + 0.8, 0.54, 0.14, 1.37, 0.14)
      beam(style.trim, 0.54, y + 1.35, 0.54, 0.22, 0.15, 0.22)
    }
    const { beam, face, p } = kit.bay(0)
    beam(style.rail, 0, y + 1.44, 0, 1.3, 0.15, 0.22)
    beam(style.trim, 0, y + 1.27, 0, 0.095, 0.32, 0.095)
    // The square's bell hangs from a crossbeam. A flared lip catches a
    // thin highlight above the clapper even in silhouette.
    const bell = [
      [0.068, 1.23],
      [0.205, 1.14],
      [0.261, 0.77],
      [0.349, 0.641],
      [0.349, 0.59],
      [0.292, 0.576],
    ]
    for (let i = 0; i < 12; i++) {
      const at = (n, [r, h]) =>
        p(r * Math.sin((n * Math.PI) / 6), y + h, r * Math.cos((n * Math.PI) / 6))
      for (let k = 1; k < bell.length; k++) {
        const a = bell[k],
          b = bell[k - 1]
        face(paint, k === 4 ? 0xffe095 : k === 5 ? dark : town === 0 ? 0xc78e53 : 0xe77b42, [
          at(i, a),
          at(i + 1, a),
          at(i + 1, b),
          at(i, b),
        ])
      }
    }
    beam(iron, 0, y + 0.651, 0, 0.076, 0.57, 0.076)
    beam(gilt, 0, y + 0.41, 0, 0.137, 0.164, 0.137)
    eaves(kit, style, 1.12, 1.12, y + 1.57, 1.04, 0.13, 0.18)
    kit.bay(0).beam(style.trim, 0, y + 2.95, 0, 0.074, 0.65, 0.074)
  }
  return kit.finish()
}

export function townHouses(scene, towns, elevation, material) {
  const homes = []
  for (const [town, { x, z }] of towns.entries())
    for (let index = 0; index < 5; index++) {
      // Align the watch house with the avenue to clear its braziers
      // and first pair of columns. Other doors face the town square.
      const gate = town === 0 && index === 4
      const angle = index * ((2 * Math.PI) / 5) + 0.03
      const u = x + (gate ? 4.98 : Math.cos(angle) * 11.5)
      const v = z + (gate ? -8.58 : Math.sin(angle) * 11.5)
      const yaw = gate ? 0 : Math.atan2(x - u, z - v)
      const home = new T.Mesh(house(town, index), material)
      home.position.set(u, elevation(u + 1.66 * Math.sin(yaw), v + 1.66 * Math.cos(yaw)), v)
      home.rotation.y = yaw
      home.name = towns[town].name + ' · ' + index
      home.castShadow = home.receiveShadow = true
      home.updateMatrixWorld()
      const bounds = new T.Box3().setFromObject(home, true)
      homes.push({ home, bounds, town, index })
      scene.add(home)
    }
  function update(camera, field, sight) {
    for (const { home, bounds } of homes) {
      home.visible =
        field && bounds.distanceToPoint(camera.position) < 64 && !sight.obstructs(bounds)
    }
  }
  return { homes, update }
}

// Darken paving at the foundation once, on the existing terrain grid.
// This soft contact remains stable as the directional shadow map moves.
export function shadeFoundations(ground, homes) {
  const p = ground.attributes.position
  const shade = new Uint8Array(p.count).fill(255)
  for (const { home } of homes) {
    const c = Math.cos(home.rotation.y),
      s = Math.sin(home.rotation.y)
    for (let i = 0; i < p.count; i++) {
      const dx = p.getX(i) - home.position.x,
        dz = p.getZ(i) - home.position.z
      if (Math.abs(dx) > 4.5 || Math.abs(dz) > 4.5) continue
      const x = Math.max(0, Math.abs(dx * c - dz * s) - 1.46)
      const z = Math.max(0, Math.abs(dx * s + dz * c) - 1.14)
      const t = Math.min(1, (x * x + z * z) / 3.61)
      shade[i] = Math.min(shade[i], 142 + 113 * t)
    }
  }
  ground.setAttribute('streetLight', new T.Uint8BufferAttribute(shade, 1, true))
}
