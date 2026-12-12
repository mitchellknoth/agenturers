import * as T from 'three'
import { portraitLighting } from './face-light.mjs'
import { pilots } from '../pilots.mjs'

// One color texture for the entire stage. The first 13 cells of this 4×4
// sheet use the same order as the portraits in the party rail.
const sheet = { value: null }
const hasPaint = { value: false }
// Midtones sampled beneath the outer corners of each pair of eyes. Removing
// this paper color lets the pigment sit on each actor's own skin gradient.
const paper = [
  0xf5aa8f, 0xbb6f51, 0xf8a682, 0xdd8f75, 0xf8af96, 0xe18c67, 0xb16a4f, 0xdb8363, 0xbf7253,
  0xf4a385, 0xfcab88, 0xf6a993, 0xe6906e,
]
export function loadFacePaint(url, ready) {
  const paint = new T.TextureLoader().load(
    url,
    () => {
      hasPaint.value = true
      ready()
    },
    undefined,
    () => {
      sheet.value = null
      hasPaint.value = false
      ready()
    },
  )
  paint.colorSpace = T.SRGBColorSpace
  paint.flipY = false
  paint.anisotropy = 4
  sheet.value = paint
  return paint
}

// Rasterize the fixed forelocks into a head-local shadow mask once per cut.
// The coat and the trailing locks live on other joints and cast no shadows
// here. The mask covers x = ±0.2, y = -0.1…0.3. No extra shadow draw per frame.
export function bakeFringe(head) {
  const size = 128
  const coverage = new Uint8Array(size * size)
  const scale = size / 0.4
  for (const mesh of head.children) {
    if (!mesh.isMesh || mesh.name === 'facePaint') continue
    const p = mesh.geometry.attributes.position
    // Hair ribbons reuse vertices. Rigid ornament batches are triangle lists.
    const indices = mesh.geometry.index?.array
    for (let i = 0; i < (indices?.length ?? p.count); i += 3) {
      const a = indices ? indices[i] : i
      const b = indices ? indices[i + 1] : i + 1
      const c = indices ? indices[i + 2] : i + 2
      if (Math.max(p.getZ(a), p.getZ(b), p.getZ(c)) < 0.106) continue
      const x = (p.getX(a) + 0.2) * scale - 0.5
      const y = (p.getY(a) + 0.1) * scale - 0.5
      const ax = (p.getX(b) - p.getX(a)) * scale
      const ay = (p.getY(b) - p.getY(a)) * scale
      const bx = (p.getX(c) - p.getX(a)) * scale
      const by = (p.getY(c) - p.getY(a)) * scale
      const determinant = ax * by - ay * bx
      if (Math.abs(determinant) < 1e-6) continue
      const left = Math.max(0, Math.ceil(x + Math.min(0, ax, bx)))
      const right = Math.min(size - 1, Math.floor(x + Math.max(0, ax, bx)))
      const bottom = Math.max(0, Math.ceil(y + Math.min(0, ay, by)))
      const top = Math.min(size - 1, Math.floor(y + Math.max(0, ay, by)))
      for (let row = bottom; row <= top; row++) {
        for (let col = left; col <= right; col++) {
          const s = ((col - x) * by - (row - y) * bx) / determinant
          const t = ((row - y) * ax - (col - x) * ay) / determinant
          if (s >= 0 && t >= 0 && s + t <= 1) coverage[row * size + col] = 255
        }
      }
    }
  }
  const mask = new T.DataTexture(coverage, size, size, T.RedFormat)
  mask.generateMipmaps = true
  mask.magFilter = T.LinearFilter
  mask.minFilter = T.LinearMipMapLinearFilter
  mask.needsUpdate = true
  const material = head.getObjectByName('facePaint').material
  material.uniforms.fringe.value = mask
  material.addEventListener('dispose', () => mask.dispose())
}

const vertexShader = /* glsl */ `
  varying vec3 local;
  varying vec3 view;
  varying vec3 n;
  varying vec2 paint;
  varying vec3 keyLocal;
  varying vec3 sceneTint;
  ${portraitLighting}
  #include <fog_pars_vertex>
  void main() {
    vec3 key;
    portraitLight(key,sceneTint);
    keyLocal=vec3(dot(normalize(modelMatrix[0].xyz),key),dot(normalize(modelMatrix[1].xyz),key),
      dot(normalize(modelMatrix[2].xyz),key));
    local = position;
    paint = uv;
    n = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(position,1.);
    view = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`

