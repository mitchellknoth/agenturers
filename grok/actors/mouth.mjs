// Keep the leading corner on the same side as the sculpted cheek.
export const mouthLead = (alias) =>
  ['pathfinder', 'marshal', 'augur', 'thorn', 'herald'].includes(alias) ? -1 : 1

// Aperture, enamel and tongue share the same moving face UVs.
export const mouthShader = /* glsl */ `
uniform float leadLip;
vec3 articulate(vec3 base,vec2 uv,vec2 px,float fade,float worried){
  float open=vowel.x, roundness=max(vowel.y,0.), spread=max(-vowel.y,0.);
  float smile=feeling.x;
  float pull=open*(1.-roundness)+.48*spread;
  float width=(.098+.022*flourish+.014*smile+.037*pull+.018*spread)*(1.-.478*roundness);
  float d=leadLip*(uv.x-.5)/width;
  d/=1.+sign(d)*(.054*pull+.028*smile);
  float x=min(1.,abs(d)), arch=1.-x*x;
  float aa=clamp(.49*max(px.y,px.x*.74),.0015,.024);
  float corners=1.-smoothstep(.92-aa/width,1.045+aa/width,abs(d));
  // Keep one corner taut while the opposite side drops with the jaw.
  // Raised inner brows and a downturned lip cue concern together. Let
  // the corners sink on stressed vowels, easing into a rounded pucker.
  float pucker=smoothstep(.06,.75,roundness);
  float stretch=smoothstep(.16,.94,open);
  float drop=worried*open*(1.-pucker);
  float cant=(.007*smile+.008*pull)*d*(1.-.56*pucker)-.038*drop*x*x;
  cant+=.012*fluster*d*x*(1.-open);
  // Round vowels purse both corners even through a smile. Let the upper
  // lip flatten on a long open sound without losing its leading corner.
  float lift=(.032*smile+.004)*(1.-.91*pucker)*(1.-.36*stretch);
  // The mesh lifts each corner separately. As the cheeks rise, borrow
  // a little of the jaw's own vertical axis to keep a continuous lip arc.
  float jaw=.833-(local.y+.076+.009*open-.002*max(0.,smile))/(.28+.136*open);
  float unroll=.28*smoothstep(.10,.34,open)+.41*stretch;
  float y=mix(uv.y,jaw,max(.95*pucker,unroll))-.808-lift*arch+cant;
  y-=.012*pucker*open;
  float bow=.0028*open*pen(d-.035,.015,.41)*(1.-pucker);
  float curve=mix(arch,sqrt(arch),.15+.70*max(stretch,pucker));
  float top=-(.003+.019*open+.031*open*pucker)*curve*(1.+(.23-.44*pucker)*x*x)+bow*arch;
  float bottom=(.002+.074*open-.016*open*pucker)*curve*(1.+.107*d-.073*x*x);
  float height=max(.001,bottom-top);
  float cover=smoothstep(top-aa,top+aa,y)*(1.-smoothstep(bottom-aa,bottom+aa,y));

  // Diffuse pigment above and below the opening. The chin picks up a
  // short cast shadow from the rolled lip, strongest on an open vowel.
  float lower=pen(y-bottom-.006,.004,.024)*corners;
  float upper=pen(y-top+.004,.003,.014)*corners;
  vec3 lip=base*(1.-vec3(.024,.23,.19)*(lower+.68*upper)*(.55+.45*flourish));
  float shadow=pen(y-bottom-.039,.001,.018+aa)*pen(d+.04,.13,.4);
  lip*=1.-vec3(.08,.17,.145)*shadow*open;

  // A darker recess at each corner surrounds a curved tongue. The
  // enamel has its own lower edge and occludes the tongue on consonants.
  float depth=smoothstep(top,top+height,y);
  vec3 inside=mix(vec3(.111,.014,.032),vec3(.42,.061,.076),depth*arch);
  float tip=bottom-height*(.074+.48*vowel.w-.63*(d-.08)*(d-.08));
  vec3 tongue=mix(vec3(.46,.064,.084),vec3(.91,.227,.217),smoothstep(tip,tip+.045,y));
  inside=mix(inside,tongue,smoothstep(tip-aa,tip+aa,y)*smoothstep(.08,.58,vowel.w));
  float rim=min(top+height*.76,top+.005+.021*vowel.z+.0045*open-.012*x*x);
  float tooth=(1.-smoothstep(rim-aa,rim+aa,y))*smoothstep(.033,.17,open);
  vec3 ivory=mix(vec3(.55,.32,.32),vec3(1.,.925,.834),smoothstep(top,top+.008,y));
  inside=mix(inside,ivory,tooth*(1.-.99*pucker)*(1.-smoothstep(.57,.91,x)));
  vec3 ink=mix(lineInk,vec3(.18,.023,.033),.65);
  float seam=pen(y-top,.0034,aa);
  float tuck=pen(y-bottom,.002,aa)*(.43+.54*x);
  vec3 col=mix(lip,inside,cover*corners);
  col=mix(col,ink,max(seam,tuck)*corners);
  float gleam=pen(y-bottom-.012,.002,.005+aa)*pen(d-.14,.103,.18);
  col=mix(col,vec3(1.,.904,.824),gleam*(.37+.27*open));
  return mix(base,col,fade);
}
`
