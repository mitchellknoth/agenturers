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
  float width=(.098+.022*flourish+.014*smile+.037*pull+.018*spread)*(1.-.42*roundness);
  float d=leadLip*(uv.x-.5)/width;
  d/=1.+sign(d)*(.054*pull+.028*smile);
  float x=min(1.,abs(d)), arch=1.-x*x;
  float aa=clamp(.49*max(px.y,px.x*.74),.0015,.024);
  float corners=1.-smoothstep(.92-aa/width,1.045+aa/width,abs(d));
  // Keep one corner taut while the opposite side drops with the jaw.
  // Raised inner brows and a downturned lip cue concern together. Let
  // the corners sink on stressed vowels, easing into a rounded pucker.
  float drop=worried*open*(1.-roundness);
  float cant=(.008*smile+.009*pull)*d-.038*drop*x*x;
  cant+=.012*fluster*d*x*(1.-open);
  float y=uv.y-.808-(.032*smile+.004)*arch+cant;
  float bow=.003*open*pen(d-.035,.015,.41);
  float curve=mix(arch,sqrt(arch),.16+.72*roundness);
  float top=-(.003+.019*open)*curve*(1.+.33*x*x)+bow*arch;
  float bottom=(.002+.083*open)*curve*(1.+.16*d-.19*x*x);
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
  float tip=bottom-height*(.074+.53*vowel.w-.58*(d-.08)*(d-.08));
  vec3 tongue=mix(vec3(.54,.087,.108),vec3(.97,.28,.266),smoothstep(tip,tip+.045,y));
  inside=mix(inside,tongue,smoothstep(tip-aa,tip+aa,y)*smoothstep(.08,.58,vowel.w));
  float rim=min(top+height*.76,top+.006+.024*vowel.z+.004*open-.013*x*x);
  float tooth=(1.-smoothstep(rim-aa,rim+aa,y))*smoothstep(.033,.17,open);
  vec3 ivory=mix(vec3(.55,.32,.32),vec3(1.,.925,.834),smoothstep(top,top+.008,y));
  inside=mix(inside,ivory,tooth*(1.-.84*roundness)*(1.-smoothstep(.57,.91,x)));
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
