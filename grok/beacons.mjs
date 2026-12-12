import * as T from 'three'

// The lantern is drawn in one transparent pass. Each ribbon follows a world-space
// curve, but its narrow luminous edge faces the observer at every orbit angle.
function lantern() {
  const positions = [],
    tangents = [],
    strokes = [],
    indices = []
  function ribbon(points, width, light, drift = 0) {
    const first = positions.length / 3
    points.forEach((p, i) => {
      const tangent = new T.Vector3()
        .subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)])
        .normalize()
      for (const side of [-1, 1]) {
        positions.push(p.x, p.y, p.z)
        tangents.push(tangent.x, tangent.y, tangent.z)
        strokes.push(side, width, light, drift)
      }
      if (i) {
        const n = first + i * 2
        indices.push(n - 2, n - 1, n, n, n - 1, n + 1)
      }
    })
  }
  const polar = (a, y, r) => new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
  const curve = (n, point) => Array.from({ length: n + 1 }, (_, i) => point(i / n))
  const tau = Math.PI * 2
  // Twisted streamers gather into the pointed cage below its suspended star.
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3
    ribbon(
      curve(40, (t) => polar(a + 3.8 * t, 2 + 13 * t, 0.12 + 0.68 * Math.sin(t * Math.PI))),
      0.14,
      0.66,
    )
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6
    ribbon(
      curve(30, (t) =>
        polar(a + 0.28 * Math.sin(t * Math.PI), 14 + 6 * t, 1.68 * Math.sin(t * Math.PI) ** 1.35),
      ),
      0.13,
      0.97,
    )
  }
  for (const [y, r, tilt] of [
    [16.7, 2.15, 0.22],
    [17.1, 1.86, -0.31],
  ]) {
    ribbon(
      curve(64, (t) => polar(t * tau, y + tilt * r * Math.sin(t * tau), r)),
      0.105,
      0.78,
    )
  }
  ribbon([polar(0, 15.9, 0), polar(0, 18.4, 0)], 0.29, 1)
  ribbon([polar(0, 18.7, 0), polar(0, 21.1, 0)], 0.085, 0.73)
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4,
      y = 3 + ((i * 1.73) % 13),
      r = 0.6 + (i % 5) * 0.26
    ribbon([polar(a, y, r), polar(a, y + 0.24 + (i % 3) * 0.07, r)], 0.1, 0.9, i + 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('tangentDir', new T.Float32BufferAttribute(tangents, 3))
  geo.setAttribute('stroke', new T.Float32BufferAttribute(strokes, 4))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  geo.boundingSphere.radius += 1.5
  return geo
}

export function beaconScale(range) {
  return 0.56 + 0.44 * T.MathUtils.smoothstep(range, 30, 78)
}

export function beacons(scene, ground) {
  const slots = []
  const clock = { value: 0 }
  let geometry,
    count = 0
  function slot(i) {
    if (slots[i]) return slots[i]
    geometry ??= lantern()
    const material = new T.ShaderMaterial({
      uniforms: { clock, strength: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      vertexShader: `
        attribute vec3 tangentDir;
        attribute vec4 stroke;
        uniform float clock;
        varying float edge, light;
        void main() {
          vec3 p = position;
          if (stroke.w > 0.) {
            float phase = clock * .55 + stroke.w * 2.4;
            p += vec3(.2*cos(phase), .65*sin(phase), .2*sin(phase));
          }
          vec4 eye = modelViewMatrix * vec4(p,1.);
          vec3 line = mat3(modelViewMatrix) * tangentDir;
          vec3 side = cross(line, normalize(-eye.xyz));
          eye.xyz += side / max(length(side),.01) * stroke.x * stroke.y;
          edge = stroke.x;
          light = stroke.z;
          gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader: `
        uniform float strength;
        varying float edge, light;
        void main() {
          float d = abs(edge);
          float core = exp(-7.*d*d);
          vec3 color = mix(vec3(.003,.34,.72),vec3(.10,1.,.90),core*light);
          gl_FragColor = vec4(color, strength*light*(.28+core*.72)*(1.-smoothstep(.68,1.,d)));
          #include <colorspace_fragment>
        }`,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.visible = false
    scene.add(mesh)
    slots.push(mesh)
    return mesh
  }
  function setHunts(hunts) {
    count = 0
    if (Array.isArray(hunts))
      for (const h of hunts) {
        if (!(h?.hp > 0 && h.contributors > 0 && Number.isFinite(h.x) && Number.isFinite(h.z)))
          continue
        slot(count++).position.set(h.x, ground(h.x, h.z), h.z)
      }
    for (let i = count; i < slots.length; i++) slots[i].visible = false
  }
  function update(dt, traveler) {
    clock.value += dt
    for (let i = 0; i < count; i++) {
      const mesh = slots[i]
      const range = Math.hypot(mesh.position.x - traveler.x, mesh.position.z - traveler.z)
      const strength = T.MathUtils.smoothstep(range, 16, 46)
      // Lower the crown on approach so the fading glyph stays inside a travel camera’s skyline.
      mesh.scale.y = beaconScale(range)
      mesh.visible = strength > 0
      mesh.material.uniforms.strength.value = strength
      mesh.rotation.y = clock.value * 0.11
    }
  }
  return { setHunts, update }
}
