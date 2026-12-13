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
  // A dark pupil set against a single rising crescent. Keep the
  // brightest pigment low enough to read through a narrowed lid.
  vec3 night=lineInk*.26+irisHue*.021;
  float waterline=.21-.53*q.x*q.x;
  float light=smoothstep(waterline-.085-aa,waterline+.055+aa,q.y);
  vec3 body=mix(night,irisHue*.49,smoothstep(-.4,.48,q.y));
  vec3 pool=mix(irisHue*.92,irisLight,smoothstep(.27,.87,q.y));
  vec3 col=mix(body,pool,.84*light);
  vec2 pupil=(q-vec2(0.,-.093))*vec2(1.18,.81);
  float r=length(pupil);
  col=mix(col,mix(night,irisHue*.28,smoothstep(.04,.49,q.y)),1.-smoothstep(.46-aa,.54+aa,r));
  col=mix(col,night*.63,1.-smoothstep(.331-aa,.369+aa,r));
  float caustic=pen(length((q-vec2(.05,-.17))*vec2(1.,.85))-.718,.065,aa+.026);
  float facet=smoothstep(.23,.57,abs(q.x+.094));
  float well=dab(q,vec2(-.07,.617),vec2(.173,.072),min(1.,aa*6.));
  col+=irisLight*(caustic*(.05+.57*facet)*smoothstep(-.04,.28,q.y)+.42*well);
  col=mix(col,night,smoothstep(.78-aa,.99+aa,length(q)));
  // A cool arch sits behind the reflection. Give the key a slightly
  // angled facet and soften its edge at phone and party distance.
  float sky=pen(q.y+.45+.14*q.x-.27*q.x*q.x,.102,.08+aa);
  col=mix(col,vec3(.354,.389,.676),.30*sky);
  vec2 delta=q-lens.zw;
  delta.y-=.32*delta.x;
  vec2 keySize=vec2(.167,.138)+.01*flourish+min(.141,aa*.6);
  float hi=dab(delta,vec2(0.),keySize,min(1.,aa*4.2));
  float fleck=dab(q,vec2(.475,.313),vec2(.084,.062),min(1.,aa*7.));
  // The answering light belongs inside the iris and disappears under a blink.
  if(riverLight>0.001){
    float glint=dab(q,vec2(.28,.18),vec2(.12,.102),min(1.,aa*4.4));
    col+=vec3(1.,.67,.16)*glint*riverLight;
  }
  return mix(col,vec3(1.32,1.28,1.22),max(hi,fleck*.85));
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
  float worry=max(.53*fluster,smoothstep(.0,.61,-feeling.x)*max(0.,feeling.y));
  float size=eyeShape.y*(1.087-.125*reaction.x+.15*reaction.y-.035*reaction.z+.209*feeling.z);
  float center=.5*(lash.x+lash.y);
  float s=z*z;
  float k=mix(s,s*s,eyeShape.w);
  float arc=center-size*((eyeShape.z+.082*reaction.x-.037*reaction.y-.103*feeling.y-.159*worry)*z-.055*s);
  float tail=smoothstep(.49,1.,z);
  float upper=arc+.008*lowerGaze-size*((.54+.078*z)*(1.-k)+.344*tail)+.002;
  float lower=arc+size*((.47-.026*z)*(1.-mix(s,s*s,.2))-.344*tail)+.004;
  lower-=.016*max(0.,feeling.x)*(1.-s);
  upper-=.009*worry*(1.-s);
  float intent=max(0.,-feeling.y);
  float surprise=smoothstep(.26,.93,feeling.z);
  upper+=(1.-s)*(.014*intent*(.45-z)-.017*surprise+.033*worry*z);
  float fold=1.-smoothstep(.08,1.,openness);
  float delight=smoothstep(.58,.94,feeling.x);
  float shut=arc+size*mix(.50-.485*s,-.012+.31*s,delight);
  float lane=mix(upper,shut,fold);
  float gap=uv.y-lane;
  float edge=smoothstep(-1.035,-.8,d)*(1.-smoothstep(.72,.995,d));

  // The crease recedes into the socket as the lashes shut. Pigment
  // follows the local skin value on either side of the face.
  float crease=upper-.041-.009*z+.008*fold;
  float glaze=pen(uv.y-upper+.019,.031,.042)*edge;
  vec3 col=mix(skinBase,skinBase*vec3(.88,.355,.456),glaze*(.52+.22*flourish)*(1.-.55*fold));
  float line=smoothstep(-.86,-.28,d)*(1.-smoothstep(.24,.83,d));
  col=mix(col,lineInk,.73*line*pen(uv.y-crease,.0036,aa)*(.74-.57*fold));

  float tear=pen(uv.y-lower-.009,.011,aa+.012)*edge;
  col*=1.-vec3(.019,.262,.227)*tear*flourish;
  float socket=smoothstep(-aa,aa,gap)*(1.-smoothstep(lower-aa,lower+aa,uv.y))
        *(1.-smoothstep(.907,1.003+aa,t))*(1.-smoothstep(.43,.82,fold));
  vec3 white=mix(vec3(.29,.247,.372),vec3(.953,.83,.812),smoothstep(.016,.035+aa,gap));
  white=mix(white,skinBase,smoothstep(.698,1.,t)*.34);
  vec2 reflection=signX<0.?glints.xy:glints.zw;
  vec2 pupil=reflection-lens.xy*lens.zw;
  pupil.x+=feeling.w+${gazeTravel}*clamp(focusAngle,-1.,1.);
  pupil.y+=.007*feeling.z+.026*lowerGaze;
  vec2 eye=(uv-pupil)/(lens.xy*(1.-.102*reaction.y+.02*reaction.z-.081*feeling.z));
  float irisAA=clamp(aa/lens.y,.011,.69);
  // Let the lid cut the full iris and both lights in the same pass.
  vec3 jewel=gemstone(eye,irisAA)*(1.-.9*fold);
  float lidShadow=1.-smoothstep(.005,.033+aa,gap);
  jewel*=1.-lidShadow*vec3(.41,.445,.32);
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
  float pressure=smoothstep(-1.05,.34,d)*(1.-smoothstep(.57,arcLength,d));
  float width=(.0022+mix(.013,.018,flourish)*pressure)*(1.-.10*fold);
  // Widen the stroke at roster distance, without thickening a close-up.
  float distant=smoothstep(.006,.025,aa);
  width+=.004*distant*pressure;
  width+=(1.-fold)*pressure*(.004*intent+.001*surprise+.002*worry);
  float trace=pen(uv.y-centerLine+.002*pressure,width,aa)*smoothstep(-1.09,-.84,d)
      *(1.-smoothstep(arcLength-.16,arcLength,d));
  float corner=smoothstep(.26,.77,d)*(1.-smoothstep(.89,1.008,d));
  float outer=pen(uv.y-lower+.001,.0046+.0023*eyeShape.w,aa)*corner;
  float lowerLine=pen(uv.y-lower-.0005,.00285,aa)*edge;
  col=mix(col,lineInk*.84,min(1.,.73*lowerLine+.93*outer)*(1.-fold));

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
  // A tapered return picks up the pilot's ink hue at the outer corner.
  float returnLight=pen(uv.y-centerLine+.009,.0033,aa)*pen(d-.66,.1,.16);
  col=mix(col,lineInk*2.3+.095*irisHue*(1.-fold),returnLight*.66*(1.-distant));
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