const fragmentShader = /* glsl */ `
  uniform sampler2D atlas;
  uniform bool hasPaint;
  uniform sampler2D fringe;
  uniform vec2 cell;
  uniform vec2 lash;
  uniform vec3 skin;
  uniform vec3 ground;
  uniform float openLid;
  varying vec3 local;
  varying vec3 view;
  varying vec3 n;
  varying vec2 paint;
  varying vec3 keyLocal;
  varying vec3 sceneTint;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    vec2 uv = paint;
    float x = abs(uv.x - .5);
    // Fade into the complexion around the temples, chin and back. Clamp
    // *before* addressing the atlas to avoid sampling the neighbouring face.
    float eyelash = 1.-smoothstep(.09,.194,abs(uv.y-.35));
    float fade = (1.-smoothstep(.205 + .211*eyelash,.49,x))
      * smoothstep(.05,.151,uv.y) * (1.-smoothstep(.842,.975,uv.y))
      * smoothstep(.041,.104,local.z);
    // Filter stippled cheek pigment while leaving lashes and lips crisp.
    float cheekPaint = smoothstep(.05,.10,abs(local.x)) *
      (1.-smoothstep(.018,.055,abs(local.y-.009)));
    vec3 ink = texture2D(atlas,(cell + clamp(uv,.025,.975)) * .25,1.65*cheekPaint).rgb;
    ink *= mix(vec3(1.),skin/ground,smoothstep(.04,.23,ink.r));
    vec3 albedo = mix(skin,ink,fade);
    vec2 blush = vec2((abs(local.x)-.101)/.056,(local.y-.017)/.030);
    albedo *= 1. - vec3(.0,.184,.119)*exp(-dot(blush,blush));
    // Occlude the iris with an arched upper lid. Keep the brow, eye paint,
    // freckles and cheek perfectly stationary through the full blink.
    float close = 1.-smoothstep(.08,1.,openLid);
    float d = (x-.265)/.197;
    float socket = (1.-smoothstep(.81,1.048,abs(d))) * fade;
    float lower = lash.y - .026*d*d - .013*d;
    float upper = min(lower-.018,lash.x + .033*d*d - .038*d);
    // A minimal face for untextured preview rigs or an image decode failure.
    if (!hasPaint) {
      float eye = smoothstep(upper-.012,upper,uv.y)*(1.-smoothstep(lower,lower+.007,uv.y));
      float iris = 1.-smoothstep(.055,.064,length(uv-vec2(.5+sign(uv.x-.5)*.267,(lash.x+lash.y)*.5)));
      albedo = mix(skin,mix(vec3(.91,.86,.80),vec3(.05,.031,.025),iris),eye*socket);
      float line = (1.-smoothstep(.045,.154,x)) * (1.-smoothstep(.003,.011,abs(uv.y-.802+.5*x*x)));
      albedo = mix(albedo,vec3(.18,.056,.047),line*fade);
    }
    float gap = uv.y - mix(upper, lower, close);
    float cover = smoothstep(upper-.052,upper-.016,uv.y)
                * (1.-smoothstep(.005,.025 + .045*close,gap));
    vec3 lid = skin*mix(vec3(.81,.62,.63),vec3(1.01,.919,.906),smoothstep(upper-.028,lower,uv.y));
    float weight = socket*smoothstep(.0,.19,close);
    albedo = mix(albedo,lid,weight*cover);
    albedo = mix(albedo,vec3(.026,.009,.018),weight*(1.-smoothstep(.005,.014,abs(gap))));
    // A broad directional cheek shadow, independent of the fine nose and
    // eyelid normals. Run it up under the bangs, then turn it below the jaw.
    vec3 light=keyLocal;
    float side = local.x / .181;
    float cheek = .13*smoothstep(.005,.04,local.y) - .21*smoothstep(.03,.086,local.y)
                - .24*(1.-smoothstep(-.087,-.031,local.y));
    float shade = light.z + side * light.x * 1.57 - .34*side*side + cheek * abs(side)
      - .5 * smoothstep(.098,.21,local.y) - .77 * (1.-smoothstep(-.16,-.112,local.y));
    vec3 band = mix(vec3(.81,.71,.75),vec3(1.075,1.04,1.025),smoothstep(-.52,.22,shade));
    vec2 maskUV = (local.xy + vec2(.2,.1) + light.xy * vec2(.022,.031)) / .4;
    float contact = texture2D(fringe,maskUV,1.75).r * smoothstep(.014,.11,local.z)
      * smoothstep(.013,.085,local.y);
    band *= mix(vec3(1.),vec3(.73,.616,.646),contact);
    band *= mix(vec3(1.),vec3(.84,.72,.73),smoothstep(.085,.19,local.y));
    float edge = max(dot(normalize(n),normalize(view)),0.);
    vec3 outgoing = albedo * band;
    // A small triangular side plane on the nose picks up the opposite
    // hue from the key. Keep the far outline clean through a turn.
    float flank = -sign(light.x)*local.x;
    float tip = 1.-smoothstep(.008,.015,abs(local.y+.012+flank*.22));
    float nose = smoothstep(.001,.009,flank)*(1.-smoothstep(.008,.018,flank));
    outgoing *= 1.-vec3(.109,.266,.195)*nose*tip*fade*smoothstep(.13,.59,abs(light.x));
    outgoing += vec3(.074,.034,.022) * (1.-smoothstep(.0,.36,edge)) * smoothstep(.02,.82,shade);
    outgoing *= mix(vec3(.82,.73,.74),vec3(1.),smoothstep(.025,.36,edge));
    gl_FragColor = vec4(outgoing*sceneTint,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`

export function faceMaterial(alias, skin, eyelids) {
  const i = pilots.findIndex((pilot) => pilot.name.toLowerCase() === alias)
  if (i < 0) throw new Error('Missing face paint for ' + alias)
  return new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    fog: true,
    lights: true,
    uniforms: {
      ...T.UniformsUtils.merge([T.UniformsLib.fog, T.UniformsLib.lights]),
      atlas: sheet,
      hasPaint,
      fringe: { value: null },
      cell: { value: new T.Vector2(i % 4, Math.floor(i / 4)) },
      lash: { value: new T.Vector2(...eyelids) },
      skin: { value: new T.Color(skin) },
      ground: { value: new T.Color(paper[i]) },
      openLid: { value: 1 },
    },
  })
}
