import { Vector3, Vector4 } from 'three'

// Each ellipse is in camera-space slopes (xy / depth). This keeps one uniform
// set for all instanced scenery and needs no additional render passes.
export function visibility() {
  const actors = { value: Array.from({ length: 14 }, () => new Vector4()) }
  const count = { value: 0 }
  const far = { value: 0 }
  const center = new Vector3()
  function beginView() {
    count.value = far.value = 0
  }
  function reveal(camera, feet, height) {
    if (count.value === actors.value.length) return
    center.copy(feet)
    center.y += height * 0.47
    center.applyMatrix4(camera.matrixWorldInverse)
    const depth = -center.z
    if (depth < 0.1) return
    const radius = height * 0.66
    const scale = camera.projectionMatrix.elements
    if (
      Math.abs(center.x) > depth / scale[0] + radius ||
      Math.abs(center.y) > depth / scale[5] + radius
    )
      return
    const mask = actors.value[count.value++]
    mask.set(center.x / depth, center.y / depth, depth + 0.35, radius / depth)
    far.value = Math.max(far.value, mask.z)
  }
  function compile(shader) {
    shader.uniforms.revealActors = actors
    shader.uniforms.revealCount = count
    shader.uniforms.revealFar = far
    shader.vertexShader =
      'varying vec3 sight;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nsight = mvPosition.xyz;',
      )
    shader.fragmentShader =
      `
      varying vec3 sight;
      uniform vec4 revealActors[14];
      uniform int revealCount;
      uniform float revealFar;
    ` +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `
      #include <clipping_planes_fragment>
      if (-sight.z < revealFar) {
        vec2 p = sight.xy / -sight.z;
        for (int i = 0; i < revealCount; i++) {
          vec4 actor = revealActors[i];
          if (-sight.z >= actor.z) continue;
          vec2 delta = (p - actor.xy) * vec2(1.36, 1.);
          float r2 = dot(delta, delta) / (actor.w * actor.w);
          if (r2 < 1.) {
            float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
            if (noise >= smoothstep(.52, 1., r2)) discard;
          }
        }
      }
    `,
      )
  }
  return { beginView, reveal, compile }
}
