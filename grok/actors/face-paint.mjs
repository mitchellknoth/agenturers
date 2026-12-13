import { bakeContact } from './contact-print.mjs'
import * as T from 'three'
import { eyeUniforms, eyeShader } from './eyes.mjs'
import { mouthLead, mouthShader } from './mouth.mjs'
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
  bakeContact(head, 'facePaint', 'fringe', { originY: -0.1, minZ: 0.106 })
}

const vertexShader = /* glsl */ `
  varying vec3 local;
  varying vec3 view;
  varying vec3 n;
  varying vec2 paint;
  varying vec3 keyLocal;
  varying vec3 reaction;
  varying float focusAngle;
  varying vec3 sceneTint;
  ${portraitLighting}
  #include <fog_pars_vertex>
  #include <morphtarget_pars_vertex>
  void main() {
    vec3 key;
    portraitLight(key,sceneTint);
    #ifdef USE_MORPHTARGETS
      reaction=vec3(morphTargetInfluences[0],morphTargetInfluences[1],morphTargetInfluences[2]);
    #else
      reaction=vec3(0.);
    #endif
    focusAngle=dot(normalize(cameraPosition-modelMatrix[3].xyz),normalize(modelMatrix[0].xyz));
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
  uniform vec3 skin;
  uniform vec3 ground;
  uniform float openLid;
  uniform vec4 vowel;
  uniform vec4 feeling;
  uniform float lowerGaze;
  uniform float riverLight;
  uniform float fluster;
  varying vec3 local;
  varying vec3 view;
  varying vec3 n;
  varying vec2 paint;
  varying vec3 keyLocal;
  varying vec3 reaction;
  varying float focusAngle;
  varying vec3 sceneTint;
  #include <common>
  #include <fog_pars_fragment>
  ${eyeShader}
  ${mouthShader}
  void main() {
    vec2 uv = paint;
    float x = abs(uv.x - .5);
    // Fade into the complexion around the temples, chin and back. Clamp
    // *before* addressing the atlas to avoid sampling the neighbouring face.
    float fade = (1.-smoothstep(.405,.496,x)) * smoothstep(.024,.105,local.z);
    vec2 pixel=fwidth(uv);
    vec3 albedo=skin*mix(vec3(1.018,1.115,1.229),vec3(1.055,1.235,1.443),.32+.68*flourish);
    vec2 blush = vec2((abs(local.x)-.097)/.049,(local.y-.013)/.033);
    float glow=exp(-dot(blush,blush))*fade;
    albedo=mix(albedo,vec3(.95,.19,.19)*(.58+skin*.61),glow*(.082+.176*flourish));
    // A delayed flush runs under the eyes and fades across the nose.
    // Anchor it on the model so it follows the turn and the moving jaw.
    if(fluster>.001){
      vec2 warmth=(blush-vec2(-.23,-.14))*vec2(.69,.98);
      float hue=exp(-dot(warmth,warmth))*fade;
      albedo=mix(albedo,vec3(.98,.125,.19)*(.59+skin*.54),hue*.305*fluster);
    }
    // A soft wash along the cheekbone ties the painted details into the skin.
    float warm=pen(local.y-.012,.008,.039)*fade*(1.-smoothstep(.13,.17,abs(local.x)));
    albedo*=1.-vec3(.003,.068,.055)*warm*(.63+.37*flourish);
    // Lift just the drawing from the atlas. Reject its paper tone to
    // keep the skin gradient continuous around the new eye openings.
    // A lifted inner third reads as worry. An angry brow carries its
    // weight near the nose. Give one side the lead on a wry expression.
    bool inDialogue=vowel.w>=0.;
    vec2 art=uv;
    float worried=0.;
    if(inDialogue){
      float inner=1.-smoothstep(.1,.36,x);
      worried=smoothstep(.0,.61,-feeling.x)*max(0.,feeling.y);
      float arch=fluster*.035*inner+feeling.y*(.009+.050*inner)+.014*sign(uv.x-.5)*feeling.x
                +worried*(.104-.297*x);
      float surprise=smoothstep(.26,.93,feeling.z);
      float bend=1.-smoothstep(.0,.16,abs(x-.235));
      arch+=worried*(.012-.069*smoothstep(.13,.39,x))
           +surprise*(.041*bend-.039*inner-.012)
           +min(feeling.y,0.)*(.020*inner-.012*bend);
      art.y+=arch*(1.-smoothstep(.264,.358,uv.y));
    }
    vec2 source=(cell+clamp(art,.022,.978))*.25;
    vec3 ink=texture2D(atlas,source,-.29).rgb;
    vec3 wash=texture2D(atlas,source,2.25).rgb;
    vec3 pigment=min(ink/max(ground,wash),vec3(1.));
    float mask=smoothstep(.058,.17,art.y)*(1.-smoothstep(.861,.959,uv.y));
    // The inner tips of the straight brows sit below the outer arch.
    float lift=.065*(1.-smoothstep(.062,.237,x));
    float brow=1.-smoothstep(.234+lift,.275+lift,art.y);
    float cheeks=smoothstep(.445,.496,uv.y)*(1.-smoothstep(.609,.656,uv.y));
    float mouth=inDialogue?0.:smoothstep(.698,.758,uv.y)*(1.-smoothstep(.117,.166,x));
    float scale=smoothstep(.004,.025,pixel.y);
    float density=ink.r/ground.r;
    vec3 color=mix(ink,albedo*pigment,smoothstep(.135,.38,density));
    color*=1.-(.134+.54*scale)*(1.-smoothstep(.17,.88,density));
    if(hasPaint){
      // The dialogue mouth is drawn separately. Let the same continuous
      // brow mask taper both the atlas stroke and its extra pressure.
      if(inDialogue){
        float force=clamp(abs(feeling.y)+.23,0.,1.);
        float nib=force*(1.-smoothstep(.14,.36,x));
        float depth=1.-smoothstep(.24,.92,density);
        color=mix(color,lineInk*1.8,depth*(.31+.52*nib));
      }
      albedo=mix(albedo,color,clamp(brow+mouth,0.,1.)*fade*mask);
      // A little color along the lip edge survives even at Party distance.
      float lip=inDialogue?0.:pen(uv.y-.82,.014,.026)*pen(x,.102,.041)*fade;
      albedo*=1.-vec3(.012,.109,.081)*lip;
      float glimmer=smoothstep(1.31,1.72,ink.g/ground.g)*mouth;
      albedo=mix(albedo,vec3(1.049,.797,.681),.59*glimmer*fade);
      vec3 stipple=min(ink/max(wash,.005*ground),vec3(1.));
      albedo*=mix(vec3(1.),stipple*stipple,cheeks*fade*(1.-smoothstep(.005,.022,pixel.y))*.78);
    }else if(!inDialogue){
      albedo=mix(albedo,vec3(.124,.038,.045),pen(uv.y-.812+.39*x*x,.005,.003+pixel.y*.51)*pen(x,.108,.025)*fade);
    }
    if(inDialogue && x<.232 && uv.y>.647 && fade>0.) albedo=articulate(albedo,uv,pixel,fade,worried);
    if(fade>0. && x>.025 && uv.y>.108 && uv.y<.566)
       albedo=eyePaint(albedo,uv,pixel,openLid,fade);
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
    float transition = max(.137, fwidth(shade));
    float lit = mix(smoothstep(-.47,.26,shade),smoothstep(-.065-transition,-.065+transition,shade),.62);
    vec3 band = mix(vec3(.743,.544,.645),vec3(1.112,1.073,1.06),lit*(1.-.78*underside));
    vec2 maskUV = (local.xy + vec2(.2,.1) + light.xy * vec2(.022,.031)) / .4;
    float contact = texture2D(fringe,maskUV,1.9).r * smoothstep(.014,.11,local.z)
      * smoothstep(.013,.085,local.y);
    band *= mix(vec3(1.),vec3(.664,.444,.545),contact);
    band *= mix(vec3(1.),vec3(.84,.72,.73),smoothstep(.085,.19,local.y));
    float edge = max(dot(normalize(n),normalize(view)),0.);
    // Turn the cheek into the ear with a cooler half tone, then let
    // the foreground cheek catch a ribbon of warm reflected light.
    float turn=smoothstep(.60,.95,abs(side))*(1.-smoothstep(.04,.118,local.y));
    band*=mix(vec3(1.),vec3(.88,.74,.81),turn);
    vec3 outgoing = albedo * band;
    outgoing+=vec3(.088,.055,.041)*glow*(1.-turn);
    // Let the half-tone climb from the jaw to the ear. Keep the chin
    // in light, with a softer turn on the side facing the key.
    float cheekX=abs(side);
    float cheekY=local.y+.144-.192*cheekX*cheekX;
    float wrap=smoothstep(-.31,.5,side*light.x);
    float flesh=smoothstep(.012,.074,local.z)*(1.-smoothstep(.022,.061,local.y));
    float plane=(1.-smoothstep(-.037,.035,cheekY))*smoothstep(.03,.68,cheekX);
    outgoing*=1.-vec3(.256,.446,.365)*plane*flesh*(1.-.46*wrap);
    float crest=1.-smoothstep(.002,.074,abs(cheekY-.048));
    outgoing+=albedo*vec3(.134,.078,.061)*crest*flesh*smoothstep(.23,.65,cheekX)*(.39+.61*wrap);
    float contourTint = smoothstep(-.107,-.01,local.y)*(1.-smoothstep(.01,.068,local.y));
    outgoing *= 1. - vec3(.0,.092,.072) * contourTint * (1.-lit);
    outgoing *= 1. - vec3(.019,.035,.036) * (1.-smoothstep(-.142,-.095,local.y));
    // Extend the small painted nose into the facing side plane. The lower
    // edge stays at the tip as the fill and key exchange sides.
    float flank = -sign(light.x)*local.x;
    float base = -.021 + .35*flank;
    float tip = smoothstep(base-.004,base,local.y)*(1.-smoothstep(.005,.018,local.y+flank*.85));
    float nose = smoothstep(-.001,.005,flank)*(1.-smoothstep(.009,.022,flank));
    outgoing *= 1.-vec3(.085,.175,.16)*nose*tip*fade*smoothstep(.06,.44,abs(light.x));
    float noseStroke=pen(local.x-.0017,.00135,.0014+fwidth(local.x)*.57)
      *smoothstep(-.022,-.019,local.y)*(1.-smoothstep(-.015,-.007,local.y));
    outgoing=mix(outgoing,vec3(.15,.031,.025),noseStroke*fade*.95);
    float peak=pen(local.x+.001,.0016,.0011+fwidth(local.x)*.48)*pen(local.y+.007,.0023,fwidth(local.y)+.002);
    outgoing=mix(outgoing,vec3(1.,.904,.803),peak*fade*.43);
    outgoing += vec3(.195,.116,.087) * (1.-smoothstep(.05,.38,edge)) * smoothstep(.02,.82,shade);
    float bounce=(1.-smoothstep(.125,.39,edge))*(1.-lit);
    outgoing+=vec3(.039,.027,.059)*bounce;
    outgoing*=mix(vec3(.829,.759,.776),vec3(1.),smoothstep(.025,.31,edge));
    // A fine warm line separates the chin from the neck. For a curved
    // surface, the square of the facing cosine grows with screen distance.
    float rim = 1.-smoothstep(.03,.98,edge/max(.001,2.74*fwidth(edge)));
    outgoing *= 1. - vec3(.739,.838,.85)*rim*(1.-smoothstep(.015,.10,local.y));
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
      ...eyeUniforms(alias, eyelids),
      atlas: sheet,
      hasPaint,
      fringe: { value: null },
      cell: { value: new T.Vector2(i % 4, Math.floor(i / 4)) },
      lash: { value: new T.Vector2(...eyelids) },
      skin: { value: new T.Color(skin) },
      ground: { value: new T.Color(paper[i]) },
      openLid: { value: 1 },
      leadLip: { value: mouthLead(alias) },
      vowel: { value: new T.Vector4(0, 0, 0, -1) },
      lowerGaze: { value: 0 },
      riverLight: { value: 0 },
      fluster: { value: 0 },
      feeling: { value: new T.Vector4(0, 0, 0, 0) },
    },
  })
}
