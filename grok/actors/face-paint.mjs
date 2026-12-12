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
// Centers of the two white reflections in each face cell, in texture order.
// The off-center pairs preserve the gaze of Thorn and Astrolabe.
// prettier-ignore
const glints = [
  [.248, .356, .760, .354], [.247, .352, .767, .351], [.257, .362, .756, .359],
  [.256, .370, .762, .369], [.249, .353, .757, .352], [.243, .335, .768, .335],
  [.249, .336, .773, .335], [.276, .375, .801, .368], [.217, .351, .755, .363],
  [.256, .370, .759, .370], [.257, .359, .753, .362], [.254, .377, .759, .378],
  [.246, .349, .762, .348],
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
  #include <morphtarget_pars_vertex>
  void main() {
    vec3 key;
    portraitLight(key,sceneTint);
    keyLocal=vec3(dot(normalize(modelMatrix[0].xyz),key),dot(normalize(modelMatrix[1].xyz),key),
      dot(normalize(modelMatrix[2].xyz),key));
    #include <beginnormal_vertex>
    #include <morphnormal_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    local = transformed;
    paint = uv;
    n = normalize(normalMatrix * objectNormal);
    vec4 mvPosition = modelViewMatrix * vec4(transformed,1.);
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
  uniform vec4 glints;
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
    // The stipple softener belongs to the blush below each painted lower
    // lid. The taller eyes extend into the cheek's head-space falloff.
    float cheekPaint = smoothstep(.05,.10,abs(local.x)) *
      (1.-smoothstep(.018,.055,abs(local.y-.009))) *
      smoothstep(lash.y+.019,lash.y+.083,uv.y);
    vec2 pixel = fwidth(paint);
    // Keep the finer atlas level only while lashes and lips still span
    // several pixels. Avoid amplifying high-frequency freckles in motion.
    float detail = smoothstep(.005,.013,pixel.y) * (1.-smoothstep(.026,.055,pixel.y));
    float linework = max(eyelash,1.-smoothstep(.047,.12,abs(uv.y-.81)));
    float bias = 1.65*cheekPaint - .55*detail*linework;
    vec3 ink = texture2D(atlas,(cell + clamp(uv,.025,.975)) * .25,bias).rgb;
    // At party distance a dark pen stroke shares a texel with many bright
    // skin samples. Restore its weight without dropping mipmap filtering.
    float contour = smoothstep(.06,.15,x)*(1.-smoothstep(lash.y+.01,lash.y+.06,uv.y));
    float mouth = (1.-smoothstep(.1,.17,x))*(1.-smoothstep(.032,.085,abs(uv.y-.813)));
    float weightAtScale = smoothstep(.003,.021,pixel.y);
    float coverage = 1.-smoothstep(.03,.98,max(ink.r/ground.r,ink.b*.93));
    ink *= 1.-coverage*(.17+.55*weightAtScale)*max(contour,mouth);
    ink *= mix(vec3(1.),skin/ground,smoothstep(.04,.23,ink.r));
    vec3 albedo = mix(skin,ink,fade);
    vec2 blush = vec2((abs(local.x)-.101)/.056,(local.y-.017)/.030);
    albedo *= 1. - vec3(.0,.184,.119)*exp(-dot(blush,blush));
    // Keep a small reflection on each pupil when the painting is filtered.
    // Integrate over the pixel footprint and let the lid occlude it too.
    vec2 center = uv.x < .5 ? glints.xy : glints.zw;
    vec2 radius = vec2(.008,.010) + min(.38*pixel,vec2(.013));
    vec2 point = (uv-center)/radius;
    float scale = smoothstep(.003,.013,pixel.y) * (1.-smoothstep(.022,.057,max(pixel.x,pixel.y)));
    float shine = smoothstep(.08,.38,openLid)*scale*exp(-dot(point,point));
    if (hasPaint) albedo = mix(albedo,vec3(1.02,.99,.96),.70*shine*fade);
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
    // Paint over the old fringe before drawing the travelling lash. A
    // broad soft socket keeps flecks of the open-eye ink off the skin.
    float wing = smoothstep(.49,1.12,d);
    float stroke = mix(upper,lower,close)-(.008+.016*close)*wing;
    float gap = uv.y-stroke;
    float feather = clamp(.58*fwidth(gap),.002,.013);
    float closing = smoothstep(.068,.27,close);
    float socketEdge = smoothstep(.052,.11,x)*(1.-smoothstep(.447,.488,x))*fade;
    float crease = lash.x-.039+.075*max(0.,-d)*max(0.,-d);
    float cover = smoothstep(crease-.033,crease-.005,uv.y)
                  *(1.-smoothstep(-.002+.033*smoothstep(.67,1.,close),.01+.054*smoothstep(.67,1.,close),gap));
    float fold = 1.-smoothstep(.008,.14,abs(uv.y-lash.x+.008));
    float roundness = 1.-smoothstep(.35,1.2,abs(d));
    vec3 lid = skin*mix(vec3(1.,.96,.925),vec3(.95,.81,.76),fold*(.3+.7*roundness));
    albedo = mix(albedo,lid,closing*socketEdge*cover);
    float taper = smoothstep(-1.02,-.28,d)*(1.-smoothstep(.61,1.06,d));
    float width = (.008+.006*smoothstep(-.4,.6,d))*taper;
    float sweep = (1.-smoothstep(width-feather,width+feather,abs(gap)))*smoothstep(0.,.24,taper);
    // A pair of short outer lashes turns upward with the outside corner.
    float tail = smoothstep(.44,.55,d)*(1.-smoothstep(.67,.97,d));
    float flick = abs(gap+.128*(d-.49));
    float accent = min(flick,abs(gap+.21*(d-.68)));
    sweep = max(sweep,tail*(1.-smoothstep(.002,.007+feather,accent))*smoothstep(-.003,.01,-gap));
    albedo = mix(albedo,vec3(.027,.011,.021),sweep*closing*fade);
    // A broad directional cheek shadow, independent of the fine nose and
    // eyelid normals. Run it up under the bangs, then turn it below the jaw.
    vec3 light=keyLocal;
    float side = local.x / .181;
    float cheek = .13*smoothstep(.005,.04,local.y) - .21*smoothstep(.03,.086,local.y)
                - .24*(1.-smoothstep(-.087,-.031,local.y));
    float shade = light.z + side * light.x * 1.57 - .34*side*side + cheek * abs(side)
      - .5 * smoothstep(.098,.21,local.y);
    // The jaw curves up towards the ear. Follow its underside instead of
    // cutting a horizontal shadow across the tip of the chin.
    float underside = (1.-smoothstep(-.16,-.088,local.y-.075*side*side))
                    * (1.-smoothstep(.071,.14,local.z));
    float transition = max(.063, fwidth(shade));
    float lit = mix(smoothstep(-.47,.26,shade),smoothstep(-.065-transition,-.065+transition,shade),.62);
    vec3 band = mix(vec3(.79,.64,.69),vec3(1.105,1.064,1.053),lit*(1.-.78*underside));
    vec2 maskUV = (local.xy + vec2(.2,.1) + light.xy * vec2(.022,.031)) / .4;
    float contact = texture2D(fringe,maskUV,1.08).r * smoothstep(.014,.11,local.z)
      * smoothstep(.013,.085,local.y);
    band *= mix(vec3(1.),vec3(.709,.553,.573),contact);
    band *= mix(vec3(1.),vec3(.84,.72,.73),smoothstep(.085,.19,local.y));
    float edge = max(dot(normalize(n),normalize(view)),0.);
    // Cool shadow above the lashes, warm bounce along the lower cheek.
    float lidShade = smoothstep(upper-.094,upper,uv.y)*(1.-smoothstep(upper,upper+.036,uv.y));
    band *= 1. - vec3(.09,.22,.18) * lidShade * socket * (1.-.79*closing);
    vec3 outgoing = albedo * band;
    float contourTint = smoothstep(-.107,-.01,local.y)*(1.-smoothstep(.01,.068,local.y));
    outgoing *= 1. - vec3(.0,.092,.072) * contourTint * (1.-lit);
    outgoing *= 1. - vec3(.019,.035,.036) * (1.-smoothstep(-.142,-.095,local.y));
    // Extend the small painted nose into the facing side plane. The lower
    // edge stays at the tip as the fill and key exchange sides.
    float flank = -sign(light.x)*local.x;
    float base = -.021 + .35*flank;
    float tip = smoothstep(base-.004,base,local.y)*(1.-smoothstep(.005,.018,local.y+flank*.85));
    float nose = smoothstep(-.001,.005,flank)*(1.-smoothstep(.009,.022,flank));
    outgoing *= 1.-vec3(.142,.315,.264)*nose*tip*fade*smoothstep(.06,.44,abs(light.x));
    outgoing += vec3(.074,.034,.022) * (1.-smoothstep(.0,.36,edge)) * smoothstep(.02,.82,shade);
    outgoing *= mix(vec3(.82,.73,.74),vec3(1.),smoothstep(.025,.36,edge));
    // A fine warm line separates the chin from the neck. For a curved
    // surface, the square of the facing cosine grows with screen distance.
    float rim = 1.-smoothstep(.03,.98,edge/max(.001,2.08*fwidth(edge)));
    outgoing *= 1. - vec3(.61,.774,.754)*rim*(1.-smoothstep(.015,.10,local.y));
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
      glints: { value: new T.Vector4(...glints[i]) },
      lash: { value: new T.Vector2(...eyelids) },
      skin: { value: new T.Color(skin) },
      ground: { value: new T.Color(paper[i]) },
      openLid: { value: 1 },
    },
  })
}
