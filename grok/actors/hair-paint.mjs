import * as T from 'three'

// The gradients are anchored to the sculpt. Turning under the world key
// modulates their intensity without sliding painted marks across the face.
export function hairMaterial(base, shine, silkEdges) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    defines: silkEdges ? { SILK_EDGES: 1 } : {},
    fog: true,
    uniforms: T.UniformsUtils.merge([
      T.UniformsLib.fog,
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
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <fog_pars_vertex>
      void main(){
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
      #include <fog_pars_fragment>
      float stroke(float d,float radius,float aa){
        return 1.-smoothstep(radius,radius+aa,abs(d));
      }
      void main(){
        float u=brush.x,t=brush.y,k=floor(u),s=fract(u);
        float seed=fract(sin(k*71.37+1.42)*317.19);
        float aa=clamp(fwidth(u)*.64,.002,.22);
        float key=dot(normalize(wn)*(gl_FrontFacing?1.:-1.),normalize(vec3(-.41,.76,.51)));
        float ridge=smoothstep(.06,.44,s)*(1.-.24*smoothstep(.58,1.,s));
        vec3 col=ground*(dye*(.82+.19*ridge)*(.79+.33*smoothstep(-.32,.47,key)));
        float flow=.065*sin(4.8*t+k)*sin(3.14159*t);
        float groove=stroke(min(s,1.-s),.013,aa);
        float filament=stroke(s-.20-flow,.008,aa)*smoothstep(.03,.27,t)*(1.-smoothstep(.70,.98,t));
        col*=1.-(.16*groove+.16*filament)*(.42+.58*seed)*(1.-smoothstep(.08,.22,aa));
        float arc=local.y+.19*local.x-.06*local.z;
        float band=(arc-.256)/.083;
        float halo=exp(-band*band);
        // A second narrow reflection follows the lower curve of a loose
        // section. It fades into the root instead of ringing the entire head.
        float edge=stroke(s-.73-.09*sin(4.*t+k),.017,aa);
        float satin=smoothstep(.29,.59,t)*(1.-smoothstep(.81,1.,t));
        col=mix(col,silk,.19*edge*satin*(.3+.7*seed)*(1.-smoothstep(.06,.19,aa)));
        float spread=(s-.42-flow)/.29;
        float shoulder=exp(-spread*spread);
        col=mix(col,silk,.30*halo*(.28+.72*shoulder)*(.55+.45*seed));
        // Broken broad reflections across the crown and a fine tapered
        // glancing stroke down selected side locks.
        float center=.268+.021*sin(1.3*k)+.019*s+.009*sin(s*4.);
        float width=.001+.007*pow(max(0.,sin(3.14159*s)),1.4);
        float glint=stroke(arc-center,width,max(.004,fwidth(arc)));
        float cut=smoothstep(.10,.26,s)*(1.-smoothstep(.69,.87,s));
        col=mix(col,silk,glint*cut*(.02+.38*smoothstep(.23,.77,seed))*smoothstep(-.34,.47,key));
        // Close-cut temples have a soft nap beneath the swept panels.
        float crop=1.-smoothstep(.695,.715,dye);
        float fade=1.-smoothstep(-.084,.205,local.y);
        vec3 nap=mix(ground*.59,silk,.045+.13*fade)*(.78+.36*smoothstep(-.53,.55,key));
        // Feather the clipper fade with short slanted marks. Filter the
        // small marks away when they become subpixel in the travel camera.
        vec2 stubble=vec2(u*10.,local.y*87.+u*3.1);
        float tuft=stroke(fract(stubble.x+.31*sin(floor(stubble.y)*9.9))-.5,.07,.12)
          *(1.-smoothstep(.13,.49,abs(fract(stubble.y)-.5)));
        float grain=1.-smoothstep(.22,.65,max(fwidth(stubble.x),fwidth(stubble.y)));
        nap*=1.-.26*tuft*grain;
        col=mix(col,nap,crop*.85);
        float fiber=stroke(s-.31-flow*.8,.005,aa)*smoothstep(.22,.43,t)*(1.-smoothstep(.71,.92,t));
        col*=1.-.17*fiber*(1.-smoothstep(.06,.18,aa));
        float streak=stroke(s-.65-flow,.010,aa)*sin(3.14159*t);
        col=mix(col,silk,.14*streak*seed*(1.-smoothstep(.08,.22,aa)));
        vec3 n=normalize(wn)*(gl_FrontFacing?1.:-1.);
        float rim=1.-smoothstep(.06,.34,abs(dot(n,normalize(sight))));
        float rimKey=smoothstep(-.25,.70,dot(n,normalize(vec3(.60,.39,-.53))));
        col=mix(col,silk,rim*(.06+.48*rimKey));
        #ifdef SILK_EDGES
        // A long reflection rides one shoulder of each lock. Break it
        // along the flow and filter the fine edge at companion scale.
        float curve=.75+.105*sin(t*5.+seed*3.);
        float lobe=(s-curve)/(.09+.055*seed);
        float sheen=exp(-lobe*lobe);
        float span=smoothstep(.12,.36,t)*(1.-smoothstep(.62,.94,t));
        float facing=smoothstep(-.4,.55,key);
        float edgeLight=stroke(s-curve,.012,aa)*(1.-smoothstep(.08,.26,aa));
        col*=.89+.11*ridge;
        col=mix(col,silk,span*facing*(.25*sheen+.21*edgeLight)*(1.-crop));
        float filamentRim=1.-smoothstep(.025,.22,abs(dot(n,normalize(sight))));
        col=mix(col,mix(silk,vec3(.95,.9,.86),.25),.33*filamentRim*rimKey*(1.-crop));
        #endif
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}
