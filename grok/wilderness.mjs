// Terrain uses world coordinates so the frost, moss and clinker stay fixed as the
// camera moves. Blend away from polished slate outside the courtyard and the keep.
export function weatherFloor(material, atlas, towns) {
  const squares = towns.flatMap(({ x, z }) => [x, z])
  material.onBeforeCompile = (shader) => {
    shader.uniforms.avenues = { value: atlas }
    shader.uniforms.squares = { value: squares }
    shader.vertexShader =
      'varying vec2 terrainXZ; varying float pavingLight; attribute float streetLight;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n terrainXZ=position.xz; pavingLight=streetLight;',
      )
    shader.fragmentShader =
      `
    varying vec2 terrainXZ;
    varying float pavingLight;
    uniform sampler2D avenues;
    uniform vec2 squares[${towns.length}];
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
        // Vertex dye belongs to the original slate. Apply it before mixing in
        // the regional materials, or every layer inherits the biome color.
        .replace('#include <color_fragment>', '')
        .replace(
          '#include <map_fragment>',
          `
      #include <map_fragment>
      #include <color_fragment>
      vec2 q=terrainXZ;
      float patchy=field(.4*q)*.47+field(q*1.91)*.3+field(q*8.4)*.16+field(q*32.)*.07;
      float grit=texture2D(map,vMapUv*3.3).r;
      vec2 local=q-squares[0];
      float district=0.;
      for(int i=1;i<${towns.length};i++) {
        vec2 delta=q-squares[i];
        if(dot(delta,delta)<dot(local,local)) {
          local=delta;
          district=float(i);
        }
      }
      float radius=length(local);
      float yard=1.-smoothstep(7.4,11.7,radius+1.8*(patchy-.5));
      float apron=1.-smoothstep(10.5,16.,radius+2.6*(patchy-.5));
      float keep=clearing(vec2(0.,-45.),22.);
      float soil=(1.-yard)*(1.-keep);
      float frost=clearing(vec2(-68.),42.);
      float ember=clearing(vec2(55.,56.),32.)*(1.-apron);
      float fen=clearing(vec2(-54.,1.),36.);
      float autumn=clearing(vec2(-77.,79.),34.);
      float choir=clearing(vec2(55.,-30.),30.);
      float abbey=clearing(vec2(-35.,54.),26.);
      vec3 earth=mix(vec3(.048,.083,.034),vec3(.192,.246,.081),smoothstep(.35,.72,patchy));
      earth=mix(earth,vec3(.054,.164,.117),fen);
      earth=mix(earth,vec3(.295,.089,.067),choir);
      earth=mix(earth,vec3(.418,.202,.054),autumn);
      earth=mix(earth,vec3(.454,.624,.727),frost);
      earth=mix(earth,vec3(.055,.043,.049),ember);
      earth=mix(earth,vec3(.075,.223,.205),abbey);
      // Broken shelves interrupt the broad silt flats. Lichen follows the
      // upper edges, with fine fragments fading before they become subpixel.
      float shelf=field(vec2(q.x*.77+q.y*.31,q.y*1.88)+patchy*.8);
      float lip=smoothstep(.47,.56,shelf)*(1.-smoothstep(.56,.64,shelf));
      float fragments=smoothstep(.53,.69,patchy+.10*grit);
      float detail=1.-smoothstep(.11,.38,max(fwidth(q.x),fwidth(q.y)));
      vec3 mineral=mix(vec3(.17,.139,.088),vec3(.102,.15,.116),fen);
      mineral=mix(mineral,vec3(.49,.58,.60),frost);
      mineral=mix(mineral,vec3(.31,.15,.11),ember);
      earth=mix(earth,mineral,.31*fragments);
      earth*=.78+smoothstep(.31,.73,shelf)*.39;
      earth+=detail*lip*fragments*vec3(.046,.057,.028);
      float path = min(min(abs(q.x+2.*sin(.13*q.y)),abs(q.y-2.*sin(.124*q.x))),abs(q.x+q.y)*.64);
      float road = 1.-smoothstep(.78,2.5,path+.6*patchy);
      // A worn track crosses both outer towns. Square paving uses the
      // south-east swatch of the house atlas, mirrored at its own seams.
      float caravan=1.-smoothstep(.71,2.95,abs(.8*q.x-q.y)*.781+.77*patchy);
      road=max(road,caravan*(1.-smoothstep(49.,75.,length(q))));
      vec3 soilColor=mix(vec3(.214,.158,.087),vec3(.428,.32,.186),patchy);
      earth=mix(earth,soilColor,road*(1.-ember)*(1.-frost));
      vec2 stoneUV=abs(fract(q/vec2(6.6,8.4)+.5)*2.-1.);
      vec3 cobbles=texture2D(avenues,vec2(.756,.01)+stoneUV*vec2(.238,.48)).rgb;
      vec3 tint = district>1.5?vec3(.615,.482,.422):vec3(.413,.515,.591);
      vec3 slate=diffuseColor.rgb*1.25;
      vec3 plaza=district<.5 ? slate : cobbles*tint;
      // Follow the six-unit service boundary. Feather the narrow outer
      // inlay in screen space so it dissolves cleanly in a long shot.
      float aa=max(.009,fwidth(radius));
      float band=1.-smoothstep(.069,.07+aa,abs(radius-6.));
      float border=1.-smoothstep(.19,.2+aa,abs(radius-6.));
      plaza*=1.-.31*border;
      plaza=mix(plaza,vec3(.505,.303,.119)*(.69+.52*grit),band*.81*detail);
      earth=mix(earth,cobbles*tint,.49*apron);
      // The Keep straddles the boundary between two nearest towns.
      // Its slate must remain continuous as the nearest square changes.
      vec3 wild=mix(earth*(.83+grit*.45)*(.74+patchy*.51),slate,keep);
      diffuseColor.rgb=pavingLight*mix(wild,plaza,yard);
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
      totalEmissiveRadiance+=frost*vec3(.046,.091,.135)*smoothstep(.32,.71,patchy);
    `,
        )
  }
}
