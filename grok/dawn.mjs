import * as T from 'three'

// The camera can orbit through 360 degrees. Mirror two wide painted vistas,
// then ease into the zenith above the painting and haze below the valley.
export const skyShader = `
      uniform sampler2D sky;
      vec3 vista(vec3 p,float mode) {
        float u=0.47+atan(p.x,-p.z)/3.14159265;
        float v=mix(.41,.47,mode)+asin(p.y)*.94;
        vec3 c=texture2D(sky,vec2(u,v)).rgb;
        c=mix(c,vec3(.015,.26,.68),smoothstep(.92,1.2,v));
        c=mix(vec3(.50,.78,.98),c,smoothstep(.0,.29,v));
        return c;
      }
`
export function paintedSky(sky) {
  return new T.Mesh(
    new T.SphereGeometry(200, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sky: { value: sky }, opening: { value: 1 } },
      vertexShader: `varying vec3 ray;
      void main(){ ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 ray;
      ${skyShader}
      uniform float opening;
      void main() {
        vec3 p=normalize(ray);
        vec3 c=vista(p,opening);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
}

// Relief, railings and the armillary on the far side of the terrace. Each
// geometry shares a single draw call across the entire preview.
export function terrace(parent) {
  const forms = {
    band: new T.CylinderGeometry(0.5, 0.5, 1, 12),
    block: new T.BoxGeometry(),
    prism: new T.OctahedronGeometry(0.5),
    hoop: new T.TorusGeometry(1, 0.009, 6, 96),
  }
  const ivory = 0xf7ead2,
    gold = 0xe4a252,
    jade = 0x167a95,
    lapis = 0x294e79
  const groups = new Map()
  const obj = new T.Object3D()
  function piece(type, color, x, y, z, w, h, d, angle = 0, lean = 0) {
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.set(0, angle, lean)
    obj.updateMatrix()
    if (!groups.has(type)) groups.set(type, [])
    groups.get(type).push([obj.matrix.clone(), new T.Color(color)])
  }
  for (let i = -12; i <= 12; i++) {
    const a = i * 0.117,
      x = 5.6 * Math.sin(a),
      z = -5.6 * Math.cos(a)
    const post = i % 3 === 0
    piece('band', ivory, x, -0.14, z, post ? 0.4 : 0.17, post ? 1.35 : 1.03, post ? 0.4 : 0.17)
    if (post) {
      piece('band', gold, x, 0.49, z, 0.51, 0.09, 0.51)
      piece('prism', jade, x, 0.72, z, 0.31, 0.53, 0.31)
    }
    piece('block', ivory, x, 0.31, z, 0.68, 0.11, 0.25, -a)
    piece('block', gold, x, 0.38, z, 0.68, 0.029, 0.24, -a)
  }
  for (const side of [-1, 1]) {
    const x = side * 4.46,
      z = -2.6
    for (const [y, w, h, c] of [
      [1.65, 0.54, 5, ivory],
      [0.05, 0.96, 0.36, lapis],
      [0.3, 0.91, 0.15, gold],
      [0.5, 0.76, 0.24, ivory],
      [0.73, 0.68, 0.07, gold],
      [2.7, 0.72, 0.13, gold],
      [2.93, 0.88, 0.28, ivory],
      [3.18, 1.1, 0.22, gold],
    ]) {
      piece('band', c, x, y, z, w, h, w)
    }
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5
      piece(
        'band',
        i % 2 ? gold : ivory,
        x + 0.27 * Math.sin(a),
        1.66,
        z + 0.27 * Math.cos(a),
        0.05,
        1.95,
        0.05,
      )
    }
    for (let i = 0; i < 11; i++) {
      const a = (i + 0.5) * 0.14
      piece(
        'block',
        ivory,
        side * (2.38 + 2.08 * Math.cos(a)),
        3.42 + 2.08 * Math.sin(a),
        z,
        0.33,
        0.37,
        0.54,
        0,
        side * a,
      )
    }
    piece('block', jade, x - side * 0.59, 2.42, z, 0.36, 1.45, 0.04)
    piece('prism', gold, x - side * 0.59, 1.7, z, 0.36, 0.45, 0.06)
    piece('prism', ivory, x - side * 0.59, 2.24, z + 0.04, 0.22, 0.55, 0.03)
    for (let i = 0; i < 38; i++) {
      const a = i * 2.4,
        u = side * (4.24 + 0.49 * Math.sin(a)),
        v = -1 + 0.52 * Math.cos(a),
        h = 0.28 + 0.48 * Math.sin(i * 0.89) ** 2
      piece(
        'prism',
        i % 2 ? 0x3c947b : 0x6daa57,
        u,
        h * 0.42,
        v,
        0.13,
        h,
        0.1,
        a,
        0.6 * Math.cos(i * 4),
      )
      if (i % 3 === 0)
        for (let j = 0; j < 5; j++) {
          const t = j * 1.257
          piece(
            'prism',
            i % 2 ? 0xffb4bf : 0xfff6d3,
            u + 0.061 * Math.cos(t),
            h + 0.06 * Math.sin(t),
            v,
            0.084,
            0.14,
            0.08,
            0,
            t - 1.57,
          )
        }
    }
  }
  for (const a of [0, 0.84, -0.84]) piece('hoop', gold, 0, 1.37, -4.4, 2.46, 2.46, 2.46, a)
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18
    piece(
      'prism',
      i % 3 ? ivory : gold,
      2.46 * Math.sin(a),
      1.37 + 2.46 * Math.cos(a),
      -4.4,
      0.082,
      i % 3 ? 0.19 : 0.44,
      0.07,
      0,
      -a,
    )
  }
  piece('band', lapis, 0, -0.64, 0, 7, 1, 7)
  for (const [r, y, c] of [
    [7, -0.16, gold],
    [7.08, -0.21, ivory],
    [6.9, -0.31, jade],
    [6.85, -0.35, gold],
  ])
    piece('band', c, 0, y, 0, r, 0.055, r)
  const material = new T.MeshLambertMaterial()
  for (const [key, items] of groups) {
    const mesh = new T.InstancedMesh(forms[key], material, items.length)
    items.forEach(([m, c], i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, c)
    })
    parent.add(mesh)
  }
}

export function settlements(plant, ground, towns, structure) {
  for (const [index, { x, z }] of towns.entries()) {
    const roof = [0x315d8c, 0x317c74, 0xb75045][index]
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + 0.03,
        u = x + Math.cos(a) * 11.5,
        v = z + Math.sin(a) * 11.5
      const y = ground(u, v),
        height = i % 2 ? 3.1 : 4.1
      const add = structure(u, y, v, height + 4.2)
      add('tower', 0xe6d9ba, u, y + height * 0.42, v, 3.5, height * 1.22, 3.5)
      for (const level of [0, 0.22, 0.86, 1])
        add('tower', 0x775052, u, y + height * level, v, 3.67, 0.19, 3.67)
      for (let j = 0; j < 10; j++) {
        const phi = (j * Math.PI) / 5
        const px = u + 1.74 * Math.sin(phi),
          pz = v + 1.74 * Math.cos(phi)
        add('block', 0x5d4760, px, y + height * 0.57, pz, 0.69, 1.14, 0.15, phi)
        add('light', 0xffce7e, px, y + height * 0.57, pz, 0.5, 0.92, 0.17, phi)
        add('block', roof, px, y + height * 0.57, pz, 0.065, 0.92, 0.21, phi)
        add('block', roof, px, y + height * 0.62, pz, 0.54, 0.07, 0.21, phi)
      }
      for (let l = 0; l < 3; l++) {
        const w = 4.55 - l * 1.08
        add('spire', roof, u, y + height + 0.94 + l * 0.65, v, w, 2, w)
        add('tower', 0xf9b767, u, y + height + l * 0.65, v, w, 0.08, w)
      }
      add('spire', 0xd69946, u, y + height + 3.1, v, 0.26, 1.71, 0.26)
      add('crystal', 0xffdc8f, u, y + height + 3.84, v, 0.45, 0.68, 0.45)
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + 0.57,
        u = x + Math.cos(a) * 12.9,
        v = z + Math.sin(a) * 12.9,
        y = ground(u, v)
      const h = 2.65 + Math.sin(a) * 0.63
      plant('tower', 0x78564d, u, y + h * 0.46, v, 0.44, h * 1.18, 0.42, 0, 0.08)
      for (let k = 0; k < 7; k++) {
        const b = k * 2.4,
          r = k === 0 ? 0 : 1.24,
          w = 1.5 + Math.cos(k) * 0.39
        const top = y + h + (k === 0 ? 1.35 : 0.3 * Math.cos(k * 4))
        const shade = i % 2 ? 0xf8a4c4 : 0xafd563
        plant(
          'tower',
          0x795059,
          u + 0.61 * Math.sin(b),
          y + h - 0.55,
          v + 0.61 * Math.cos(b),
          0.17,
          1.92,
          0.17,
          b - 1.57,
          -0.88,
        )
        plant('crown', shade, u + r * Math.sin(b), top, v + r * Math.cos(b), w, w * 0.78, w, b)
      }
      for (let k = 0; k < 60; k++) {
        const b = k * 2.4,
          r = 0.4 + 2 * Math.abs(Math.sin(k * 0.61)),
          px = u + Math.sin(b) * r,
          pz = v + Math.cos(b) * r
        const w = 0.75 + 0.32 * Math.sin(k * 4)
        plant(k % 3 ? 'sedge' : 'fern', 0xb2eb78, px, ground(px, pz), pz, w, w, w, b)
        if (k % 3 === 1)
          plant('flowers', k % 2 ? 0xbfacff : 0xffadd5, px, ground(px, pz), pz, w, w, w, b)
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      const u = x + Math.cos(a) * 5.87,
        v = z + Math.sin(a) * 5.87
      plant('tower', 0xf5cf86, u, ground(u, v) + 0.12, v, 0.35, 0.46, 0.35)
      plant('crystal', 0x60e9f6, u, ground(u, v) + 0.59, v, 0.3, 0.57, 0.3)
    }
  }
}
