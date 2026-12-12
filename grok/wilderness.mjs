import { skyShader } from './dawn.mjs'

// Terrain uses world coordinates so the frost, moss and clinker stay fixed as the
// camera moves. Blend away from polished slate outside the courtyard and the keep.
export function weatherFloor(material, arena, seal, sky) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.sky = { value: sky }
    shader.uniforms.arena = arena
    shader.uniforms.seal = { value: seal }
    shader.vertexShader =
      'varying vec2 terrainXZ;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n terrainXZ=position.xz;',
      )
    shader.fragmentShader =
      `
    varying vec2 terrainXZ;
    uniform vec3 arena;
    uniform sampler2D seal;
    ${skyShader}
    float grain(vec2 p){
      vec3 a=fract(vec3(p.x,p.y,p.x)*vec3(.1031,.11369,.13787));
      a+=dot(a,a.yzx+19.19);
      return fract((a.x+a.y)*a.z);
    }
    float field(vec2 p){
      vec2 i=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),
                 mix(grain(i+vec2(0.,1.)),grain(i+1.),f.x),f.y);
    }
    float clearing(vec2 c, float r) {
      return 1.-smoothstep(r*.54,r,length(terrainXZ-c));
    }
    ` +
      shader.fragmentShader
        // Continue the same distant painting down behind the arena. The
        // terrain still supplies depth, normals and contact shadows at the feet.
        .replace(
          '#include <opaque_fragment>',
          `
          if(arena.z>.5){
            vec3 ray=inverseTransformDirection(-vViewPosition,viewMatrix);
            float horizon=smoothstep(8.,24.,length(q-arena.xy));
            outgoingLight=mix(outgoingLight,vista(ray,1.)*.87,horizon);
          }
          #include <opaque_fragment>
        `,
        )
        .replace(
          '#include <fog_fragment>',
          `
          if(arena.z<.5){
            #include <fog_fragment>
          }
        `,
        )
        .replace(
          '#include <map_fragment>',
          `
      #include <map_fragment>
      vec2 q=terrainXZ;
      float patchy=field(.4*q)*.47+field(q*1.91)*.3+field(q*8.4)*.16+field(q*32.)*.07;
      float grit=texture2D(map,vMapUv*3.3).r;
      float soil=smoothstep(7.,16.,length(q)+patchy*5.)*(1.-clearing(vec2(0.,-45.),22.));
      float frost=clearing(vec2(-68.),42.);
      float ember=clearing(vec2(55.,56.),32.);
      float fen=clearing(vec2(-54.,1.),36.);
      float autumn=clearing(vec2(-77.,79.),34.);
      float choir=clearing(vec2(55.,-30.),30.);
      float abbey=clearing(vec2(-35.,54.),26.);
      vec3 earth=mix(vec3(.082,.34,.16),vec3(.49,.72,.18),smoothstep(.35,.72,patchy));
      earth=mix(earth,vec3(.11,.56,.32),fen);
      earth=mix(earth,vec3(.58,.14,.12),choir);
      earth=mix(earth,vec3(.66,.31,.06),autumn);
      earth=mix(earth,vec3(.68,.92,1.),frost);
      earth=mix(earth,vec3(.055,.043,.049),ember);
      earth=mix(earth,vec3(.11,.44,.41),abbey);
      // Broken shelves interrupt the broad silt flats. Lichen follows the
      // upper edges, with fine fragments fading before they become subpixel.
      float shelf=field(vec2(q.x*.77+q.y*.31,q.y*1.88)+patchy*.8);
      float lip=smoothstep(.47,.56,shelf)*(1.-smoothstep(.56,.64,shelf));
      float fragments=smoothstep(.53,.69,patchy+.10*grit);
      float detail=1.-smoothstep(.11,.38,max(fwidth(q.x),fwidth(q.y)));
      vec3 mineral=mix(vec3(.28,.23,.19),vec3(.23,.35,.29),fen);
      mineral=mix(mineral,vec3(.49,.58,.60),frost);
      mineral=mix(mineral,vec3(.31,.15,.11),ember);
      earth=mix(earth,mineral,.55*fragments);
      earth*=.68+smoothstep(.31,.73,shelf)*.65;
      earth+=detail*lip*fragments*vec3(.13,.14,.10);
      float path = min(min(abs(q.x+2.*sin(.13*q.y)),abs(q.y-2.*sin(.124*q.x))),abs(q.x+q.y)*.64);
      float road = 1.-smoothstep(.78,2.5,path+.6*patchy);
      earth=mix(earth,vec3(.76,.56,.30),road*(1.-ember)*(1.-frost));
      diffuseColor.rgb=mix(diffuseColor.rgb*1.58,earth*(.84+grit*.59)*(.64+patchy*.84),soil);
      if(arena.z>.5){
        float edge=smoothstep(6.,16.,length(q-arena.xy));
        diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.25,.44,.61),vec3(.026,.083,.17),edge);
      }
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(max(.38,roughnessFactor), .74-.22*fen-.26*abbey+.09*patchy,soil);
    `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
      #include <emissivemap_fragment>
      float seam=abs(field(q*.73+patchy*.48)-.48);
      totalEmissiveRadiance+=ember*vec3(1.25,.124,.009)*(1.-smoothstep(.004,.027,seam))*smoothstep(.32,.57,patchy);
      if(arena.z>.5){
        vec2 uv=(q-arena.xy)/17.+.5;
        float glyph=texture2D(seal,uv).a;
        totalEmissiveRadiance+=glyph*vec3(.27,.86,1.0)+.16*vec3(.1,.64,1.)*smoothstep(3.,8.,length(q-arena.xy));
      }
      totalEmissiveRadiance+=frost*vec3(.046,.091,.135)*smoothstep(.32,.71,patchy);
    `,
        )
  }
}
