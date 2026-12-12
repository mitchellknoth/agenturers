import { shadeShell, lightResponse, studioKey } from './surface-light.mjs'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { layThread, trimPanels } from './brocade.mjs'
import { bakeDrape } from './drape.mjs'

const panel = () => ({ map: { value: null }, painted: { value: false } })
const prints = { front: panel(), back: panel(), arms: panel(), belts: panel() }
export function loadVestments([coats, mantles, sleeves, hems], ready) {
  layThread()
  const loader = new T.TextureLoader()
  const sheets = [
    [coats, prints.front],
    [mantles, prints.back],
    [sleeves, prints.arms],
    [hems, prints.belts],
  ]
  let remaining = sheets.length
  const loaded = () => {
    if (!--remaining) ready()
  }
  for (const [src, panel] of sheets) {
    const texture = loader.load(
      src,
      () => {
        panel.painted.value = true
        loaded()
      },
      undefined,
      () => {
        panel.painted.value = false
        loaded()
      },
    )
    texture.colorSpace = T.SRGBColorSpace
    texture.flipY = false
    texture.anisotropy = 4
    panel.map.value = texture
  }
}

export function weave(print, tile, dye, skin = dye) {
  return new T.ShaderMaterial({
    fog: true,
    defines: print === 'front' ? { JACKET: 1 } : {},
    lights: true,
    side: T.DoubleSide,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      ...T.UniformsUtils.clone(T.UniformsLib.lights),
      ...prints[print],
      cell: { value: new T.Vector2(tile % 4, Math.floor(tile / 4)) },
      ...(print === 'front' && { relief: { value: null } }),
      silk: { value: new T.Color(dye) },
      skin: { value: new T.Color(skin) },
    },
    vertexShader: /* glsl */ `
      attribute float inset;
      attribute float opening;
      #ifdef BROCADE
        attribute vec2 stitch;
        varying vec2 patternUV;
      #endif
      varying float fill;
      varying float bare;
      varying vec3 local;
      varying vec2 cloth;
      varying vec3 wn;
      varying vec3 ray;
      #include <common>
      ${studioKey}
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      #include <fog_pars_vertex>
      void main(){
        portraitLight(actorKey,actorTint);
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
        gl_Position=projectionMatrix*mvPosition;
        wn=inverseTransformDirection(normalMatrix*objectNormal,viewMatrix);
        ray=inverseTransformDirection(-mvPosition.xyz,viewMatrix);
        local=position;
        cloth=uv;
        #ifdef BROCADE
          patternUV=stitch;
        #endif
        fill=inset;
        bare=opening;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      #ifdef BROCADE
        uniform sampler2D thread;
        uniform bool threaded;
        varying vec2 patternUV;
      #endif
      uniform bool painted;
      uniform vec3 silk;
      uniform vec3 skin;
      #ifdef JACKET
        uniform sampler2D relief;
      #endif
      uniform vec2 cell;
      varying float fill;
      varying float bare;
      varying vec3 local;
      varying vec2 cloth;
      varying vec3 wn;
      varying vec3 ray;
      ${lightResponse}
      #include <fog_pars_fragment>
      void main(){
        vec3 color=texture2D(map,(cell + .025 + .95*cloth)*.25).rgb;
        vec3 base=mix(silk,color,painted ? fill : 0.);
        #ifdef BROCADE
          vec4 facingThread=texture2D(thread,patternUV);
          base=mix(base,facingThread.rgb,threaded ? facingThread.a : 0.);
        #endif
        vec3 n=normalize(wn)*(gl_FrontFacing?1.:-1.);
        vec3 v=normalize(ray);
        float direct=dot(n,actorKey);
        float facing=clamp(dot(n,v),0.,1.);
        float metal=smoothstep(.08,.21,base.r-base.b)*smoothstep(.16,.48,base.g);
        vec3 coat=textileResponse(base,n,v,direct,facing,metal*.25)*(1.02-.16*cloth.y);
        vec3 warmth=skinResponse(skin,direct,facing);
        #ifdef JACKET
          // A soft clavicle highlight and a narrow shadow under the
          // neckline. Work in torso space so the accents turn with it.
          float x=abs(local.x);
          float ridge=local.y-(.495+.17*x);
          float hollow=exp(-10000.*(ridge-.003)*(ridge-.003));
          float edgeLight=exp(-21904.*(ridge+.006)*(ridge+.006));
          float influence=smoothstep(.01,.05,local.z)*smoothstep(.0,.035,x)*(1.-smoothstep(.08,.117,x));
          warmth*=1.+influence*(.12*edgeLight-.16*hollow);
          float shade=smoothstep(.49,.634,local.y)*(1.-smoothstep(.036,.11,x));
          warmth*=mix(vec3(1.),vec3(.74,.552,.546),shade);
          // Fixed clasps sit on this joint. Offset their projected shade
          // slightly to the right and down across the fitted cloth.
          vec2 printUV=(local.xy+vec2(.198,-.221))/.4;
          float occlusion=texture2D(relief,printUV).r*smoothstep(.025,.067,local.z)
            *smoothstep(.228,.28,local.y)*(1.-smoothstep(.56,.606,local.y));
          coat*=mix(vec3(1.),vec3(.57,.55,.66),occlusion);
          warmth*=mix(vec3(1.),vec3(.78,.56,.55),occlusion);
        #endif
        coat=mix(coat,warmth,smoothstep(.27,.69,bare));
        gl_FragColor=vec4(coat*actorTint,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}

const { clamp, smoothstep } = T.MathUtils

// Optional shoulder and glove masks use one normalized byte per vertex.
export function patch(columns, rows, point) {
  const p = [],
    uv = [],
    triangles = [],
    fill = [],
    openings = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const [x, y, z, u, v, paint, bare = 0] = point(i / columns, j / rows)
      p.push(x, y, z)
      uv.push(clamp(u, 0, 1), clamp(v, 0, 1))
      fill.push(paint)
      openings.push(Math.round(bare * 255))
      if (i === columns || j === rows) continue
      const a = j * (columns + 1) + i,
        b = a + columns + 1
      triangles.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('inset', new T.Float32BufferAttribute(fill, 1))
  geo.setAttribute('opening', new T.Uint8BufferAttribute(openings, 1, true))
  geo.setIndex(triangles)
  shadeShell(geo, columns, rows)
  return geo
}

// Merge an outfit’s additional cloth before computing the relative bends.
export function surface(parent, name, material, columns, rows, point, layers = [], trim) {
  const main = patch(columns, rows, point)
  if (trim != null) trimPanels(material, main, layers, columns, trim)
  const geo = layers.length ? mergeGeometries([main, ...layers]) : main
  if (name === 'train') {
    geo.userData.flexible = true
    bakeDrape('mantle', geo, [geo])
  }
  if (name === 'panels') fitPleats(geo)
  const mesh = new T.Mesh(geo, material)
  mesh.name = name
  mesh.castShadow = true
  parent.add(mesh)
  return main
}

// Two relative shape keys lift the front pleats independently. Keeping the
// offsets in geometry makes depth, cast shadow and colour follow one seam.
function fitPleats(geo) {
  geo.userData.flexible = true
  bakeDrape('chest', geo, [geo])
  const p = geo.attributes.position
  for (const side of [-1, 1]) {
    const offsets = new Int16Array(3 * p.count)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const weight =
        smoothstep(-y, -0.036, 0.314) *
        smoothstep(z, -0.08, 0.11) *
        smoothstep(x * side, -0.084, 0.077)
      const k = weight * 32767
      offsets[i * 3] = side * k * 0.022
      offsets[i * 3 + 1] = k * 0.021
      offsets[i * 3 + 2] = k * 0.03
    }
    geo.morphAttributes.position.push(new T.BufferAttribute(offsets, 3, true))
  }
}
