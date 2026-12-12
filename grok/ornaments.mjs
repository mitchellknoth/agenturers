import * as T from 'three'
const circle = 2 * Math.PI
export function sigil() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const pen = canvas.getContext('2d')
  pen.translate(512, 512)
  pen.shadowColor = '#f2892a'
  pen.shadowBlur = 9
  pen.strokeStyle = '#ffe2a2'
  pen.lineWidth = 1.6
  function arc(r) {
    pen.beginPath()
    pen.arc(0, 0, r, 0, circle)
    pen.stroke()
  }
  function glyph(points) {
    pen.beginPath()
    for (const [x, y] of points) pen.lineTo(x, y)
    pen.stroke()
  }
  for (const r of [130, 172, 184, 279, 361, 366, 447, 461, 488]) arc(r)
  for (let k = 0; k < 96; k++) {
    pen.rotate(circle / 96)
    glyph([
      [0, 462],
      [0, k % 3 ? 475 : 488],
    ])
    if (k % 4 === 0) {
      glyph([
        [0, 370],
        [24, 401],
        [0, 441],
        [-24, 401],
        [0, 370],
      ])
      glyph([
        [-9, 394],
        [9, 418],
        [7, 397],
        [-9, 407],
      ])
      glyph([
        [0, 373],
        [0, 431],
      ])
    }
    if (k % 12 === 0) {
      glyph([
        [-98, 172],
        [0, 361],
        [98, 172],
        [0, 129],
        [-98, 172],
      ])
      glyph([
        [0, 160],
        [25, 217],
        [0, 280],
        [-25, 217],
        [0, 160],
      ])
      pen.beginPath()
      pen.arc(0, 309, 8, 0, circle)
      pen.stroke()
    }
  }
  const mat = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(canvas),
    color: 0xffbc60,
    transparent: true,
    opacity: 0.94,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const seal = new T.Mesh(new T.PlaneGeometry(6.52, 6.52), mat)
  seal.rotation.x = -Math.PI / 2
  seal.position.y = 0.097
  return seal
}

