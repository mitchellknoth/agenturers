import * as T from 'three'

// The camera can orbit through 360 degrees. Mirror two wide painted vistas,
// then ease into the zenith above the painting and haze below the valley.
export const skyShader = `
      uniform sampler2D sky;
      uniform sampler2D observatory;
      uniform mat3 skyProjection;
      uniform vec4 daylight;
      vec3 vista(vec3 p,float mode) {
        if(daylight.a>.5) {
          vec3 projected=skyProjection*p;
          vec2 uv=.5+projected.xy/max(.01,projected.z);
          vec3 distant=texture2D(observatory,uv).rgb;
          return (distant*.86+vec3(.035,.047,.068))*daylight.rgb;
        }
        float u=0.47+atan(p.x,-p.z)/3.14159265;
        float v=mix(.41,.47,mode)+asin(p.y)*.94;
        vec3 c=texture2D(sky,vec2(u,v)).rgb;
        c=mix(c,vec3(.015,.26,.68),smoothstep(.92,1.2,v));
        c=mix(vec3(.50,.78,.98),c,smoothstep(.0,.29,v));
        return c;
      }
`
export function paintedSky(vista) {
  return new T.Mesh(
    new T.SphereGeometry(200, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { ...vista, opening: { value: 1 } },
      vertexShader: `varying vec3 ray;
      void main(){ ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 ray;
      ${skyShader}
      uniform float opening;
      void main(){
        gl_FragColor=vec4(vista(normalize(ray),opening),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
}

export function settlements(plant, ground, towns, structure) {
  for (const [index, { x, z }] of towns.entries()) {
    const roof = [0x344e6a, 0x34746b, 0x9b5142][index]
    const trim = [0xbd9252, 0x9e7650, 0xd1a46c][index]
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + 0.03,
        u = x + Math.cos(a) * 11.5,
        v = z + Math.sin(a) * 11.5
      const y = ground(u, v),
        height = i === 4 ? [6, 3.8, 5][index] : i % 2 ? 2.65 : 3.6
      const add = structure(u, y, v, height + 5)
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
      if (i === 4) {
        for (let j = 0; j < 8; j++) {
          const phi = j * Math.PI / 4
          const pennant = (type, color, level, w, h, radius) =>
            add(type, color, u + radius * Math.sin(phi), y + height * level,
              v + radius * Math.cos(phi), w, h, 0.09, phi)
          pennant('block', roof, 0.78, 0.8, 0.68, 1.79)
          pennant('crystal', roof, 0.72, 0.74, 0.66, 1.8)
          pennant('crystal', trim, 0.785, 0.26, 0.42, 1.86)
        }
      }
      // An open belfry, a sheltering eave and a lantern cupola give the
      // three towns different rooflines. The entire roof follows its fixture.
      if (i === 4 && index !== 1) {
        add('tower', trim, u, y + height + 0.14, v, 4.02, 0.31, 4.02)
        for (let j = 0; j < 8; j++) {
          const phi = j * Math.PI / 4
          add('block', roof, u + 1.33 * Math.sin(phi), y + height + 0.86,
            v + 1.33 * Math.cos(phi), 0.18, 1.51, 0.23, phi)
        }
        add('tower', index === 0 ? 0x997347 : 0xffcd82, u, y + height + 0.91, v,
          1.25, 1.07, 1.25)
        add('tower', trim, u, y + height + 1.65, v, 3.8, 0.18, 3.8)
      }
      const lifted = i === 4 && index !== 1 ? 1.62 : 0
      const roofBase = y + height + lifted
      for (let l = 0; l < (index === 1 ? 1 : 2); l++) {
        const w = 4.55 - l * 1.08
        add('spire', roof, u, roofBase + 0.94 + l * 0.65, v, w, 2, w)
        add('tower', trim, u, roofBase + l * 0.65, v, w, 0.08, w)
      }
      const ridge = roofBase + (index === 1 ? 1.86 : 2.51)
      add('spire', trim, u, ridge + 0.26, v, 0.23, 0.68, 0.23)
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + 0.57,
        u = x + Math.cos(a) * 12.9,
        v = z + Math.sin(a) * 12.9,
        y = ground(u, v)
      const h = 2.65 + Math.sin(a) * 0.63
      const tree = structure(u, y, v, h + 2.6, 3.7)
      tree('tower', 0x78564d, u, y + h * 0.46, v, 0.44, h * 1.18, 0.42, 0, 0.08)
      for (let k = 0; k < 7; k++) {
        const b = k * 2.4 + i
        const r = k === 0 ? 0.25 : 1.17 + 0.32 * Math.sin(k + i)
        const w = 1.38 + 0.34 * Math.cos(k * 2.3)
        const rise = k === 0 ? 1.32 : 0.48 + 0.5 * Math.sin(b)
        const top = y + h + rise
        const dx = r * Math.sin(b), dz = r * Math.cos(b)
        const fork = y + h - 0.82
        const length = Math.hypot(r, top - fork)
        tree('tower', 0x795059, u + dx / 2, (fork + top) / 2, v + dz / 2,
          0.19, length, 0.19, b - Math.PI / 2, -Math.atan2(r, top - fork))
        const shade = i % 2 ? [0xeaa9bf, 0xd98da7, 0xf4bdc3] : [0x96b760, 0x9ebf70, 0xb4c879]
        tree('crown', shade[k % 3], u + dx, top, v + dz,
          w * 1.14, w * (0.9 + 0.18 * Math.sin(b)), w, b, 0.12 * Math.sin(k))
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
    // Inlaid threshold stones outline the square. Leave the cardinal
    // approaches open for travel and sample both ends on sloped plazas.
    for (let quadrant = 0; quadrant < 4; quadrant++) {
      for (let j = -2; j <= 2; j++) {
        const a = (quadrant + 0.5) * Math.PI / 2 + j * 0.15
        const u = x + Math.sin(a) * 5.87, v = z + Math.cos(a) * 5.87
        const du = Math.cos(a) * 0.4, dv = -Math.sin(a) * 0.4
        const left = ground(u - du, v - dv), right = ground(u + du, v + dv)
        const y = (left + right) / 2, tilt = Math.atan2(right - left, 0.8)
        plant('block', j === 0 ? trim : 0xc5bda8, u, y - 0.08, v, 0.8, 0.22, 0.34, a, tilt)
      }
    }
  }
}
