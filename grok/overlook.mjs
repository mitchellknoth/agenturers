import * as T from 'three'
import valley from './art/valley.webp'
import { blossomDrift, meadow } from './meadow.mjs'

// The roster faces one side of the valley. Place the distant matte at
// the far plane and let the physical terrace and people write real depth.
export function overlook(stone, rand) {
  const group = new T.Group()
  const frame = { value: new T.Vector2(1, 1) },
    focus = { value: 0 },
    time = { value: 0 }
  const plate = new T.TextureLoader().load(valley)
  plate.colorSpace = T.SRGBColorSpace
  const distance = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { valley: { value: plate }, frame, focus },
      depthWrite: false,
      depthTest: false,
      vertexShader: `
      varying vec2 tex;
      uniform vec2 frame;
      void main(){
        tex=(uv-.5)*frame+.5;
        gl_Position=vec4(position.xy,1.,1.);
      }`,
      fragmentShader: `
      varying vec2 tex;
      uniform sampler2D valley;
      uniform float focus;
      void main(){
        // A shallow, constant focus on the valley for close portraits.
        // Four taps soften the transition between filtered mip levels.
        vec2 offset=exp2(focus-.95)/vec2(textureSize(valley,0));
        vec2 x=offset*vec2(-.45,.98), y=offset*vec2(.98,.45);
        vec3 c=textureLod(valley,tex+x,focus).rgb+textureLod(valley,tex-x,focus).rgb+
               textureLod(valley,tex+y,focus).rgb+textureLod(valley,tex-y,focus).rgb;
        gl_FragColor=vec4(.24*c+vec3(.014,.011,.018),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  distance.frustumCulled = false
  distance.renderOrder = -5
  group.add(distance)

  const path = new T.Mesh(
    new T.PlaneGeometry(11, 10),
    new T.MeshStandardMaterial({
      color: 0xc9b9a9,
      map: stone,
      bumpMap: stone,
      bumpScale: 0.006,
      roughness: 0.79,
    }),
  )
  const uv = path.geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3.4, uv.getY(i) * 3.1)
  path.rotation.x = -Math.PI / 2
  path.position.set(0, 0.099, 1.98)
  path.receiveShadow = true
  // The back row's feet remain visible beside a solo foreground pilot.
  // Share the paving and the existing contact shadows on the raised tier.
  const step = new T.Mesh(new T.BoxGeometry(3.2, 1, 1.4), path.material)
  step.receiveShadow = true
  group.add(path, step)
  const petals = blossomDrift(rand)
  group.add(meadow(time, rand), petals.root)
  return {
    root: group,
    frame(camera, dt, detail, rise = 0) {
      step.visible = rise > 0
      if (step.visible) {
        step.scale.y = rise
        step.position.set(0, path.position.y + rise / 2, -1.22)
      }
      time.value = dt ? time.value + dt : 0
      petals.root.visible = detail !== 'face'
      if (petals.root.visible) petals.animate(time.value)
      const { width, height } = plate.image ?? {}
      distance.visible = !!(width && height)
      if (!distance.visible) return false
      const aspect = (camera.aspect * height) / width
      frame.value.set(Math.min(1, aspect), Math.min(1, 1 / aspect))
      focus.value =
        detail === 'face' ? 3.35 : detail === 'outfit' ? 2.6 : detail === 'full' ? 1.92 : 1.23
      return true
    },
  }
}
