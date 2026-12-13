import { Color, Vector4 } from 'three'

// The last two controls describe lash weight and sideways gaze. The eye
// opening, tilt and silhouette are independent of the color palette.
// prettier-ignore
const designs = {
  //           light     iris      ink       width   height  tilt   curve  lash    gaze
  marshal:    [0xffb180, 0xd62c3d, 0x40151e, .174,   .092,   .207,  .645,  .096,   .001],
  ironwright: [0xffe7a5, 0xd78b37, 0x241c2a, .179,   .086,   .084,  .72,   0,      .003],
  pathfinder: [0xffe984, 0x91ac44, 0x252528, .164,   .148,   .041,  .12,   .72,    .004],
  runekeeper: [0xffb1cc, 0x8a4da9, 0x310f2e, .179,   .108,   .068,  .58,   1,      .003],
  glasswing:  [0x9affee, 0x256bb1, 0x323452, .174,   .098,   .004,  .49,   .96,    .001],
  watchtower: [0xffce67, 0xba5931, 0x281824, .174,   .089,   .255,  .61,   0,      .002],
  aegis:      [0xfff4a4, 0xef9a2a, 0x1d2331, .164,   .091,   .108,  .74,   .27,    .003],
  thorn:      [0xffb897, 0xe93559, 0x390f26, .173,   .132,   .13,   .36,   1,      .014],
  astrolabe:  [0xa3e8ff, 0x6751bd, 0x261c3c, .173,   .122,   .013,  .36,   .8,    -.009],
  oathkeeper: [0xfbcaff, 0x7864dd, 0x50302e, .17,    .137,   .084,  .4,    .93,    .003],
  goldveil:   [0xe2ff9a, 0x4b984e, 0x44232a, .167,   .14,    .074,  .24,   .94,    .002],
  augur:      [0xffbc9a, 0xe14b78, 0x492134, .175,   .127,   .045,  .46,   1,      .002],
  herald:     [0xdcb8ff, 0x795bd5, 0x271937, .174,   .094,   .197,  .63,   .14,    .002],
}

// Maximum drift of the gaze as the camera moves from front to profile.
export const gazeTravel = 0.014

export function eyeUniforms(alias, [top, bottom]) {
  const [light, iris, ink, width, height, tilt, curve, lash, gaze] = designs[alias]
  // xy gives the radii in UV space. zw locates the primary reflection
  // relative to the pupil in units of those radii.
  const lens = new Vector4(
    0.079 + 0.026 * lash,
    0.082 + 0.018 * lash,
    -0.254 - 0.084 * lash,
    // Tuck this reflection just below Astrolabe's center strand on the turn.
    alias === 'astrolabe' ? -0.18 : -0.22 - 0.038 * lash,
  )
  const u = 0.5 + gaze + lens.x * lens.z
  const v = 0.5 * (top + bottom) - 0.003 + lens.y * lens.w
  return {
    irisLight: { value: new Color(light) },
    irisHue: { value: new Color(iris) },
    lineInk: { value: new Color(ink) },
    eyeShape: { value: new Vector4(width, height, tilt, curve) },
    lens: { value: lens },
    glints: { value: new Vector4(u - 0.244, v, u + 0.244, v) },
    flourish: { value: lash },
  }
}

