import * as T from 'three'
import { portraitLighting } from './face-light.mjs'

// The gradients are anchored to the sculpt. Turning under the world key
// modulates their intensity without sliding painted marks across the face.
export function hairMaterial(base, shine, gilded) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    fog: true,
    lights: true,
    uniforms: T.UniformsUtils.merge([
      T.UniformsLib.fog,
      T.UniformsLib.lights,
      {
        gilded: { value: gilded },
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
      varying float throughLight;
      #include <common>
      ${portraitLighting}
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      #include <fog_pars_vertex>
      void main(){
        portraitLight(keyWorld,sceneTint);
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinbase_vertex>
        #include <skinning_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
        wn=normalize(inverseTransformDirection(normalMatrix*objectNormal,viewMatrix));
        sight=inverseTransformDirection(-mvPosition.xyz,viewMatrix);
        // Use incident scene light for transmission; the studio fill above
        // continues to keep the painted surface readable in shadow.
        throughLight=0.;
        #if NUM_DIR_LIGHTS > 0
          float energy=0.;
          for(int i=0;i<NUM_DIR_LIGHTS;i++){
            float weight=dot(directionalLights[i].color,vec3(.2126,.7152,.0722));
            throughLight+=weight*smoothstep(-.18,.85,
              dot(normalize(mvPosition.xyz),directionalLights[i].direction));
            energy+=weight;
          }
          throughLight/=max(.001,energy);
        #endif
        local=position;
        brush=uv;
        dye=pigment;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform bool gilded;
      uniform vec3 ground;
      uniform vec3 silk;
      varying vec2 brush;
      varying float dye;
      varying vec3 local;
      varying vec3 wn;
      varying vec3 sight;
      varying vec3 keyWorld;
      varying vec3 sceneTint;
      varying float throughLight;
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
        float bend=.020*sin(k*1.73)+.018*(s-.5)*sin(k*2.1)+.007*cos(4.*s+k);
        float lightSide=smoothstep(-.27,.29,local.x+.48*local.z+.06);
        float comb=s-.48-.13*sin(4.2*t+k);
        float spread=.28+.10*seed;
        float width=clamp(fwidth(arc),.002,.05);
        float envelope=1.-smoothstep(.012,.072,abs(arc-height-bend));
        col=mix(col,silk,envelope*(.025+.035*lightSide));
        // A pair of uneven brush marks follows the local part. The narrower
        // edge runs out before its backing wash; the gaps show the root dye.
        float cover=1.-smoothstep(.06,spread,abs(comb));
        float press=.004+.017*cover;
        float distance=arc-height-bend+.012*comb;
        float wash=1.-smoothstep(press,press+.019+width,abs(distance));
        float nib=1.-smoothstep(.002,.007+width,abs(distance+.006));
        col=mix(col,silk,cover*wash*(k>=310. && k<=342. ? .10+.18*seed : .12+.24*seed)*(.39+.61*lightSide)*(.56+.44*facing));
        col=mix(col,silk,nib*cover*cover*(.045+.13*seed)*lightSide);
        // Anchor a dark fold and its soft return to a lock. Vary where each
        // starts and tapers; their widths vanish below a pixel at field size.
        float gate=smoothstep(.13,.42,t)*(1.-smoothstep(.65,.99,t));
        float h=s-.32-.18*sin(4.6*t+k*2.3);
        float fold=stroke(h,.021+.038*gate,aa+.032);
        float detail=1.-smoothstep(.04,.21,aa);
        col*=1.-.24*gate*fold*detail*(.47+.53*seed);
        float sweep=stroke(h-.22,.021,aa+.084);
        float lower=1.-smoothstep(.025,.26,abs(local.y+.20+.18*local.x+.11*sin(k)));
        col=mix(col,silk,gate*sweep*detail*(.095+.15*lower)*(.55+.45*facing));
        // A loaded brush catches one curved shoulder of each sculpted
        // section. The narrow ink return disappears below pixel scale.
        if(k>=310. && k<=342.) {
          float bank=.36+.21*sin(3.8*t+seed*3.);
          float ink=stroke(s-bank+.16,.016,aa+.035);
          float lacquer=1.-smoothstep(.035,.24,abs(s-bank));
          float gleam=smoothstep(.13,.40,t)*(1.-smoothstep(.54,.91,t));
          col*=1.-ink*gleam*.32*detail;
          col=mix(col,silk,lacquer*gleam*(.10+.16*facing)*(.79+.21*seed));
          float fibre=stroke(s-.68+.085*sin(5.*t+k),.009,aa+.022);
          float slant=arc-height-bend+.035*comb;
          float flash=1.-smoothstep(.012,.038+width,abs(slant));
          // Short cross-grain strokes describe the turn of the crown. Each
          // cluster tapers at both ends, with a thin incisive shadow at its lip.
          float fibres=6.*s+.57*sin(t*5.7+k)+.23*sin(t*11.+k*.7);
          float pen=abs(fract(fibres)-.5);
          float etched=1.-smoothstep(.024,.066+aa*3.,pen);
          float layer=gate*detail;
          col*=1.-.22*etched*layer;
          float crossBand=1.-smoothstep(.015,.075+width,abs(slant+.018));
          float brushLight=.5+.5*cos(4.2*s+.9*sin(t*4.+k));
          col=mix(col,silk,layer*crossBand*brushLight*(.14+.16*facing));
          col=mix(col,silk,etched*layer*flash*.20);
          col=mix(col,silk,fibre*detail*gleam*(.15+.26*flash));
        }
        // A tapered brush mark follows the turning cheek lock and the
        // lower fall. Keep its breakup tied to the sculpt through a turn.
        if(k>=362. && k<387.) {
          float trailing=smoothstep(.16,.49,t)*(1.-smoothstep(.79,.99,t));
          float vein=s-.38-.20*sin(3.7*t+1.4*seed);
          col*=1.-.26*trailing*stroke(vein,.032,aa+.064)*detail;
          col=mix(col,silk,.17*trailing*stroke(vein-.20,.040,aa+.12)*detail);
        }
        // Separate the fall below the crown into a cool underpaint, curved
        // shadow under the neighboring lock, and two short lifted strokes.
        // Finer marks fade before they become unstable at field distance.
        if((k>=400. && k<407.) || (k>=420. && k<435.)) {
          float fade=smoothstep(.04,.22,t);
          float bank=.38+.15*sin(4.8*t+2.1*k)+.10*sin(2.4*t+k);
          float high=1.-smoothstep(.035,.27,abs(s-bank));
          float low=smoothstep(.27,.42,abs(s-bank));
          float lip=1.-smoothstep(.001,.019+.65*aa,min(s,1.-s));
          float glint=smoothstep(.13,.25,t)*(1.-smoothstep(.50,.88,t));
          float beat=1.-smoothstep(.0,.19+width,abs(local.y+.155+.07*sin(local.x*12.+k*.63)+.29*local.x));
          float strokeA=stroke(s-bank-.09,.012,aa+.025);
          float strokeB=stroke(s-bank+.21,.010,aa+.024);
          float blend=fade*(.47+.53*(1.-smoothstep(.10,.27,aa)));
          vec3 shade=col*vec3(.53,.65,.76);
          col=mix(col,shade,blend*(.18+.55*low+.05*seed));
          col*=1.-.42*lip*blend*detail;
          col=mix(col,silk,blend*high*(.032+.08*beat+.067*glint)*(.43+.57*facing));
          col=mix(col,silk,glint*detail*(strokeA+.57*strokeB)*(.10+.27*beat));
          col*=1.-.24*stroke(s-bank-.29,.013,.025+aa)*detail*fade;
        }
        // The loop of the gathered pony folds towards the sky. Paint its
        // raised shoulder separately from the lower, shadowed waterfall.
        float pony=smoothstep(.27,.40,-local.x);
        float crest=local.y-.315+.34*(local.x+.37)+.018*sin(6.*s+k);
        float roll=1.-smoothstep(.014,.098,abs(crest));
        float grain=.5+.5*cos(6.283*(s-.15*sin(3.4*t+k)));
        col=mix(col,silk,pony*roll*(.07+.19*grain)*(.64+.36*facing));
        // Warm light catches the thin edge, especially with the viewer
        // opposite the key. Pigment still determines most of its colour.
        vec3 view=normalize(sight);
        float rim=1.-smoothstep(.04,.48,abs(dot(n,view)));
        float lip=smoothstep(.08,.72,abs(dot(n,keyWorld)));
        if(k>=460. && k<474.) {
          float edge=min(s,1.-s);
          float pressure=smoothstep(.02,.32,t)*(1.-smoothstep(.85,1.,t));
          float cut=1.-smoothstep(.016,.04+aa,edge);
          float bend=s-.36-.16*sin(5.*t+seed*4.);
          float returnLight=stroke(bend,.018,.045+aa);
          float low=1.-smoothstep(.04,.31,edge);
          col*=1.-pressure*(.23*low+.54*cut*detail);
          col*=1.-.34*stroke(bend+.09,.009,.029+aa)*detail*pressure;
          float catchLight=1.-smoothstep(.008,.044+width,abs(arc-height+.038*bend));
          float fine=stroke(bend-.32+.055*sin(t*6.),.008,.024+aa);
          col=mix(col,silk,(.25*returnLight+.21*fine)*pressure*detail);
          col=mix(col,silk,.23*catchLight*pressure*(1.-low));
        }
        // Ink the turning edge of the forelock. A broken highlight
        // follows the tangent, fading before its width falls below a pixel.
        float brow=smoothstep(.096,.175,local.z)*smoothstep(.04,.12,local.y)
                  *(1.-smoothstep(.26,.36,local.y))*detail;
        float taper=smoothstep(.05,.38,t)*(1.-smoothstep(.84,1.,t));
        float seam=s-.23-.085*sin(5.6*t+k);
        float split=stroke(seam,.013,aa+.022);
        float gleam=stroke(seam-.083,.008,aa+.021);
        float turnInk=1.-smoothstep(.0,.14+aa,min(s,1.-s));
        col*=1.-brow*(.21*turnInk+.35*split*taper);
        col=mix(col,silk,brow*taper*gleam*(.086+.30*envelope));
        // Let the blond locks share a broad honey-coloured light plane.
        // Reserve narrow streaks for the crown and the bend below the ear.
        if(gilded){
          float wave=local.y+.23*local.z-.11*local.x;
          float crown=1.-smoothstep(.012,.072,abs(wave-.283));
          float curl=1.-smoothstep(.009,.066,abs(wave+.094));
          float halfTone=smoothstep(-.12,.20,wave);
          vec3 honey=mix(ground*vec3(.64,.55,.81),silk,.033+.185*halfTone);
          honey=mix(honey,silk,.54*crown+.27*curl);
          float temple=smoothstep(.11,.20,abs(local.x));
          col=mix(col,honey,.21+.26*temple-.12*envelope);
          float bevel=stroke(s-.38-.1*sin(5.*t+k),.044,.105+aa);
          col=mix(col,silk,bevel*(.14*crown+.23*curl)*detail);
          col*=1.-.17*gate*detail*stroke(s-.055,.015,aa+.03);
        }
        // Draw the highlight along the convex face of the turned fringe.
        // Narrow each end and keep the broad wash off the part.
        if(k>=464. && k<468.) {
          float axis=s-.49-.20*sin(t*4.6+1.71*(k-464.));
          float span=clamp(1.-abs(t-.44-.12*sin(2.*(k-464.)))/.31,0.,1.);
          float flick=stroke(axis,.051*span,aa+.028);
          float ridge=stroke(axis+.14,.014,aa+.025);
          col*=1.-.39*span*ridge*detail;
          col=mix(col,silk,span*flick*(.38+.36*lightSide));
        }
        vec3 amber=silk*vec3(1.12,.86,.72)+vec3(.15,.049,.021);
        col=mix(col,amber,rim*(.058+.32*lip*(.32+.68*throughLight)));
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
