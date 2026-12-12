import { Frustum, Matrix4, Vector3, Vector4 } from 'three'

// Each ellipse is in camera-space slopes (xy / depth). This keeps one uniform
// set for all instanced scenery and needs no additional render passes.
export function visibility() {
  const actors = { value: Array.from({ length: 14 }, () => new Vector4()) }
  const volumes = actors.value.map(() => new Frustum())
  const projection = new Matrix4()
  const count = { value: 0 }
  const far = { value: 0 }
  const center = new Vector3()
  const hero = { value: new Vector3() }
  const target = { value: new Vector3() }
  function beginView(player, foe) {
    hero.value.copy(player)
    target.value.copy(foe ?? player)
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
    // A complete fixture clears as one piece inside the actor's depth-limited screen rectangle.
    const near = camera.near
    const halfWidth = mask.w / 1.36
    projection
      .makePerspective(
        near * (mask.x - halfWidth),
        near * (mask.x + halfWidth),
        near * (mask.y + mask.w),
        near * (mask.y - mask.w),
        near,
        mask.z,
      )
      .multiply(camera.matrixWorldInverse)
    volumes[count.value - 1].setFromProjectionMatrix(projection)
    far.value = Math.max(far.value, mask.z)
  }
  function obstructs(bounds) {
    for (let i = 0; i < count.value; i++) if (volumes[i].intersectsBox(bounds)) return true
    return false
  }
  function compile(shader) {
    shader.uniforms.heroPoint = hero
    shader.uniforms.targetPoint = target
    shader.uniforms.revealActors = actors
    shader.uniforms.revealCount = count
    shader.uniforms.revealFar = far
    // Cull whole instances in the main sightline. A nearby roof can fill the
    // viewport, leaving disconnected islands if only the ellipses are clear.
    shader.vertexShader =
      `
      varying vec3 sight;
      uniform vec3 heroPoint, targetPoint;
      uniform int revealCount;
      float pathDistance(vec2 offset, vec2 path) {
        float t = clamp(dot(offset, path) / max(.01, dot(path, path)), 0., 1.);
        return length(offset - t * path);
      }
    ` +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      sight = mvPosition.xyz;
      if (revealCount > 0) {
        vec2 offset = instanceMatrix[3].xz - cameraPosition.xz;
        float width = max(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
        float radius = min(3., max(width, length(instanceMatrix[1].xz)) * .55);
        float heroGap = pathDistance(offset, heroPoint.xz - cameraPosition.xz);
        float targetGap = pathDistance(offset, targetPoint.xz - cameraPosition.xz);
        if (min(heroGap, targetGap) < radius + .84) gl_Position = vec4(2., 2., 2., 1.);
      }`,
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
  return { beginView, reveal, obstructs, compile }
}