// Shared by all thirteen face materials. Work in UV space up to the iris,
// then use pupil-local coordinates for the colored rings and reflections.
export const eyeShader = /* glsl */ `
uniform vec3 irisLight, irisHue, lineInk;
uniform vec4 eyeShape, lens, glints;
uniform float flourish;

float dab(vec2 q,vec2 p,vec2 radius,float feather){
  float r=length((q-p)/radius);
  return 1.-smoothstep(1.-feather,1.+feather,r);
}
float pen(float d,float radius,float aa) {
  return 1.-smoothstep(radius-aa,radius+aa,abs(d));
}

vec3 gemstone(vec2 q,float aa) {
  float r=length(q);
  vec3 night=lineInk*.19+irisHue*.021;
  float band=smoothstep(-.45,.9,q.y);
  vec3 col=mix(night,irisHue*.84,band*.87);
  float horizon=.16-.35*q.x*q.x;
  float lower=smoothstep(horizon-aa-.008,horizon+aa+.008,q.y);
  col=mix(col,mix(irisHue,irisLight,smoothstep(.18,.91,q.y)),.64*lower);
  // A ring of cut light climbs each side of the pupil.
  float fire=pen(length(q*vec2(1.,.88)-vec2(0.,-.12))-.71,.049,aa)*smoothstep(-.12,.4,q.y);
  col=mix(col,irisLight,fire*.63);
  col=mix(col,mix(night,irisHue*.22,lower),smoothstep(.82-aa,.96+aa,r));
  vec2 pup=(q-vec2(0.,-.11))*vec2(1.18,.83);
  float pupil=length(pup);
  col=mix(col,irisHue*.3+night,.89*(1.-smoothstep(.43-aa,.56+aa,pupil)));
  col=mix(col,night*.6,.96*(1.-smoothstep(.29-aa,.33+aa,pupil)));
  col+=irisLight*(.62*dab(q,vec2(-.38,.50),vec2(.089,.117),aa*4.5)
              +.47*dab(q,vec2(.43,.33),vec2(.062,.154),aa*4.5));
  // A high key and a small cool return, both clipped by the moving lid.
  vec2 keySize=vec2(.156,.133)+.014*flourish+min(.178,aa*.66);
  float hi=dab(q,lens.zw,keySize,min(1.,aa*4.2));
  float fleck=dab(q,vec2(.517,.296),vec2(.091,.052),min(1.,aa*8.));
  float dust=dab(q,lens.zw+vec2(.234,.075),vec2(.044,.054),min(1.,aa*12.));
  float sky=pen(q.y+.31+.36*q.x,.067,.046+aa)*smoothstep(.13,.57,abs(q.x));
  // A curved reflection connects the key to the side of the iris.
  float skyLine=pen(q.y+.51+.18*q.x-.34*q.x*q.x,.095,aa+.062);
  col=mix(col,vec3(.49,.54,.88),.21*sky+.19*skyLine);
  float pool=pen(length((q-vec2(.04,-.09))*vec2(.87,1.))-.746,.115,aa+.047);
  col+=irisLight*pool*smoothstep(.18,.72,q.y)*.42;
  float flame=abs(q.x)-(.158+.41*q.y);
  float arc=pen(length(q*vec2(.971,.888))-.691,.028,aa)*smoothstep(.2,.52,q.y);
  float knot=pen(flame,.025,.013+aa)*pen(q.y-.375,.102,.041+aa);
  col=mix(col,vec3(.47,.31,.42),.061);
  col=mix(col,irisLight,.53*max(arc,knot));
  col+=.47*dab(q,vec2(.027,.644),vec2(.143,.036),aa*6.)*irisLight;
  // The answering light belongs inside the iris and disappears under a blink.
  if(riverLight>0.001){
    float glint=dab(q,vec2(.28,.18),vec2(.12,.102),min(1.,aa*4.4));
    col+=vec3(1.,.67,.16)*glint*riverLight;
  }
  return mix(col,vec3(1.09,1.069,1.06),max(hi,max(fleck*.97,dust*.82)));
}

vec3 eyePaint(vec3 skinBase,vec2 uv,vec2 px,float openness,float fade){
  float aa=clamp(max(px.x,px.y)*.56,.0016,.034);
  float signX=sign(uv.x-.5),x=abs(uv.x-.5);
  float d=(x-.254)/eyeShape.x;
  float z=clamp(d,-1.,1.);
  float t=abs(d);
  // The same three weights deform the mesh and drive the painted lid.
  // Focus lowers it, flinch opens it and relief softens its corner.
  // Concern lifts the inner lid, a smile carries the lower lid upward.
  float worry=smoothstep(.0,.61,-feeling.x)*max(0.,feeling.y);
  float size=eyeShape.y*(1.087-.125*reaction.x+.15*reaction.y-.035*reaction.z+.209*feeling.z);
  float center=.5*(lash.x+lash.y);
  float s=z*z;
  float k=mix(s,s*s,eyeShape.w);
  float arc=center-size*((eyeShape.z+.082*reaction.x-.037*reaction.y-.103*feeling.y-.159*worry)*z-.055*s);
  float tail=smoothstep(.49,1.,z);
  float upper=arc+.008*lowerGaze-size*((.54+.048*z)*(1.-k)+.344*tail)+.002;
  float lower=arc+size*((.47+.01*z)*(1.-mix(s,s*s,.29))-.344*tail)+.004;
  lower-=.016*max(0.,feeling.x)*(1.-s);
  upper-=.009*worry*(1.-s);
  float fold=1.-smoothstep(.08,1.,openness);
  float delight=smoothstep(.58,.94,feeling.x);
  float shut=arc+size*mix(.50-.485*s,-.012+.31*s,delight);
  float lane=mix(upper,shut,fold);
  float gap=uv.y-lane;
  float edge=smoothstep(-1.035,-.8,d)*(1.-smoothstep(.72,.995,d));

  float glaze=pen(uv.y-upper+.021,.022,.033)*edge;
  vec3 col=mix(skinBase,skinBase*vec3(.97,.471,.555),glaze*(.28+.32*flourish));
  float line=smoothstep(-.91,-.38,d)*(1.-smoothstep(.13,.74,d));
  col=mix(col,lineInk,.73*line*pen(uv.y-(upper-.036-.009*z),.0028,aa)*(.82-.53*fold));

  float tear=pen(uv.y-lower-.009,.011,aa+.012)*edge;
  col*=1.-vec3(.019,.262,.227)*tear*flourish;
  float socket=smoothstep(-aa,aa,gap)*(1.-smoothstep(lower-aa,lower+aa,uv.y))
        *(1.-smoothstep(.907,1.003+aa,t))*(1.-smoothstep(.43,.82,fold));
  vec3 white=mix(vec3(.21,.171,.26),vec3(.938,.825,.781),smoothstep(.014,.036+aa,gap));
  white=mix(white,skinBase,smoothstep(.698,1.,t)*.34);
  vec2 reflection=signX<0.?glints.xy:glints.zw;
  vec2 pupil=reflection-lens.xy*lens.zw;
  pupil.x+=feeling.w+${gazeTravel}*clamp(focusAngle,-1.,1.);
  pupil.y+=.007*feeling.z+.026*lowerGaze;
  vec2 eye=(uv-pupil)/(lens.xy*(1.-.102*reaction.y+.02*reaction.z-.081*feeling.z));
  float irisAA=clamp(aa/lens.y,.011,.69);
  // Let the lid cut the full iris and both lights in the same pass.
  vec3 jewel=gemstone(eye,irisAA)*(1.-.9*fold);
  float lidShadow=1.-smoothstep(.004,.031+aa,gap);
  jewel*=1.-lidShadow*vec3(.48,.49,.37);
  vec3 inside=mix(white,jewel,1.-smoothstep(1.-irisAA,1.+irisAA,length(eye)));
  col=mix(col,inside,socket);

  // The outer flick grows out of the lid. Keep the taper and the last
  // wedge of white on the same curve during the blink.
  float wing=smoothstep(.34,1.,d);
  float arcLength=mix(1.13,1.27,eyeShape.w);
  float extension=max(0.,d-.85);
  float closed=shut-.005+.019*tail-(.112+.028*flourish)*extension;
  float slope=.01+eyeShape.z*.29+.05*(1.-eyeShape.w);
  float upturn=arc-size*.387-.002-slope*extension-.195*extension*extension;
  float centerLine=mix(mix(upper-.003,upturn,wing),closed,fold);
  float pressure=smoothstep(-1.08,.43,d)*(1.-smoothstep(.678,arcLength+.03,d));
  float width=(.0025+mix(.0105,.016,flourish)*pressure)*(1.-.10*fold);
  // Widen the stroke at roster distance, without thickening a close-up.
  float distant=smoothstep(.006,.025,aa);
  width+=.004*distant*pressure;
  float trace=pen(uv.y-centerLine,width,aa)*smoothstep(-1.09,-.84,d)
      *(1.-smoothstep(arcLength-.16,arcLength,d));
  float corner=smoothstep(.26,.77,d)*(1.-smoothstep(.89,1.008,d));
  float outer=pen(uv.y-lower+.001,.0046+.0023*eyeShape.w,aa)*corner;
  float lowerLine=pen(uv.y-lower-.0005,.00285,aa)*edge;
  col=mix(col,lineInk*1.16,min(1.,.61*lowerLine+.86*outer)*(1.-fold));

  // Three fine strokes fan out with diminishing curvature.
  float splash=0.;
  for(int j=0;j<3;j++){
    float f=float(j);
    float along=d-(.05+.13*eyeShape.w+.421*f-.047*f*f);
    float reach=.157+.046*f+.091*eyeShape.w;
    float progress=clamp(along/reach,0.,1.);
    float alongFade=smoothstep(-.036,.019,along)*(1.-smoothstep(.56,1.,progress));
    float flick=uv.y-centerLine+.006+(.249-.038*f)*along-.0065*sin(3.14*progress);
    splash=max(splash,pen(flick,.008*(1.-.721*progress),aa)*alongFade);
  }
  float feather=pen(uv.y-lower-.003-.32*(d-.58),.0031,aa)
    *smoothstep(.49,.59,d)*(1.-smoothstep(.6,.739,d));
  float tip=pen(uv.y-lower-.003-.183*(d-.36),.0024,aa)*smoothstep(.31,.36,d)*(1.-smoothstep(.395,.52,d));
  float lashAccent=max(feather,tip)*(1.-fold)*(.24+.56*flourish);
  col=mix(col,lineInk,max(lashAccent,splash*flourish));
  vec3 ink=mix(lineInk*.16,lineInk*.93,smoothstep(.48,1.15,d));
  ink=mix(ink,vec3(.205,.03,.035),.48*flourish*wing);
  col=mix(col,ink,trace);
  float inner=pen(uv.y-centerLine+.007,.002,aa)*pen(d-.157,.114,.059);
  col=mix(col,lineInk*2.21,.43*inner*(1.-distant));
  // Small glint on the lower lid and a single highlight above the crease.
  float wet=pen(uv.y-lower-.008,.0024,aa)*pen(d+.167,.145,.067);
  float gloss=pen(uv.y-upper+.027,.0047,aa)*pen(d-.03,.075,.118);
  col=mix(col,vec3(1.23,.876,.733),max(wet,gloss)*(.35+.25*flourish)*(1.-fold));
  float lidShade=smoothstep(upper-.094,upper,uv.y)*(1.-smoothstep(upper,upper+.036,uv.y));
  col*=1.-vec3(.105,.251,.221)*lidShade*edge*(1.-.79*fold);
  return mix(skinBase,col,fade);
}
`