// Every repeated detail is baked into a small set of instanced draws by the terrain builder.
export function furnish(add, rand, ground, brazier, column) {
  const black = 0x282637,
    silver = 0x8991a6,
    gilt = 0xba8255
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = s * (4.8 + i * 0.31),
        z = -5.5 - i * 4.8,
        y = ground(x, z),
        part = brazier(x, y, z, i === 0)
      for (const f of [0, 0.18, 0.3, 1, 1.15, 1.42])
        part('tower', f === 0.3 || f === 1 ? gilt : black, x, y + f, z, 1.47, 0.09, 1.47)
      for (let k = 0; k < 8; k++) {
        const a = (k * circle) / 8,
          u = Math.sin(a),
          v = Math.cos(a)
        part('block', gilt, x + u * 0.65, y + 0.72, z + v * 0.65, 0.09, 0.98, 0.1, a)
        part('spire', gilt, x + u * 0.61, y + 1.75, z + v * 0.61, 0.14, 0.71, 0.14, a, 0.14)
      }
      for (let k = 0; k < 10; k++) {
        const a = k * 0.93,
          dx = Math.sin(a) * 0.96,
          dz = Math.cos(a) * 0.96,
          h = rand() * 0.31
        part('tower', 0xf0bf84, x + dx, y + h * 0.5, z + dz, 0.083, h + 0.13, 0.083)
        part('flame', 0xffce68, x + dx, y + h + 0.14, z + dz, 0.052, 0.15, 0.052)
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = s * (8.1 + i * 0.12),
        z = -3.6 - i * 4.9,
        y = ground(x, z) - 0.3,
        h = 6 + rand() * 4,
        part = column(x, y, z, h)
      for (let k = 0; k < 10; k++) {
        const a = (k * circle) / 10
        part(
          'tower',
          k % 3 ? silver : gilt,
          x + Math.sin(a) * 0.73,
          y + h * 0.48,
          z + Math.cos(a) * 0.73,
          0.21,
          h,
          0.21,
        )
      }
      part('tower', black, x, y + h * 0.5, z, 1.48, h, 1.48)
      for (const f of [0, 0.15, 0.21, 0.79, 0.82, 0.87, 1])
        part('tower', f === 0.82 ? gilt : black, x, y + h * f, z, 2, 0.23, 2)
      part('spire', black, x, y + h + 2, z, 2.1, 4.6, 2.1)
      for (let j = 0; j < 7; j++) {
        const xx = x - s * 0.92,
          zz = z + (j - 3) * 0.17,
          l = 2.3 + 0.22 * Math.abs(j - 3)
        part(
          'block',
          j === 0 || j === 6 ? gilt : 0x831525,
          xx,
          y + 0.75 * h - l / 2,
          zz,
          0.05,
          l,
          0.17,
          0,
          0.04,
        )
      }
      if (i === 7) continue
      for (let j = 0; j < 14; j++) {
        const a = ((j + 0.5) * Math.PI) / 14
        add(
          'block',
          j % 2 ? 0x636076 : 0x46465b,
          x,
          4.3 + Math.sin(a) * 3.4,
          z - 2.45 + Math.cos(a) * 2.45,
          0.82,
          0.73,
          0.76,
          Math.PI / 2,
          a,
        )
      }
      for (let j = 0; j < 6; j++) {
        const xx = x - s * 1.5,
          zz = z - j * 0.79,
          yy = ground(xx, zz)
        add('block', black, xx, yy + 0.45, zz, 0.35, 1.06, 0.48)
        add('spire', gilt, xx, yy + 1.3, zz, 0.43, 0.82, 0.43)
      }
    }
  }
  for (let i = 0; i < 160; i++) {
    const a = rand() * circle,
      r = 4 + rand() * 14
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r
    if (Math.min(Math.abs(x), Math.abs(z)) < 2.8) continue
    const y = ground(x, z)
    for (let k = 0; k < 7; k++) {
      const dx = rand() * 0.78 - 0.39,
        dz = rand() * 0.78 - 0.39
      add(
        'shrub',
        k % 3 ? 0x8d3b32 : 0x883e25,
        x + dx,
        y + 0.2,
        z + dz,
        0.1,
        0.44 + rand() * 0.65,
        0.07,
        a + k,
        rand() - 0.5,
      )
    }
  }
  // Broken colonnades with stone ribs and hanging pinpoints of light.
  for (const [x, z] of [
    [24, -25],
    [-23, -27],
    [-60, 24],
    [34, 49],
    [-8, 30],
    [58, -66],
  ]) {
    for (let k = 0; k < 16; k++) {
      const a = (k * circle) / 16,
        wx = x + Math.sin(a) * 9,
        wz = z + Math.cos(a) * 9
      const h = rand() > 0.28 ? 7 : 2 + rand() * 3
      add('tower', silver, wx, h / 2 - 0.2, wz, 1, h + 2, 1)
      for (const dy of [0, 0.25, 0.75]) add('tower', black, wx, h - dy, wz, 1.4, 0.2, 1.4)
      if (h === 7) {
        add('block', silver, wx, 7.6, wz, 3.68, 0.75, 1.55, a)
        add('spire', gilt, wx, 8.68, wz, 0.78, 2.36, 0.78)
        add('light', 0xffbe58, wx - Math.sin(a) * 0.6, 5, wz - Math.cos(a) * 0.6, 0.23, 1, 0.23)
      }
    }
    add('crystal', 0x1a3844, x, 4, z, 2, 7, 2)
    for (let k = 0; k < 18; k++) {
      const a = (k * circle) / 18
      add(
        'light',
        0x72ffff,
        x + Math.sin(a) * 1.6,
        3 + Math.sin(a * 3),
        z + Math.cos(a) * 1.6,
        0.05,
        2,
        0.05,
      )
    }
  }
}

// Flames are additive wisps in a camera-facing plane. Noise advects up the plume.
export function hearth(scene, x, y, z) {
  const uniforms = { clock: { value: x } }
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2.35, 2.65),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;
    uniform float clock;
    float hash(vec2 p){return fract(sin(dot(p,vec2(113.1,13.37)))*5219.13);}
    float noise(vec2 p){
      vec2 i=floor(p), f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec2 p=v*vec2(7.,4.)-vec2(0.,clock*2.);
      float n=noise(p)*.58+noise(p*2.8)*.27+noise(p*6.)*.15;
      float h=v.y;
      float f=1.-length(vec2((v.x-.5+h*.08*sin(h*7.+clock*2.))*2.9,h*1.6));
      float q=clamp(f+(n-.56)*1.4,0.,1.)*smoothstep(.0,.095,h);
      vec3 c=mix(vec3(1.,.09,.003),vec3(1.,.91,.43),q*q);
      gl_FragColor=vec4(c,smoothstep(.03,.58,q)*(1.-smoothstep(.68,.96,h)));
      #include <colorspace_fragment>
    }`,
    }),
  )
  mesh.position.set(x, y + 2.9, z)
  scene.add(mesh)
  return (camera, dt, visible) => {
    uniforms.clock.value += dt
    mesh.quaternion.copy(camera.quaternion)
    mesh.visible = visible && camera.position.distanceToSquared(mesh.position) < 1600
  }
}

export function contact() {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;void main(){float d=length(v-.5)*2.;gl_FragColor=vec4(.01,.007,.018,.68*(1.-smoothstep(.12,1.,d)));}`,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(2.34, 1.64), mat)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}
