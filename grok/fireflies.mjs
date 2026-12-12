import * as T from 'three'

// Trade two pulses on either bank. The actor's cue and both reflections
// are sampled on this same clock, even after dropping a frame.
export function pairAt(seconds, replyAt = 1.68) {
  const t = seconds % 4.2
  const pulse = (x) => Math.exp(-42 * x * x)
  const twice = (x) => Math.max(pulse(x), pulse(x - 0.5))
  return [twice(t - 0.3), twice(t - replyAt)]
}

// One depth-tested draw behind the pilots. The pair just above the water
// trades two short pools of light across the gap between the actors.
export function fireflies() {
  const points = new T.BufferGeometry()
  const seeds = []
  for (let i = 0; i < 34; i++) {
    const leading = i < 2
    const x = leading ? (i ? 0.068 : -0.062) : 1.18 * Math.sin(i * 4.12)
    const y = leading ? (i ? 1.635 : 1.662) : 1.19 + 0.79 * ((i * 0.618) % 1)
    seeds.push(x, y, -2.1 - ((i * 0.43) % 1.86))
  }
  points.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  const time = { value: 0 },
    size = { value: 0 },
    pair = { value: new T.Vector2() },
    spread = { value: 0 }
  const shader = new T.ShaderMaterial({
    uniforms: { time, size, pair, spread },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float time,size,spread;
      uniform vec2 pair;
      varying float power,kind;
      void main(){
        float i=float(gl_VertexID);
        float mainPair=1.-step(1.5,i);
        float phase=time*(.82+.25*cos(13.6*i))+i*2.54;
        // Leave room for the leading shoulder in a solo shot.
        vec3 p=position+mix(.058,.012,mainPair)*vec3(sin(phase)*1.27,cos(1.24*phase),sin(phase*.75));
        vec4 view=modelViewMatrix*vec4(p,1.);
        // Narrow close-ups have less than half the width of the wide shot.
        float edge=.73*(-view.z)/projectionMatrix[0][0];
        view.x+=mainPair*sign(position.x)*min(spread,edge-abs(position.x));
        gl_Position=projectionMatrix*view;
        float call=i<.5?pair.x:pair.y;
        power=mix(.08+.56*pow(.5+.5*sin(phase*1.65),3.),.21+.79*call,mainPair);
        gl_PointSize=clamp(size*(.031+.067*mainPair)*(.85+.47*power)*8./-view.z,3.,104.);
        kind=mod(i,3.);
      }`,
    fragmentShader: `
      varying float power,kind;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        float r=dot(uv,uv);
        vec3 glow=kind>1.5?vec3(.47,.91,.69):vec3(1.,.55,.08);
        float halo=exp(-r*21.)*.46+exp(-r*92.)*.53;
        float core=1.-smoothstep(.001,.006,r);
        gl_FragColor=vec4(mix(glow,vec3(1.,.97,.73),core),min(1.,power*(halo+core*1.8)));
      }`,
  })
  const mesh = new T.Points(points, shader)
  mesh.frustumCulled = false
  return {
    mesh,
    at({ seconds, replyAt, two }, height) {
      time.value = seconds
      size.value = height
      spread.value = two ? 0 : 0.32
      const [near, far] = pairAt(seconds, replyAt)
      pair.value.set(near, far)
      return Math.max(near, far)
    },
  }
}
