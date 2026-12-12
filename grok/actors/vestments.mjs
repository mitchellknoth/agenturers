import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bakeDrape } from './drape.mjs'

const panel = () => ({ map: { value: null }, painted: { value: false } })
const front = panel(),
  back = panel(),
  arms = panel(),
  belts = panel()
export function loadVestments([coats, mantles, sleeves, hems], ready) {
  const loader = new T.TextureLoader()
  const sheets = [
    [coats, front],
    [mantles, back],
    [sleeves, arms],
    [hems, belts],
  ]
  let remaining = sheets.length
  const loaded = () => {
    if (!--remaining) ready()
  }
  for (const [src, panel] of sheets) {
    const texture = loader.load(
      src,
      () => {
        panel.painted.value = true
        loaded()
      },
      undefined,
      () => {
        panel.painted.value = false
        loaded()
      },
    )
    texture.colorSpace = T.SRGBColorSpace
    texture.flipY = false
    texture.anisotropy = 4
    panel.map.value = texture
  }
}

function weave(panel, tile, dye, skin = dye) {
  return new T.ShaderMaterial({
    fog: true,
    side: T.DoubleSide,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      ...panel,
      cell: { value: new T.Vector2(tile % 4, Math.floor(tile / 4)) },
      silk: { value: new T.Color(dye) },
      skin: { value: new T.Color(skin) },
    },
    vertexShader: /* glsl */ `
      attribute float inset;
      attribute float opening;
      varying float fill;
      varying float bare;
      varying vec2 cloth;
      varying vec3 wn;
      varying vec3 ray;
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <fog_pars_vertex>
      void main(){
        #include <begin_vertex>
        #include <morphtarget_vertex>
        vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
        gl_Position=projectionMatrix*mvPosition;
        wn=inverseTransformDirection(normalMatrix*normal,viewMatrix);
        ray=inverseTransformDirection(-mvPosition.xyz,viewMatrix);
        cloth=uv;
        fill=inset;
        bare=opening;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform bool painted;
      uniform vec3 silk;
      uniform vec3 skin;
      uniform vec2 cell;
      varying float fill;
      varying float bare;
      varying vec2 cloth;
      varying vec3 wn;
      varying vec3 ray;
      #include <fog_pars_fragment>
      void main(){
        vec3 color=texture2D(map,(cell + .025 + .95*cloth)*.25).rgb;
        vec3 base=mix(silk,color,painted ? fill : 0.);
        vec3 key=normalize(vec3(-.48,.75,.46));
        vec3 n=normalize(wn)*(gl_FrontFacing?1.:-1.);
        float facing=dot(n,key);
        float lit=smoothstep(-.24,-.08,facing);
        vec3 band=mix(vec3(.56,.54,.68),vec3(1.06,1.025,1.015),lit);
        band*=.9+.14*smoothstep(-.15,.69,facing);
        // Keep the broad ivory panels matte beside polished fittings.
        float metal=smoothstep(.08,.21,base.r-base.b)*smoothstep(.16,.48,base.g);
        float glint=dot(n,normalize(key+normalize(ray)));
        float rim=1.-clamp(dot(n,normalize(ray)),0.,1.);
        float edge=smoothstep(.54,.98,rim);
        vec3 coat=base*band*(1.02-.16*cloth.y);
        coat+=vec3(.13,.11,.08)*metal*smoothstep(.87,.98,glint);
        coat+=vec3(.072,.067,.078)*edge*(.24+.76*lit);
        coat=mix(coat,skin*mix(vec3(.64,.5,.56),vec3(1.03,.98,.96),lit),
          smoothstep(.27,.69,bare));
        gl_FragColor=vec4(coat,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}

const swatch = ({ order, scout, artist }) => (order < 0 ? (artist ? 3 : scout ? 2 : 0) : order)
const fitting = (tile) => ([1, 3, 4, 6, 8, 11].includes(tile) ? 0xbdbac3 : 0xc8ab83)
const tau = 2 * Math.PI
const { lerp, smoothstep, clamp } = T.MathUtils

function patch(columns, rows, point) {
  const p = [],
    uv = [],
    triangles = [],
    fill = [],
    openings = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const [x, y, z, u, v, paint, bare = 0] = point(i / columns, j / rows)
      p.push(x, y, z)
      uv.push(clamp(u, 0, 1), clamp(v, 0, 1))
      fill.push(paint)
      openings.push(Math.round(bare * 255))
      if (i === columns || j === rows) continue
      const a = j * (columns + 1) + i,
        b = a + columns + 1
      triangles.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('inset', new T.Float32BufferAttribute(fill, 1))
  geo.setAttribute('opening', new T.Uint8BufferAttribute(openings, 1, true))
  geo.setIndex(triangles)
  geo.computeVertexNormals()
  return geo
}

function surface(parent, name, material, columns, rows, point, layers = []) {
  const main = patch(columns, rows, point)
  const geo = layers.length ? mergeGeometries([main, ...layers]) : main
  if (name === 'train') {
    geo.userData.flexible = true
    bakeDrape('mantle', geo, [geo])
  }
  if (name === 'panels') fitPleats(geo)
  const mesh = new T.Mesh(geo, material)
  mesh.name = name
  mesh.castShadow = true
  parent.add(mesh)
}

// Shoulder, rib cage, waist and hip sections. The cut follows the
// chest joint so fittings cannot slide relative to their painted seams.
export function tailor(w, chest, mantle, style) {
  const { slim, accent, ink, skin } = style
  const gold = fitting(swatch(style))
  const tile = swatch(style)
  const armor = [1, 5, 6].includes(tile)
  const high = armor || tile === 0 || tile === 12
  const neck = slim ? 0.561 : 0.592
  const profile = new T.CatmullRomCurve3(
    [
      [0.057, neck + 0.022, 0.058],
      [0.06, neck + 0.004, 0.06],
      [0.082, neck - 0.017, 0.068],
      [0.142, 0.528, 0.089],
      [0.174, 0.502, 0.108],
      [0.164, 0.465, 0.128],
      [0.165, 0.403, 0.141],
      [0.158, 0.356, 0.132],
      [0.142, 0.288, 0.111],
      [0.132, 0.211, 0.098],
      [0.143, 0.145, 0.104],
      [0.164, 0.075, 0.115],
      [0.164, 0.054, 0.112],
      [0.142, 0.024, 0.089],
    ].map(
      ([x, y, z], i) =>
        new T.Vector3(
          x * (i < 3 ? 1 : slim ? 1 : 1.154),
          !slim && i >= 3 ? y * 1.058 : y,
          z * (slim ? 1 : 1.114),
        ),
    ),
  )
  const rows = 39
  const rings = Array.from({ length: rows + 1 }, (_, j) => profile.getPoint(j / rows))
  const scale = slim ? 1 : 1.154
  const shirt = weave(front, tile, tile === 2 ? 0x292633 : ink, skin)
  // Project onto a fixed cloth width. Angular coordinates alone would
  // pinch the zipper and the clasp into the narrowing collar.
  function fit(r, a, v) {
    const c = Math.cos(a),
      s = Math.sin(a)
    const face = smoothstep(c, -0.035, 0.34)
    const top = smoothstep(r.y, 0.37, 0.52)
    const chestEase = slim ? 0.014 : 0.003
    const pleat = (armor ? 0.0015 : 0.004) * Math.sin(8 * a + 6 * v) * Math.sin(3.12 * v) ** 2
    const roll =
      (slim ? 0.017 : 0.009) * Math.sin(1.6 * a) ** 2 * smoothstep(r.y, 0.25, 0.39) * (1 - top)
    const lift = chestEase * face * Math.exp(-(((r.y - 0.417) / 0.067) ** 2))
    const x = (r.x + pleat) * s
    const y = r.y - 0.01 * s * s * top - 0.008 * c * smoothstep(r.y, neck - 0.029, neck + 0.01)
    const z = (r.z + pleat + roll) * c + lift
    const t = (neck - y) / (neck - 0.067)
    const u = 0.5 + (0.4 * x) / (0.163 * scale) + 0.056 * a
    const armhole = tile === 2 ? x : tile === 3 ? Math.abs(x) : 0
    const bare = smoothstep(armhole, 0.108, 0.134) * smoothstep(y + 0.35 * armhole, 0.45, 0.49)
    const coverage = face * smoothstep(t, -0.014, 0.051)
    return [x, y, z, u, t, coverage, bare]
  }
  const facings = tile === 0 ? [marshalLapel(w, chest, rings, fit)] : []
  surface(
    chest,
    'jacket',
    shirt,
    48,
    rows,
    (u, v) => fit(rings[Math.round(v * rows)], tau * (u - 0.5), v),
    facings,
  )
  // Finish the collar inwards to meet the neck, including from above.
  w.shell(
    chest,
    0x282431,
    32,
    2,
    (u, t) => {
      const [x, y, z] = fit(rings[0], tau * (u - 0.5), 0)
      return [x * (1 - 0.42 * t), y - 0.004 * t, z * (1 - 0.42 * t)]
    },
    true,
  )
  w.shell(
    chest,
    tile < 4 ? 0x55474a : gold,
    32,
    1,
    (s, t) => {
      const a = tau * s
      return [
        0.058 * Math.sin(a),
        neck + 0.022 - 0.002 * t - 0.01 * Math.sin(a) ** 2 - 0.008 * Math.cos(a),
        (slim ? 0.059 : 0.066) * Math.cos(a),
      ]
    },
    tile < 4,
  )
  // Raise the back edge of the formal collar. A short neckline sits flush
  // against the clavicle so it cannot project through the face in profile.
  if (high) {
    for (const side of [-1, 1]) {
      const open = tile === 1 ? 0.73 : 0.98
      const up = tile === 1 ? 0.071 : tile === 0 ? 0.036 : 0.049
      const collar = (s, t, extra = 0) => {
        const a = side * lerp(open + 0.24 * t, Math.PI, s)
        const radius = 0.07 + t * 0.002 + extra
        return [
          Math.sin(a) * radius,
          neck - 0.024 + up * t * (0.61 + 0.58 * Math.sin(2.25 * s)) + 0.007 * s,
          Math.cos(a) * (radius + 0.013) - 0.011,
        ]
      }
      w.shell(
        chest,
        (s, t) => new T.Color(accent).lerp(new T.Color(ink), 0.27 + 0.52 * (1 - t)).getHex(),
        18,
        5,
        (s, t) => collar(s, t),
        true,
      )
      w.shell(chest, gold, 18, 1, (s, t) => collar(s, 0.931 + 0.067 * t, 0.0014))
      w.shell(chest, gold, 1, 5, (s, t) => collar(s * 0.019, t, 0.0017))
    }
  }
  train(w, mantle, style, tile)
}

// Locate the ivory facing on the cut itself. Intersect the two neighbouring
// chest rings at the desired print column, then interpolate down the seam.
// The trim, lapel and stud all use this once, when building the shared rig.
function marshalLapel(w, chest, rings, fit) {
  function column(index, u) {
    let lo = 0,
      hi = 1.44
    const sample = (angle) => fit(rings[index], angle, index / (rings.length - 1))
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5
      if (sample(mid)[3] < u) lo = mid
      else hi = mid
    }
    return sample((lo + hi) * 0.5)
  }
  function onShirt(u, v, rise) {
    const y = 0.592 - v * (0.592 - 0.067)
    const end = rings.findIndex((r) => r.y < y)
    let a = column(end - 1, u),
      b = column(end, u)
    if (a[4] > v) {
      b = a
      a = column(end - 2, u)
    }
    const t = clamp((v - a[4]) / (b[4] - a[4]), 0, 1)
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t) + rise, u, v, 1]
  }
  // The free edge bows up, the lining turns back under the facing.
  function fold(s, t, offset = 0) {
    const inner = 0.527 + 0.151 * (1 - t) ** 1.45
    const corner = 0.283
    const outer =
      t < corner ? lerp(0.688, 0.951, t / corner) : lerp(0.951, 0.535, (t - corner) / (1 - corner))
    const loft = Math.sin(Math.PI * t) ** 0.75
    return onShirt(
      lerp(inner, outer, s),
      0.046 + 0.787 * t,
      0.0025 + loft * (0.006 + 0.023 * s - 0.006 * s ** 6) + offset,
    )
  }
  w.shell(
    chest,
    0x592f37,
    1,
    32,
    (s, t) => {
      const [x, y, z] = fold(1, t, -(0.006 + 0.027 * Math.sin(Math.PI * t)) * s)
      return [x + 0.002 * s, y, z]
    },
    true,
  )
  w.shell(chest, 0xb5896c, 1, 32, (s, t) => fold(0.973 + 0.027 * s, t, 0.0012).slice(0, 3))
  const [x, y, z] = fold(0.694, 0.279)
  w.gem(chest, 0xb28755, [x, y, z + 0.001], [0.013, 0.014, 0.005], [0, 0.51, 0])
  w.gem(chest, 0x5f3d3e, [x + 0.002, y, z + 0.005], [0.006, 0.006, 0.003], [0, 0.51, 0])
  return patch(10, 32, fold)
}

// Deep scallops and unequal tails keep the silhouette recognizable from
// the travel camera. The top ring is pinned, the free hem uses the spring rig.
function train(w, mantle, { artist, scout, accent }, tile) {
  const compact = tile < 4
  const gold = fitting(tile)
  const side = tile % 2 ? 1 : -1
  const length = [0.546, 0.46, 0.404, 0.566, 0.97, 1.03, 0.94, 0.83, 1.21, 1.1, 0.77, 0.93, 1.15][
    tile
  ]
  const width = [
    0.208, 0.229, 0.186, 0.185, 0.3, 0.285, 0.26, 0.222, 0.28, 0.26, 0.22, 0.315, 0.276,
  ][tile]
  const point = (u, t) => {
    const across = 2 * u - 1
    const v = Math.abs(across)
    const wave = Math.sin(t * 2.25)
    const flare = 0.125 + (width - 0.125) * Math.sin(t * 1.92) ** 0.73
    const arc = compact
      ? 0.018 * v + (tile === 2 ? 0.056 * across : 0)
      : artist
        ? 0.072 * across * across
        : scout
          ? 0.14 * (1 - v)
          : -0.064 * v * v
    const split = artist && !compact ? 0.17 * Math.max(0, 1 - v * 4) : 0
    const fall =
      length -
      arc -
      split +
      side * across * (compact ? 0.009 : scout ? 0.117 : 0.062) +
      (compact ? 0.007 : 0.027) * Math.cos(12 * u)
    const pleat =
      (compact ? 0.009 : 0.015 + 0.017 * t) * Math.sin(u * 25.1 + 0.6 * t) * Math.sqrt(t)
    const x = across * flare + side * (compact ? 0.006 * wave : 0.045 * wave + 0.035 * t * t)
    const y = 0.054 - fall * t - 0.03 * v * v
    const z = compact
      ? -0.024 - 0.057 * Math.sin(t * 2.48) - 0.03 * t + 0.05 * v * v + pleat
      : -0.041 - 0.169 * wave - 0.026 * t - 0.045 * Math.sin(t * 5.1) + 0.025 * v * v + pleat
    const paintT = compact ? t : t < 0.53 ? t * 1.51 : 0.8 + (t - 0.53) * 0.42
    return [x, y, z, 1 - u, paintT, 1]
  }
  surface(mantle, 'train', weave(back, tile, accent), 36, 24, point)
  if (compact) return
  for (const start of [0.012, 0.974]) {
    w.flexShell(mantle, gold, 1, 24, (s, t) => {
      const [x, y, z] = point(start + 0.014 * s, t)
      return [x, y, z - 0.003]
    })
  }
}

// The windbreaker uses a separate bias-cut fold over one shoulder. Its
// inner rim meets the shoulder seam, with a flash of citron inside.
function stormFlap(w, arm, material, side) {
  function flap(u, t, offset = 0) {
    const a = lerp(-0.64, 3.91, u)
    const fall = t * 1.61
    const r = 0.024 + 0.084 * Math.sin(fall) + offset
    return [
      side * (Math.sin(a) * r - 0.022 * (1 - t)),
      0.082 - 0.099 * (1 - Math.cos(fall)) - 0.055 * t * t - 0.022 * t * Math.cos(a + 0.19),
      Math.cos(a) * r,
    ]
  }
  surface(arm, 'stormFlap', material, 24, 10, (u, t) => [
    ...flap(u, t),
    0.028 + 0.249 * u,
    0.361 + 0.201 * t,
    1,
  ])
  w.shell(arm, 0xd0c8a0, 24, 1, (u, t) => flap(u, 0.958 + 0.043 * t, 0.0015), true)
  w.shell(arm, 0xb3ab55, 24, 1, (u, t) => flap(u, 1, -0.017 * t), true)
}

// The outer thirds of each swatch hold the epaulet and sleeve folds. The
// centre strip holds the glove. Wrap the joins under the arm, out of sight.
export function sleeve(w, arm, hand, side, style) {
  const { slim, scout, artist, skin, ink } = style
  const gold = fitting(swatch(style))
  const tile = swatch(style)
  const isBare = slim && (artist || (scout && side === 1) || (tile === 9 && side === -1))
  const bell = artist && tile !== 3 && side === (tile % 2 ? 1 : -1)
  const windbreaker = tile === 2 && side === -1
  const rolled = tile === 0 || tile === 1
  const cuirass = [1, 5, 6].includes(tile)
  const wide = tile !== 0 && side === (tile === 6 || tile === 7 ? 1 : -1)
  const shoulder = slim ? 0.05 : 0.064
  const fullness = isBare ? 0 : windbreaker ? 0.022 : rolled ? 0.01 : cuirass ? 0.009 : 0.0045
  const textile = weave(arms, tile, ink, skin)
  const cap = [
    [0.052, 0.032],
    [0.048, 0.47],
    [0.038, 0.77],
    [0.019, 0.96],
    [-0.009, 1.035],
    [-0.052, 1],
    [-0.108, 0.902],
    [-0.159, 0.887],
    [-0.202, 0.825],
    [-0.254, 0.724],
    [-0.289, 0.705],
    [-0.316, 0.715],
    [-0.34, 0.405],
  ]
  const cut = (u, v) => {
    const [y, r] = cap[Math.round(v * (cap.length - 1))]
    const a = tau * (u - 0.5)
    const fold = Math.sin(a * 6 + v * 5) * 0.18 + Math.sin(v * 18 + a * 2) * 0.15
    const radius =
      r * (shoulder + fullness * (1 + fold)) +
      (rolled || windbreaker ? 0.01 * Math.sin(v * Math.PI) ** 2 : 0)
    return [Math.sin(a) * radius, y, Math.cos(a) * radius * 1.112]
  }
  if (isBare) {
    const skinTone = new T.Color(skin)
    w.shell(
      arm,
      (u, v) =>
        skinTone
          .clone()
          .multiplyScalar(0.89 + 0.17 * Math.cos(tau * (u - 0.5)) + 0.06 * Math.sin(Math.PI * v))
          .getHex(),
      20,
      cap.length - 1,
      cut,
      true,
    )
    // An angled pair of silk ties. Kept on the arm joint even in a high cast.
    for (const [y, depth, tone] of [
      [-0.126, 0.035, ink],
      [-0.175, 0.009, gold],
    ]) {
      const band = (u, t, rise = 0) => {
        const a = u * tau
        const r = (0.95 - 0.042 * t) * shoulder + rise
        return [
          Math.sin(a) * r,
          y - depth * t - 0.016 * side * Math.sin(a),
          Math.cos(a) * r * 1.114,
        ]
      }
      w.shell(arm, tone, 22, 2, band, true)
      w.shell(arm, gold, 22, 1, (u, t) => band(u, 0.08 + 0.085 * t, 0.0011))
    }
  } else {
    surface(arm, 'sleeve', textile, 24, cap.length - 1, (u, v) => {
      const xyz = cut(u, v)
      const a = tau * (u - 0.5)
      const angle = Math.sin(a - 0.41 * side)
      const paint = smoothstep(Math.cos(a - 0.41 * side), -0.52, 0.07)
      const t = (0.053 - xyz[1]) * (windbreaker || rolled ? 2.34 : 1.76)
      const start = tile === 0 ? 0.42 : tile === 1 ? 0.28 : wide ? 0.29 : 0
      return [...xyz, 0.5 + side * (0.33 + 0.132 * side * angle), start + t * (1 - start), paint]
    })
    // A second fluted leaf provides the silhouette. Its leading edge drops
    // over the sleeve, its back sweeps down behind the deltoid.
    if (windbreaker) {
      stormFlap(w, arm, textile, side)
    } else if (wide || (cuirass && tile !== 1)) {
      const edge = (u, v, lift = 0) => {
        const a = lerp(-0.59, 3.51, u)
        const fall = tile === 1 ? 0.095 : cuirass ? (wide ? 0.146 : 0.101) : scout ? 0.156 : 0.121
        const angle = v * 1.85
        const breadth = shoulder + fullness + (wide ? 0.019 : 0.011)
        const r = (0.18 + 0.89 * Math.sin(angle)) * breadth + lift
        const split = (tile === 1 ? 0.003 : 0.009) * Math.sin(u * Math.PI * 4) ** 2
        const x = side * (Math.sin(a) * r + (wide ? 0.011 : 0.004) * v * v - 0.016 * (1 - v))
        const y =
          0.061 -
          0.083 * (1 - Math.cos(angle)) -
          (fall - 0.087 + split + 0.046 * u) * v * v +
          0.018 * Math.sin(a) * v
        const z = Math.cos(a) * (r + 0.005) - 0.008 * v
        return [x, y, z]
      }
      surface(arm, 'epaulet', textile, 24, 10, (u, v) => [
        ...edge(u, v),
        0.5 + side * (0.486 - 0.287 * u),
        v * (tile === 1 ? 0.194 : 0.46),
        1,
      ])
      w.shell(arm, gold, 24, 1, (u, t) => edge(u, 0.987 + 0.013 * t, 0.0007))
    }
  }
  // A roll passes over the elbow seam. It is fixed to the forearm so the
  // lining stays visible when the hand comes forward in a fighting pose.
  const cuff = (angle, t) => {
    const wave = Math.sin(angle * 5 + 0.37) * 0.003 + Math.sin(6.4 * t + angle) * 0.002
    const spread = 0.068 + wave
    const radius = spread * (1 + 0.12 * Math.sin(t * Math.PI) - 0.23 * t)
    return [
      Math.sin(angle) * radius,
      0.037 - (0.098 + 0.017 * Math.sin(angle)) * t,
      Math.cos(angle) * radius * 1.11,
    ]
  }
  if (rolled) {
    const cuffColor = tile === 1 ? 0x656070 : side > 0 ? 0x8d3b43 : 0x392e3c
    w.shell(
      hand,
      (u, v) =>
        new T.Color(cuffColor).multiplyScalar(0.81 + 0.16 * Math.sin(5 * v + u * 4)).getHex(),
      24,
      5,
      (u, v) => cuff(tau * u, v),
      true,
    )
    w.shell(
      hand,
      0x2d2630,
      24,
      1,
      (u, v) => {
        const [x, y, z] = cuff(tau * u, 1)
        return [x * (1 - 0.52 * v), y + 0.008 * v, z * (1 - 0.52 * v)]
      },
      true,
    )
    w.shell(
      hand,
      0x88747b,
      24,
      1,
      (u, v) => {
        const [x, y, z] = cuff(tau * u, 0.84 + 0.038 * v)
        return [x * 1.019, y, z * 1.019]
      },
      true,
    )
  }
  const forearm = (u, v, lift = 0) => {
    const a = tau * (u - 0.5)
    const base = slim ? 0.039 : 0.046
    if (rolled || windbreaker) {
      const fold = 0.006 * Math.sin(14 * v + 2 * Math.cos(a * 3))
      const r = windbreaker
        ? 0.046 + (0.026 + fold) * Math.sin(Math.PI * (0.21 + 0.79 * v)) ** 0.7
        : 0.035 + 0.011 * Math.exp(-(((v - 0.31) / 0.34) ** 2)) + 0.006 * smoothstep(v, 0.72, 0.81)
      return [Math.sin(a) * (r + lift), 0.024 - 0.242 * v, Math.cos(a) * (r + lift) * 1.07]
    }
    const folds = bell ? Math.cos(a * 7 - 0.9 * v) * 0.006 * v : 0
    const r =
      base * (1 - 0.15 * v + 0.18 * Math.sin(v * 4.7)) +
      (bell ? 0.071 : tile === 3 ? 0.008 : artist ? 0.026 : 0.012) * v * v +
      folds +
      lift
    const y = 0.031 - (0.253 + (bell ? 0.063 * (1 - Math.cos(a)) : 0.012 * side * Math.sin(a))) * v
    return [Math.sin(a) * r, y, Math.cos(a) * r * 1.078]
  }
  surface(hand, 'bracer', textile, 24, 12, (u, v) => {
    const a = tau * (u - 0.5) - side * 0.39
    const co = Math.cos(a)
    const sleeveX = 0.5 + 0.146 * Math.sin(a)
    // The outer thirds are uninterrupted cloth. Only the middle third
    // contains leather. A short glove leaves the rolled forearm visible.
    const cloth = windbreaker && v <= 0.75
    const x = cloth ? 0.177 + 0.121 * Math.sin(a) : sleeveX
    const t = cloth ? 0.41 + 0.52 * v : lerp(0.526, 0.983, v)
    const bare = rolled && v < 0.76 ? 1 : 0
    return [...forearm(u, v), x, t, 0.85 + 0.15 * smoothstep(co, -0.38, 0.1), bare]
  })
  for (const [v, dist, c] of [
    [rolled || windbreaker ? 0.778 : 0.052, 0.052, ink],
    [rolled || windbreaker ? 0.79 : 0.094, 0.011, gold],
    [0.94, 0.059, ink],
    [0.94, 0.011, gold],
  ]) {
    w.shell(
      hand,
      c,
      24,
      1,
      (u, t) => forearm(u, v + t * dist, c === gold ? 0.0024 : 0.001),
      c === ink,
    )
  }
}

// Sample two extra pieces from Runekeeper's fitted sash. Merge them with
// the skirt before fitting the knee bends. Both strips inherit all four
// motion channels and the material without extra draw calls.
function wrapLayers() {
  const violet = patch(9, 22, (u, t) => {
    const x = -0.112 + 0.082 * u - 0.124 * t - 0.028 * Math.sin(t * 5)
    const over = 0.09 * Math.sin(Math.PI * t * 0.94) + 0.06 * t
    const z = 0.157 + over + 0.028 * u + 0.016 * Math.sin(4 * u)
    return [x, 0.086 - t * (0.76 + 0.064 * u), z, 0.241 + 0.114 * u, 0.2 + 0.79 * t, 1]
  })
  const ivory = patch(14, 19, (u, t) => {
    const a = -0.41 + u * (1.85 - 0.76 * t) + 1.33 * t
    const end = 0.51 + 0.15 * Math.sin(2.59 * u)
    const radius = 0.192 + 0.073 * Math.sin(t * 2.062) + 0.011 * Math.sin(u * 12 - 4 * t)
    return [
      Math.sin(a) * radius,
      0.067 - t * end - 0.061 * u,
      (radius + 0.016) * Math.cos(a) + 0.048 * t,
      0.393 + 0.57 * u,
      0.191 + 0.797 * t,
      1,
    ]
  })
  return [ivory, violet]
}

// Cut the sash over the waist, separate from the long panels at the back.
// Keep the buckle centred and let the angled side flap run past the hem.
export function waist(chest, style) {
  const tile = swatch(style)
  const { artist, scout, slim, ink } = style
  const side = tile === 2 || tile === 3 ? -1 : tile % 2 ? 1 : -1
  const trouser = !slim
  const drop = [
    0.149, 0.154, 0.283, 0.339, 0.357, 0.168, 0.351, 0.317, 0.374, 0.365, 0.309, 0.414, 0.142,
  ][tile]
  const flare = trouser ? 0.009 : tile === 3 ? 0.049 : artist ? 0.089 : scout ? 0.048 : 0.054
  const waist = slim ? 0.179 : tile === 0 ? 0.191 : 0.199
  surface(
    chest,
    'panels',
    weave(belts, tile, ink),
    64,
    16,
    (u, v) => {
      const a = tau * (u - 0.5)
      const f = Math.cos(a),
        s = Math.sin(a)
      const t = smoothstep(v, 0, 0.87)
      const sideFold = side * s
      const drape = trouser
        ? 0.018 * Math.abs(s)
        : 0.041 * sideFold + (artist ? 0.088 : scout ? 0.064 : 0.056) * Math.pow(Math.abs(s), 3)
      const backPleat = !trouser && tile < 4 ? 0.058 * smoothstep(-f, 0.01, 0.55) : 0
      const hem = (trouser ? 0.103 : drop) + drape + backPleat + 0.014 * Math.sin(3 * a + tile)
      const ribs = (trouser ? 0.002 : 0.004 + 0.006 * t) * Math.sin(13 * a + 1.32 * v) * t
      // Tuck the lower edge into the yoke above the moving legs.
      const taper = trouser ? smoothstep(v, 0.58, 1) : 0
      const x = s * (waist + flare * t + ribs - 0.064 * taper)
      const y = 0.104 - v * hem - 0.012 * Math.cos(a - 0.4) * v
      const z =
        f *
          (0.133 +
            (trouser ? 0.006 : 0.052) * t +
            Math.max(0, f) * t * (trouser ? 0 : 0.028) +
            ribs -
            0.072 * taper) +
        0.006
      // Return along a quiet strip of the print, avoiding a second buckle.
      // Feather the dye at the side seam before changing UV direction.
      const paint = smoothstep(Math.abs(f), 0.04, 0.36)
      const along = f > 0 ? 0.5 + 0.377 * s + 0.083 * a : 0.692 - 0.241 * s
      return [x, y, z, along, trouser ? v * 0.68 : v, paint * (f > 0 ? 1 : 0.72)]
    },
    tile === 3 ? wrapLayers() : [],
  )
}

// Two relative shape keys lift the front pleats independently. Keeping the
// offsets in geometry makes depth, cast shadow and colour follow one seam.
function fitPleats(geo) {
  geo.userData.flexible = true
  bakeDrape('chest', geo, [geo])
  const p = geo.attributes.position
  for (const side of [-1, 1]) {
    const offsets = new Int16Array(3 * p.count)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const weight =
        smoothstep(-y, -0.036, 0.314) *
        smoothstep(z, -0.08, 0.11) *
        smoothstep(x * side, -0.084, 0.077)
      const k = weight * 32767
      offsets[i * 3] = side * k * 0.058
      offsets[i * 3 + 1] = k * 0.17
      offsets[i * 3 + 2] = k * 0.29
    }
    geo.morphAttributes.position.push(new T.BufferAttribute(offsets, 3, true))
  }
}

// Cut the trousers across two moving joints. The lower panel starts
// behind the upper one and ends inside the ankle cuff of the boot.
export function trousers(w, hip, knee, side, style) {
  const tile = swatch(style)
  const loose = tile === 1 || tile === 5
  const fabric = loose ? 0x3b3743 : 0x332e38
  const edge = loose ? 0x686170 : 0x594c52
  const leg = (u, v, d = 0) => {
    const a = tau * (u - 0.5)
    const fold = 0.005 * Math.cos(7 * a + 1.7 * v) + 0.004 * Math.cos(3 * a - 2.2 * v)
    const crease = smoothstep(v, 0.53, 1) * 0.006 * Math.cos(27 * v + Math.sin(3 * a + 0.77))
    const radius =
      0.095 -
      0.027 * smoothstep(v, 0.25, 0.84) +
      (loose ? 0.012 : 0.004) * v +
      fold * 0.62 +
      crease * 0.65 -
      0.024 * smoothstep(v, 0.895, 1) +
      d
    return [Math.sin(a) * radius, 0.05 - 0.535 * v, Math.cos(a) * (radius + 0.012) + 0.013 * v]
  }
  const color = (u, v) =>
    new T.Color(fabric)
      .multiplyScalar(
        0.86 +
          0.13 * Math.sin(u * 31 + 3 * v) +
          0.14 * Math.cos(v * 9) * Math.cos(u * 13) +
          0.13 * smoothstep(v, 0.25, 0.64),
      )
      .getHex()
  w.shell(hip, color, 24, 16, leg, true)
  w.shell(
    hip,
    edge,
    1,
    9,
    (u, t) => leg(0.5 + side * (0.202 + 0.006 * u), 0.15 + t * 0.73, 0.003),
    true,
  )
  w.shell(
    hip,
    0x24222b,
    14,
    1,
    (u, t) => leg(0.5 + side * (0.025 + 0.224 * u), 0.348 + 0.16 * u + 0.034 * t, 0.006),
    true,
  )
  w.shell(hip, 0x79675b, 2, 1, (u, t) =>
    leg(0.5 + side * (0.118 + 0.041 * u), 0.411 + 0.03 * u + 0.032 * t, 0.007),
  )
  surface(knee, 'greave', weave(arms, tile, fabric), 24, 18, (u, v) => {
    const a = tau * (u - 0.5)
    const gathers =
      (loose ? 0.0045 : 0.002) *
      Math.cos(v * 24 + 1.63 * Math.sin(a * 2)) *
      smoothstep(v, 0.49, 0.86)
    const roll = 0.003 * Math.sin(8 * a + 1.5 * v)
    const radius =
      0.063 +
      (loose ? 0.011 : 0.003) +
      0.004 * Math.sin(4 * v) +
      0.0034 * Math.sin(22 * v + 2 * Math.cos(a * 3)) * (1 - smoothstep(v, 0.14, 0.33)) +
      roll +
      gathers -
      0.016 * smoothstep(v, 0.56, 0.96)
    const y = 0.025 - 0.426 * v
    return [
      Math.sin(a) * radius,
      y,
      Math.cos(a) * (radius + 0.009) - 0.011 * Math.sin(v * 3),
      0.5 + 0.137 * Math.sin(a),
      0.08 + 0.66 * v,
      0.17,
    ]
  })
  // Bind the gathered trouser leg around the top of the boot.
  w.shell(
    knee,
    0x2a2730,
    20,
    4,
    (u, t) => {
      const a = u * tau,
        r = 0.047 + 0.016 * (1 - t)
      return [r * Math.sin(a), -0.354 - 0.073 * t, (r + 0.005) * Math.cos(a)]
    },
    true,
  )
}

// Front of the boot and folded leather tabs behind the shin. Sample the
// same enamel as the gauntlet so accents survive the distant road view.
export function greave(knee, side, style) {
  const tile = swatch(style)
  const { artist, scout, ink } = style
  const tall = tile === 6 || (artist && tile !== 3)
  surface(knee, 'greave', weave(arms, tile, ink), 24, 12, (u, v) => {
    const a = tau * (u - 0.5)
    const point = Math.cos(a) ** 4
    const start = tall ? 0.031 : tile === 2 ? -0.242 : tile === 3 ? -0.164 : -0.1
    const top =
      start + (tall ? 0.038 : 0.023) * point - 0.04 * (1 - Math.cos(a)) - 0.006 * side * Math.sin(a)
    const y = lerp(top, -0.412, v)
    const bend = Math.exp(-(((y + 0.123) / 0.171) ** 2))
    const r = (scout ? 0.046 : 0.048) + 0.021 * bend
    const z = Math.cos(a) * (r + 0.008 * point) - 0.01 * bend
    return [
      r * Math.sin(a),
      y,
      z,
      0.5 + 0.17 * Math.sin(a - 0.09 * side),
      lerp(0.586, 0.992, v),
      0.24 + 0.76 * smoothstep(Math.cos(a), -0.28, 0.24),
    ]
  })
}
