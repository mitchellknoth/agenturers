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
    const trim = [0xbd9252, 0x9e7650, 0xd1a46c][index]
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
        // Nest taller ferns inside a skirt of flowering grasses. Keep
        // the ground contact on the same slope as the town approach.
        const w = 1.18 + 0.42 * Math.sin(k * 4) + 0.48 * (1 - r / 2.4)
        const tint = index === 2 ? 0xf6ce91 : index === 1 ? 0xa1dcc1 : 0xb9d991
        plant(k % 3 ? 'sedge' : 'fern', tint, px, ground(px, pz) - .024, pz, w, w, w, b)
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
