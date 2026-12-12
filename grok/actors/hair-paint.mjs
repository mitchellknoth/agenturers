import * as T from 'three'
import { portraitLighting } from './face-light.mjs'

// The gradients are anchored to the sculpt. Turning under the world key
// modulates their intensity without sliding painted marks across the face.
export function hairMaterial(base, shine) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    fog: true,
    lights: true,
    uniforms: T.UniformsUtils.merge([
      T.UniformsLib.fog,
      T.UniformsLib.lights,
      {
        ground: { value: new T.Color(base) },
        silk: { value: new T.Color(shine) },
      },
    ]),
    vertexShader: `
      attribute float pigment;
      varying vec2 brush;
      varying float dye;
      varying vec3 local;
      varying vec3 wn;
      varying vec3 sight;
      varying vec3 keyWorld;
      varying vec3 sceneTint;
      #include <common>
      ${portraitLighting}
      #include <morphtarget_pars_vertex>
      #include <fog_pars_vertex>
      void main(){
        portraitLight(keyWorld,sceneTint);
        #include <begin_vertex>
        #include <morphtarget_vertex>
        vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
        wn=normalize(inverseTransformDirection(normalMatrix*normal,viewMatrix));
        sight=inverseTransformDirection(-mvPosition.xyz,viewMatrix);
        local=position;
        brush=uv;
        dye=pigment;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 ground;
      uniform vec3 silk;
      varying vec2 brush;
      varying float dye;
      varying vec3 local;
      varying vec3 wn;
      varying vec3 sight;
      varying vec3 keyWorld;
      varying vec3 sceneTint;
      #include <fog_pars_fragment>
      float stroke(float d,float radius,float aa){
        return 1.-smoothstep(radius,radius+aa,abs(d));
      }
      void main(){
        float u=brush.x,t=brush.y,k=floor(u),s=fract(u);
        float seed=fract(sin(k*71.37+1.42)*317.19);
        float aa=clamp(fwidth(u)*.64,.002,.22);
        vec3 n=normalize(wn)*(gl_FrontFacing?1.:-1.);
        float key=dot(n,keyWorld);
        float facing=smoothstep(-.58,.70,key);
        float turn=smoothstep(-.19,.21,local.z+.26*local.x);
        vec3 col=ground*dye*(.66+.38*facing+.09*turn)*(.94+.10*seed);
        // Reflect across the curved mass. Lock UVs only interrupt the band;
        // they never drag a highlight from the whorl to the tip.
        float arc=local.y+.13*local.x-.08*local.z+.34*local.x*local.x;
        float height=.248+.012*sin(11.*local.x+.45);
        float bend=.014*sin(3.8*k)+.009*sin(4.*s+k);
        float band=1.-smoothstep(.008,.064,abs(arc-height-bend));
        float segment=smoothstep(.08,.25,s)*(1.-smoothstep(.68,.97,s));
        float lightSide=smoothstep(-.28,.32,local.x+.53*local.z+.05);
        float sweep=band*(.21+.79*lightSide)*(.62+.38*facing);
        col=mix(col,silk,sweep*(.046+.24*segment+.07*seed));
        float painted=1.-smoothstep(.003,.021,abs(arc-height-bend+.002));
        col=mix(col,silk,painted*segment*lightSide*(.03+.17*seed));
        // Small, irregular catches inside the broad reflection. Their hue
        // comes from the hair pigment; the far side of the head stays quiet.
        float catchPlane=exp(-((local.x-.085)/.112)*((local.x-.085)/.112))*smoothstep(.04,.14,local.z);
        float dash=stroke(arc-height-bend-.007,.003,max(.002,fwidth(arc)));
        col=mix(col,silk,.32*catchPlane*dash*segment*smoothstep(.32,.84,seed)*facing);
        // The pony folds away from the forward crown key. A short accent
        // crosses the outward roll just beyond its clasp.
        float pony=(1.-smoothstep(-.32,-.23,local.x));
        float crest=(local.y-.32+.22*(local.x+.34))/.062;
        col=mix(col,silk,pony*exp(-crest*crest)*(.10+.17*segment)*(.45+.55*facing));
        // A broad, tapered plane gives the descending locks volume. Keep its
        // brightest interval short so adjacent locks do not become parallel pipes.
        float flute=sin(3.14159*s);
        float shoulder=.5+.5*cos(3.3*t+.7*k);
        float plane=smoothstep(.09,.88,flute)*(.06+.13*shoulder)*(.28+.72*facing);
        col=mix(col,silk,plane*(.60+.40*seed));
        // A lower, diffuse return helps the long curtains turn over the
        // shoulder. Clip the satin glint to the body of selected sections.
        float lower=1.-smoothstep(.022,.17,abs(arc+.16+.08*local.x));
        col=mix(col,silk,lower*(.035+.12*lightSide)*(.45+.55*facing));
        float end=smoothstep(.20,.38,t)*(1.-smoothstep(.61,.86,t));
        float tapered=stroke(s-.72-.08*sin(t*5.+k),.008,aa);
        float selected=smoothstep(.62,.89,seed)*(1.-smoothstep(.045,.17,aa));
        col=mix(col,silk,tapered*end*selected*.12);
        float rim=1.-smoothstep(.06,.36,abs(dot(n,normalize(sight))));
        float rimKey=smoothstep(.04,.85,dot(n,normalize(vec3(.60,.39,-.53))));
        col=mix(col,silk,rim*(.028+.14*rimKey));
        float crop=1.-smoothstep(.695,.715,dye);
        float fade=1.-smoothstep(-.084,.205,local.y);
        vec3 nap=mix(ground*.66,silk,.036+.075*fade)*(.88+.15*facing);
        col=mix(col,nap,crop*.88);
        gl_FragColor=vec4(col*sceneTint,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}
