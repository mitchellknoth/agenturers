import * as T from 'three'

const turn = 2 * Math.PI

function valleyBank(i, rand) {
  const edge = i < 130
  const x = edge ? rand() * 8 - 4 : (rand() > 0.5 ? 1 : -1) * (1.31 + rand() * 1.36)
  const z = edge ? -2.36 - rand() * 0.76 : -1.9 + rand() * 1.88
  const scale = (edge ? 0.26 : 0.18) + 0.23 * rand() + 0.082 * Math.sin(x * 7)
  return { x, y: 0.077, z, scale }
}

// A low bank behind the party with taller tufts to either side. Blade tips,
// flower heads and leaves share a continuous wind field, with pinned roots.
export function meadow(time, rand, place = valleyBank) {
  const xyz = [],
    rgb = [],
    indices = []
  const tint = new T.Color()
  const put = (x, y, z, color, light) => {
    const i = xyz.length / 3
    xyz.push(x, y, z)
    tint
      .setHex(color)
      .multiplyScalar(light)
      .toArray(rgb, i * 3)
    return i
  }
  function stem(x, y, z, heading, height, reach, width, shade) {
    const dx = Math.sin(heading),
      dz = Math.cos(heading)
    const g = 0.87 + 0.31 * rand()
    const at = (t, s, k) => {
      const w = s * width * (1 - t * 0.66)
      return put(
        x + dx * reach * t * t + dz * w,
        y + t * height,
        z + dz * reach * t * t - dx * w,
        shade,
        k * g,
      )
    }
    const a = at(0, -1, 0.31),
      b = at(0, 1, 0.41),
      c = at(0.58, -1, 0.82),
      d = at(0.58, 1, 0.99),
      end = at(1, 0, 1.47)
    indices.push(a, b, c, c, b, d, c, d, end)
  }
  function bloom(x, y, z, size, c, n, phase) {
    const core = put(x, y, z, 0xffca53, 1.06)
    const tilt = rand() * 0.65 + 0.18
    for (let i = 0; i < n; i++) {
      const a = (i * turn) / n + phase,
        dx = Math.sin(a) * size,
        dz = Math.cos(a) * size
      const vertex = (t, s, v, k) => {
        const h = t * dz - dx * s
        return put(x + t * dx + dz * s, y + size * v - tilt * h, z + 0.72 * h, c, k)
      }
      const a1 = vertex(0.6, 0.385, 0.23, 0.77),
        a2 = vertex(0.65, -0.355, 0.3, 1.11),
        tip = vertex(1, 0.07, 0.47, 1.41)
      indices.push(core, a1, a2, a1, a2, tip)
    }
  }
  const grass = [0x8fa548, 0x7f9c45, 0xbcba65, 0x95a650, 0xb5c95e, 0x6d934e]
  for (let i = 0; i < 218; i++) {
    const { x, y, z, scale } = place(i, rand)
    for (let j = 0; j < 13; j++) {
      const a = turn * rand(),
        d = 0.096 * rand()
      stem(
        x + Math.sin(a) * d,
        y,
        z + Math.cos(a) * d,
        a,
        scale * (0.29 + 0.65 * rand()),
        0.025 + rand() * 0.14,
        0.004 + rand() * 0.009,
        grass[Math.floor(rand() * grass.length)],
      )
    }
    if (rand() < 0.53) continue
    const high = scale * (0.95 + 0.41 * rand()),
      angle = turn * rand()
    const dx = Math.sin(angle) * 0.046,
      dz = Math.cos(angle) * 0.046
    stem(x, y, z, angle, high, 0.046, 0.005, 0x7a9947)
    if (i % 3 === 0) {
      bloom(x + dx, y + high, z + dz, 0.031 + rand() * 0.021, 0xfff6d7, 7, angle)
    } else {
      const c = i % 2 ? 0xb2a5f2 : 0xef9d92
      for (let j = 0; j < 5; j++) {
        const t = 1 - j * 0.069,
          a = angle + j * 2.25
        bloom(
          x + dx * t * t + 0.012 * Math.sin(a),
          y + high * t,
          z + dz * t * t + 0.013 * Math.cos(a),
          0.018 + 0.002 * j,
          c,
          5,
          a,
        )
      }
    }
  }
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  mesh.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  mesh.setIndex(indices)
  const paint = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.dayTime = time
    shader.vertexShader =
      'uniform float dayTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      vec3 transformed=position;
      float height=max(position.y-.087,0.);
      float wave=dayTime*1.62+position.x*3.12+position.z*1.02;
      transformed.x+=height*height*(.18*sin(wave)+.095*sin(wave*1.87));
      transformed.z+=height*height*.063*cos(wave);
    `,
      )
  }
  return new T.Mesh(mesh, paint)
}

// A shallow fold catches light as a petal rolls. The bank is between the
// back row and the valley, so faces always win the depth test.
export function blossomDrift(rand) {
  const petal = new T.BufferGeometry()
  const p = [
    [-0.96, -0.19, 0],
    [-0.39, 0.37, 0.23],
    [0.44, 0.61, 0.03],
    [1, 0.23, -0.32],
    [0.85, 0.04, -0.26],
    [0.9, -0.26, -0.31],
    [0.19, -0.53, 0.08],
    [-0.63, -0.43, 0.15],
  ]
  petal.setAttribute('position', new T.Float32BufferAttribute(p.flat(), 3))
  petal.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      [0xec879b, 0xf8a6b6, 0xffd4da, 0xffe9ed, 0xffd3d4, 0xfbbcc7, 0xe68ca6, 0xf9b9c3].flatMap(
        (c) => new T.Color(c).toArray(),
      ),
      3,
    ),
  )
  petal.setIndex([0, 1, 7, 1, 6, 7, 1, 2, 6, 2, 4, 6, 2, 3, 4, 4, 5, 6])
  const material = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  const flight = Array.from({ length: 32 }, () => ({
    x: rand() * 6.4 - 3.2,
    z: -1.5 - 1.5 * rand(),
    phase: rand(),
    duration: 11 + 5 * rand(),
    size: 0.007 + 0.014 * rand(),
  }))
  const root = new T.InstancedMesh(petal, material, flight.length)
  root.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.boundingSphere = new T.Sphere(new T.Vector3(0, 1.6, -2.25), 5)
  const pose = new T.Object3D()
  function animate(time) {
    flight.forEach(({ x, z, phase, duration, size }, i) => {
      const t = (phase + time / duration) % 1,
        spin = phase * turn + 5 * t * turn
      pose.position.set(
        x + 1.8 * (0.5 - t) + 0.18 * Math.sin(spin * 0.47),
        3.38 - 3.3 * t + 0.055 * Math.sin(spin),
        z + 0.12 * Math.cos(spin * 0.68),
      )
      pose.rotation.set(spin * 0.65 + 0.6, spin, Math.sin(spin * 0.46) * 0.88)
      // Taper the ends of each fall instead of popping back above the tree.
      pose.scale.setScalar(size * Math.min(t * 12, (1 - t) * 11, 1))
      pose.updateMatrix()
      root.setMatrixAt(i, pose.matrix)
    })
    root.instanceMatrix.needsUpdate = true
  }
  return { root, animate }
}
