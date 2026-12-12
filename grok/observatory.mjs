import * as T from 'three'
import { perimeter, radius } from './observatory-garden.mjs'
import { blossomDrift } from './meadow.mjs'
import { vistaProjection } from './sky-projection.mjs'
import artwork from './art/observatory.webp'

// Reuse the road's stone and the game's dial. The terrace stays level at
// the encounter's elevation, independent of the hills beneath the road.
function terrace(stone, rough, env, dial) {
  const disk = new T.CircleGeometry(radius, 144).rotateX(-Math.PI / 2)
  const { uv, position } = disk.attributes
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(
      i,
      position.getX(i) / (stone.repeat.x * 5.7),
      -position.getZ(i) / (stone.repeat.y * 5.7),
    )
  }
  const surface = new T.MeshStandardMaterial({
    map: stone,
    bumpMap: stone,
    bumpScale: 0.012,
    roughnessMap: rough,
    roughness: 0.72,
    metalness: 0.18,
    envMap: env,
    envMapIntensity: 0.66,
  })
  surface.onBeforeCompile = (shader) => {
    shader.uniforms.dial = { value: dial }
    shader.vertexShader =
      'varying vec2 paving;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n paving=position.xz;',
      )
    shader.fragmentShader =
      `
      varying vec2 paving;
      uniform sampler2D dial;
      float inlay(float d,float r,float width){
        float pixel=max(fwidth(d),.0001);
        return 1.-smoothstep(max(0.,width-pixel*.45),width+pixel*.62,abs(d-r));
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      #include <map_fragment>
      float r=length(paving);
      float a=atan(paving.y,paving.x);
      float markings=texture2D(dial,paving/21.8+.5).a;
      float ring=inlay(r,10.74,.071)+inlay(r,9.97,.025)+inlay(r,6.85,.023)+inlay(r,6.75,.008)+inlay(r,3.34,.017);
      float spokes=abs(sin(12.*a))*r/12.;
      float joint=inlay(spokes,0.,.015)*smoothstep(3.32,3.45,r);
      float gold=clamp(ring+markings*.28,0.,1.);
      float veil=smoothstep(5.,11.6,r);
      float grit=texture2D(map,1.81*vMapUv).g;
      vec3 stone=mix(vec3(.74,1.08,1.23),vec3(.35,.52,.76),veil);
      diffuseColor.rgb*=stone*(.88+.34*grit)*(1.-joint*.48);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.71,.49,.22)*(.56+grit),gold*.76);
    `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=markings*vec3(.09,.35,.49)+gold*vec3(.18,.08,.022);
      totalEmissiveRadiance+=inlay(r,10.53,.016)*vec3(.34,1.23,1.52);
    `,
        )
  }
  const base = new T.Mesh(disk, surface)
  base.receiveShadow = true
  return base
}

export function observatory(stone, rough, env, sky, scene, dial, rand) {
  const plate = new T.TextureLoader().load(artwork)
  plate.colorSpace = T.SRGBColorSpace
  plate.wrapS = plate.wrapT = T.MirroredRepeatWrapping
  const projection = new T.Matrix3()
  const daylight = new T.Vector4(1, 1, 1, 0)
  const root = new T.Group()
  root.visible = false
  const time = { value: 0 }
  const garden = perimeter(time, rand)
  const petals = blossomDrift(rand)
  petals.root.scale.setScalar(2.55)
  petals.root.position.z = -1.85
  petals.animate(0)
  root.add(terrace(stone, rough, env, dial), petals.root, garden)
  scene.add(root)
  return {
    vista: {
      sky: { value: sky },
      observatory: { value: plate },
      skyProjection: { value: projection },
      daylight: { value: daylight },
    },
    aim(camera, axis, pitch, lead, foe) {
      const image = plate.image
      if (image?.width)
        vistaProjection(
          projection,
          axis,
          pitch,
          camera.fov,
          camera.aspect,
          image.width / image.height,
        )
      root.position.copy(lead).lerp(foe, 0.5)
      root.rotation.y = axis
    },
    // Keep the shadow caster under the break in the clouds. The game can
    // approach a monster from any heading, so these lights turn with the set.
    light(sun, fill, rim) {
      sun.target.position.copy(root.position)
      fill.target.position.copy(root.position)
      sun.position.set(-10, 21, -16).applyQuaternion(root.quaternion).add(root.position)
      fill.position.set(4, 7, 13).applyQuaternion(root.quaternion).add(root.position)
      rim.position.set(-1.8, 3.8, -1).applyQuaternion(root.quaternion).add(root.position)
    },
    set(active, red, frost, dt) {
      if (active && dt) petals.animate((time.value += dt))
      root.visible = !!active
      daylight.set(
        1 + 0.23 * red - 0.14 * frost,
        1 - 0.13 * red + 0.06 * frost,
        1 - 0.22 * red + 0.16 * frost,
        active && plate.image?.width ? 1 : 0,
      )
    },
  }
}
