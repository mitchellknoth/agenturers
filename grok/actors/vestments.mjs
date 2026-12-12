import * as T from 'three'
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

function weave(panel, tile, dye) {
  return new T.ShaderMaterial({
    fog: true,
    side: T.DoubleSide,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      ...panel,
      cell: { value: new T.Vector2(tile % 4, Math.floor(tile / 4)) },
      silk: { value: new T.Color(dye) },
    },
    vertexShader: /* glsl */ `
      attribute float inset;
      varying float fill;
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
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform bool painted;
      uniform vec3 silk;
      uniform vec2 cell;
      varying float fill;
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
        // Gold thread and polished clasps only catch the key on their
        // painted highlights. Keep broad folds quiet in the same light.
        float filigree=smoothstep(.052,.23,base.r-base.b)*smoothstep(.14,.58,base.g);
        float glint=dot(n,normalize(key+normalize(ray)));
        float rim=1.-clamp(dot(n,normalize(ray)),0.,1.);
        float edge=smoothstep(.54,.98,rim);
        vec3 coat=base*band*(1.02-.16*cloth.y);
        coat+=vec3(.38,.27,.13)*filigree*smoothstep(.82,.975,glint);
        coat+=vec3(.14,.124,.157)*edge*(.18+.82*lit);
        gl_FragColor=vec4(coat,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}

const swatch = ({ order, scout, artist }) => (order < 0 ? (artist ? 3 : scout ? 2 : 0) : order)
const tau = 2 * Math.PI
const { lerp, smoothstep, clamp } = T.MathUtils

function surface(parent, name, material, columns, rows, point) {
  const p = [],
    uv = [],
    triangles = [],
    fill = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const [x, y, z, u, v, paint] = point(i / columns, j / rows)
      p.push(x, y, z)
      uv.push(clamp(u, 0, 1), clamp(v, 0, 1))
      fill.push(paint)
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
  geo.setIndex(triangles)
  geo.computeVertexNormals()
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
  const { slim, accent, ink, gold } = style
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
      [0.18, 0.002, 0.117],
      [0.161, -0.095, 0.106],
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
  surface(chest, 'jacket', weave(front, tile, ink), 48, rows, (u, v) => {
    const r = rings[Math.round(v * rows)]
    const a = tau * (u - 0.5),
      c = Math.cos(a),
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
    const slope = 0.016 * s * top
    const t = (neck + 0.022 - y + slope) / (neck - 0.059)
    return [x, y, z, 0.5 + 0.384 * s + 0.073 * a, t, face]
  })
  w.shell(chest, gold, 32, 1, (s, t) => {
    const a = tau * s
    return [
      0.058 * Math.sin(a),
      neck + 0.022 - 0.004 * t - 0.01 * Math.sin(a) ** 2 - 0.008 * Math.cos(a),
      (slim ? 0.059 : 0.066) * Math.cos(a),
    ]
  })
  // Raise the back edge of the formal collar. A short neckline sits flush
  // against the clavicle so it cannot project through the face in profile.
  if (high) {
    for (const side of [-1, 1]) {
      const open = 0.98
      const up = 0.049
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

// Deep scallops and unequal tails keep the silhouette recognizable from
// the travel camera. The top ring is pinned, the free hem uses the spring rig.
function train(w, mantle, { artist, scout, accent, gold }, tile) {
  const side = tile % 2 ? 1 : -1
  const length = [1.24, 0.8, 0.61, 1.13, 0.97, 1.03, 0.94, 0.83, 1.21, 1.1, 0.77, 0.93, 1.15][tile]
  const width = [0.31, 0.282, 0.22, 0.266, 0.3, 0.285, 0.26, 0.222, 0.28, 0.26, 0.22, 0.315, 0.276][
    tile
  ]
  const point = (u, t) => {
    const across = 2 * u - 1
    const v = Math.abs(across)
    const wave = Math.sin(t * 2.25)
    const flare = 0.125 + (width - 0.125) * Math.sin(t * 1.92) ** 0.73
    const arc = artist ? 0.072 * across * across : scout ? 0.14 * (1 - v) : -0.064 * v * v
    const split = artist ? 0.17 * Math.max(0, 1 - v * 4) : 0
    const fall =
      length - arc - split + side * across * (scout ? 0.117 : 0.062) + 0.027 * Math.cos(12 * u)
    const pleat = (0.015 + 0.017 * t) * Math.sin(u * 25.1 + 0.6 * t) * Math.sqrt(t)
    const x = across * flare + side * (0.045 * wave + 0.035 * t * t)
    const y = 0.054 - fall * t - 0.03 * v * v
    const z = -0.041 - 0.169 * wave - 0.026 * t - 0.045 * Math.sin(t * 5.1) + 0.025 * v * v + pleat
    const paintT = t < 0.53 ? t * 1.51 : 0.8 + (t - 0.53) * 0.42
    return [x, y, z, 1 - u, paintT, 1]
  }
  surface(mantle, 'train', weave(back, tile, accent), 36, 24, point)
  for (const start of [0.012, 0.974]) {
    w.flexShell(mantle, gold, 1, 24, (s, t) => {
      const [x, y, z] = point(start + 0.014 * s, t)
      return [x, y, z - 0.003]
    })
  }
}

// The outer thirds of each swatch hold the epaulet and sleeve folds. The
// centre strip holds the glove. Wrap the joins under the arm, out of sight.
export function sleeve(w, arm, hand, side, style) {
  const { slim, scout, artist, skin, gold, ink } = style
  const tile = swatch(style)
  const isBare = slim && (artist || (scout && side === 1) || (tile === 9 && side === -1))
  const bell = artist && side === (tile % 2 ? 1 : -1)
  const cuirass = [1, 5, 6].includes(tile)
  const wide = side === (tile === 6 || tile === 7 ? 1 : -1)
  const shoulder = slim ? 0.05 : 0.064
  const fullness = isBare ? 0 : cuirass ? 0.009 : 0.0045
  const textile = weave(arms, tile, ink)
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
    const radius = r * (shoulder + fullness * (1 + fold))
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
      const paint = smoothstep(Math.cos(a - 0.41 * side), -0.44, 0.08)
      const t = (0.053 - xyz[1]) * 1.76
      return [...xyz, 0.5 + side * (0.323 + 0.15 * side * angle), wide ? 0.29 + t * 0.65 : t, paint]
    })
    // A second fluted leaf provides the silhouette. Its leading edge drops
    // over the sleeve, its back sweeps down behind the deltoid.
    if (wide || cuirass) {
      const edge = (u, v, lift = 0) => {
        const a = lerp(-0.59, 3.51, u)
        const fall = cuirass ? (wide ? 0.146 : 0.101) : scout ? 0.156 : tile === 0 ? 0.1 : 0.121
        const angle = v * 1.85
        const breadth = shoulder + fullness + (wide ? 0.019 : 0.011)
        const r = (0.18 + 0.89 * Math.sin(angle)) * breadth + lift
        const split = 0.014 * Math.sin(u * Math.PI * 4) ** 2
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
        0.5 + side * (0.478 - 0.329 * u),
        v * (tile === 0 ? 0.32 : 0.46),
        1,
      ])
      w.shell(arm, gold, 24, 1, (u, t) => edge(u, 0.987 + 0.013 * t, 0.0007))
    }
  }
  // The bracer rotates from the elbow, with an overlapping roll at the join.
  const forearm = (u, v, lift = 0) => {
    const a = tau * (u - 0.5)
    const base = slim ? 0.039 : 0.046
    const folds = bell ? Math.cos(a * 7 - 0.9 * v) * 0.006 * v : 0
    const r =
      base * (1 - 0.15 * v + 0.18 * Math.sin(v * 4.7)) +
      (bell ? 0.071 : artist ? 0.026 : 0.012) * v * v +
      folds +
      lift
    const y = 0.031 - (0.253 + (bell ? 0.063 * (1 - Math.cos(a)) : 0.012 * side * Math.sin(a))) * v
    return [Math.sin(a) * r, y, Math.cos(a) * r * 1.078]
  }
  surface(hand, 'bracer', textile, 24, 12, (u, v) => {
    const a = tau * (u - 0.5) - side * 0.39
    const co = Math.cos(a)
    const x = 0.5 + 0.163 * Math.sin(a)
    return [...forearm(u, v), x, lerp(0.533, 0.992, v), 0.63 + 0.37 * smoothstep(co, -0.38, 0.1)]
  })
  for (const [v, dist, c] of [
    [0.052, 0.052, ink],
    [0.094, 0.013, gold],
    [0.94, 0.059, ink],
    [0.94, 0.017, gold],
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

// Cut the sash over the waist, separate from the long panels at the back.
// Keep the buckle centred and let the angled side flap run past the hem.
export function waist(chest, style) {
  const tile = swatch(style)
  const { artist, scout, slim, ink } = style
  const side = tile % 2 ? 1 : -1
  const drop = [
    0.285, 0.304, 0.29, 0.394, 0.357, 0.321, 0.351, 0.317, 0.374, 0.365, 0.309, 0.414, 0.26,
  ][tile]
  const flare = artist ? 0.114 : scout ? 0.068 : 0.054
  const waist = slim ? 0.179 : 0.201
  surface(chest, 'panels', weave(belts, tile, ink), 64, 16, (u, v) => {
    const a = tau * (u - 0.5)
    const f = Math.cos(a),
      s = Math.sin(a)
    const t = smoothstep(v, 0, 0.87)
    const sideFold = side * s
    const drape =
      0.041 * sideFold + (artist ? 0.116 : scout ? 0.073 : 0.056) * Math.pow(Math.abs(s), 3)
    const hem = drop + drape + 0.014 * Math.sin(3 * a + tile)
    const ribs = (0.007 + 0.009 * t) * Math.sin(13 * a + 1.32 * v) * t
    const x = s * (waist + flare * t + ribs)
    const y = 0.104 - v * hem - 0.012 * Math.cos(a - 0.4) * v
    const z = f * (0.133 + 0.052 * t + Math.max(0, f) * t * 0.028 + ribs) + 0.006
    const color = smoothstep(f, -0.12, 0.41)
    return [x, y, z, 0.5 + 0.377 * s + 0.083 * a, v, color]
  })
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

// Front of the boot and folded leather tabs behind the shin. Sample the
// same enamel as the gauntlet so accents survive the distant road view.
export function greave(knee, side, style) {
  const tile = swatch(style)
  const { artist, scout, ink } = style
  const tall = artist || [1, 5, 6].includes(tile)
  surface(knee, 'greave', weave(arms, tile, ink), 24, 12, (u, v) => {
    const a = tau * (u - 0.5)
    const point = Math.cos(a) ** 4
    const start = tall ? 0.031 : -0.028
    const top =
      start + (tall ? 0.038 : 0.023) * point - 0.04 * (1 - Math.cos(a)) - 0.006 * side * Math.sin(a)
    const y = lerp(top, -0.412, v)
    const bend = Math.exp(-(((y + 0.123) / 0.171) ** 2))
    const r = (scout ? 0.043 : 0.045) + 0.025 * bend
    const z = Math.cos(a) * (r + 0.008 * point) - 0.012 * bend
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
