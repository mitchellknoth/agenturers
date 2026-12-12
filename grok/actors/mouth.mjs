// Draw the lips on the same UVs that drive the hinge in expressions.mjs.
// No camera-facing plate. Enamel, tongue and the lip highlight are clipped
// by one aperture, including in profile and under the contact shadow.
export const mouthShader = /* glsl */ `
vec3 articulate(vec3 base,vec2 uv,vec2 px,float fade){
  float open=vowel.x;
  float roundness=max(vowel.y,0.);
  float spread=max(-vowel.y,0.);
  float smile=feeling.x;
  float width=(.092+.025*flourish+.018*smile+.021*spread)*(1.-.47*roundness);
  float d=(uv.x-.5)/width;
  float x=min(1.,abs(d));
  float aa=clamp(.49*max(px.y,px.x*.74),.0015,.024);
  float corners=(1.-smoothstep(.94-aa/width,1.07+aa/width,abs(d)));
  float arc=(.030*smile+.005)*(1.-x*x)-.004*smile*d;
  float envelope=mix(1.-x*x,sqrt(max(0.,1.-x*x)),.1+.74*roundness);
  float y=uv.y-.808-arc;
  float top=-(.0028+.024*open)*envelope-.0032*(1.-x);
  float bottom=(.003+.087*open)*envelope;
  float cover=smoothstep(top-aa,top+aa,y)*(1.-smoothstep(bottom-aa,bottom+aa,y));
  float height=max(.001,bottom-top);
  float warm=pen(y-bottom,.006,.024)*corners;
  vec3 lip=base*mix(vec3(1.),vec3(.94,.68,.70),warm*(.58+.40*flourish));
  vec3 ink=mix(lineInk,vec3(.193,.031,.039),.65);
  float tongue=vowel.w;
  float tip=bottom-height*(.12+.46*tongue-.28*x*x);
  vec3 inside=mix(vec3(.218,.037,.055),vec3(.486,.084,.102),smoothstep(top,bottom,y));
  inside=mix(inside,vec3(.873,.23,.234),smoothstep(tip-aa,tip+aa,y)*tongue);
  float enamel=min(height*.74,.006+.019*vowel.z)*(1.-.7*x*x);
  float tooth=1.-smoothstep(top+enamel-aa,top+enamel+aa,y);
  inside=mix(inside,vec3(1.,.88,.815),tooth*smoothstep(.024,.16,open)*(1.-.67*roundness));
  float edge=pen(y-top,.0037,aa)+pen(y-bottom,.0025,aa);
  float stroke=max(cover,min(1.,edge));
  float center=smoothstep(top+.001-aa,top+.005+aa,y)*(1.-smoothstep(bottom-.005-aa,bottom+aa,y));
  vec3 col=mix(lip,mix(ink,inside,center),corners*stroke);
  float gleam=pen(y-bottom-.017,.003,.004+aa)*pen(d-.033,.133,.14+aa);
  col=mix(col,vec3(1.,.904,.824),gleam*.72);
  return mix(base,col,fade);
}
`
