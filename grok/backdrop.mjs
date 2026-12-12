import * as T from 'three'

// A single distant plane behind the modeled scene. Frame one horizontal
// strip of a painting without downloading or copying individual images.
export function backdrop(source, rows = 1) {
  const frame = { value: new T.Vector2(1, 1) },
    focus = { value: 0 },
    center = { value: new T.Vector2(0.5, 0.5) }
  const plate = new T.TextureLoader().load(source)
  plate.colorSpace = T.SRGBColorSpace
  const distance = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { panorama: { value: plate }, frame, focus, center },
      depthWrite: false,
      depthTest: false,
      vertexShader: `
      varying vec2 tex;
      uniform vec2 frame, center;
      void main(){
        tex=(uv-.5)*frame+center;
        gl_Position=vec4(position.xy,1.,1.);
      }`,
      fragmentShader: `
      varying vec2 tex;
      uniform sampler2D panorama;
      uniform float focus;
      void main(){
        // A shallow, constant focus on the panorama for close portraits.
        // Four taps soften the transition between filtered mip levels.
        vec2 offset=exp2(focus-.95)/vec2(textureSize(panorama,0));
        vec2 x=offset*vec2(-.45,.98), y=offset*vec2(.98,.45);
        vec3 c=textureLod(panorama,tex+x,focus).rgb+textureLod(panorama,tex-x,focus).rgb+
               textureLod(panorama,tex+y,focus).rgb+textureLod(panorama,tex-y,focus).rgb;
        gl_FragColor=vec4(.24*c+vec3(.014,.011,.018),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  distance.frustumCulled = false
  distance.renderOrder = -5

  return {
    mesh: distance,
    frame(camera, blur, row = 0, anchor = 0.5, size = 1) {
      const { width, height } = plate.image ?? {}
      distance.visible = !!(width && height)
      if (!distance.visible) return false
      // Leave a gutter for the defocus kernel on multi-scene paintings.
      const inset = rows === 1 ? 1 : 0.94 * size
      const aspect = (camera.aspect * height) / (width * rows)
      const x = Math.min(1, aspect) * inset
      frame.value.set(x, (Math.min(1, 1 / aspect) * inset) / rows)
      center.value.set(0.5 + (anchor - 0.5) * (1 - x), 1 - (row + 0.5) / rows)
      focus.value = blur
      return true
    },
  }
}
