import * as T from 'three'

const tau = 2 * Math.PI
// One draw for an active signal. Each strip carries its painted edge and
// release order. Ground strokes stay low while the canopy and sparks lift.
function paintSignal(flare) {
  const positions = [],
    tint = [],
    motion = [],
    indices = []
  const palette = (
    flare ? [0xbc362f, 0xff8636, 0xffce70, 0xfff7d9] : [0x1551a9, 0x14bfda, 0x7dfde5, 0xedfffd]
  ).map((c) => new T.Color(c))

  function stroke(n, layer, delay, colors, section) {
    const width = colors.length,
      base = positions.length / 3
    for (let i = 0; i <= n; i++) {
      const t = i / n
      for (let j = 0; j < width; j++) {
        const [u, k, opacity] = colors[j]
        const [a, r, y, alpha = 1] = section(t, u)
        positions.push(Math.sin(a) * r, y, Math.cos(a) * r)
        const c = palette[k]
        tint.push(c.r, c.g, c.b, alpha * opacity)
        motion.push(layer, t, delay)
        if (i && j) {
          const p = base + i * width + j
          indices.push(p - width - 1, p - 1, p, p - width - 1, p, p - width)
        }
      }
    }
  }
  const light = [
    [0, 0, 0],
    [0.5, 1, 0.7],
    [0.78, 3, 1],
    [1, 2, 0.12],
  ]
  const ink = [
    [0, 0, 0],
    [0.45, 0, 0.44],
    [0.72, 1, 0.82],
    [0.9, 2, 1],
    [1, 3, 0.72],
  ]
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6
    stroke(8, 0, 0, light, (t, u) => [a + 0.055 + 0.93 * t, 1.13 + u * 0.1, 0.04])
    stroke(5, 0, 0.02, ink, (t, u) => [
      a + 0.83 * t,
      0.68 + 0.34 * t + u * 0.12 * Math.sin(t * Math.PI),
      0.05,
    ])
    stroke(2, 0, 0, light, (t, u) => [
      a + 0.02 + (u - 0.5) * 0.18 * Math.sin(t * Math.PI),
      0.92 + 0.59 * t,
      0.065,
    ])
  }
  if (flare) {
    // Alternating long plumes and detached, curling tips. Leave a window
    // above the shoulders so the performing face reads in profile.
    for (let i = 0; i < 7; i++) {
      const a = (tau * i) / 7,
        high = i % 3 === 0
      const h = high ? 2.45 : 1.05 + 0.38 * (i % 3)
      const curl = (t, u) => [
        a + 1.05 * t - 0.23 * Math.sin(t * 5.4) + u * (high ? 0.23 : 0.32) * Math.sin(t * Math.PI),
        0.79 + 0.27 * Math.sin(t * 4.2) + 0.53 * t * t,
        0.07 + h * t,
        1 - 0.44 * t,
      ]
      stroke(11, 1, (i % 4) * 0.024, ink, curl)
      stroke(6, 1, 0.092, light, (t, u) => {
        const [a, r, y] = curl(0.45 + 0.55 * t, u)
        return [a - 0.15, r + 0.12 * u * Math.sin(t * Math.PI), y + 0.25 * t]
      })
    }
  } else {
    // Six overlapping pointed leaves draw up and close over the guardian's
    // counter. Keep the translucent middle out of the luminous trim.
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6
      const leaf = (t, u) => [
        a + (u - 0.5) * (0.92 - 0.78 * Math.pow(t, 5)) + 0.28 * t,
        1.18 + 0.16 * Math.sin(t * 4.3) - 0.63 * Math.pow(t, 4),
        0.06 + t * 2.52 + 0.12 * Math.sin(t * Math.PI),
        1 - 0.32 * t,
      ]
      stroke(
        10,
        1,
        (i % 2) * 0.044,
        [
          [0, 2, 0.97],
          [0.06, 1, 0.43],
          [0.5, 0, 0.065],
          [0.94, 1, 0.38],
          [1, 3, 0.94],
        ],
        leaf,
      )
      for (const d of [-1, 1])
        stroke(5, 1, 0.05, light, (t, u) => {
          const [a, r, y] = leaf(0.32 + 0.52 * t, 0.5 + d * 0.4 * (1 - t))
          return [a + 0.067 * u, r + 0.025, y]
        })
    }
  }
  for (let i = 0; i < 24; i++) {
    const phase = ((i * 13) % 29) / 29
    stroke(
      2,
      2,
      0.14 * phase,
      [
        [0, 1, 0.16],
        [0.5, 3, 1],
        [1, 2, 0.32],
      ],
      (t, u) => [
        i * 2.4 + 0.12 * (u - 0.5) * Math.sin(t * Math.PI),
        1.04 + 0.34 * phase,
        0.19 + phase * 1.53 + t * (0.1 + 0.3 * phase),
      ],
    )
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geom.setAttribute('tint', new T.Float32BufferAttribute(tint, 4))
  geom.setAttribute('motion', new T.Float32BufferAttribute(motion, 3))
  geom.setIndex(indices)
  return geom
}

function material() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    uniforms: { age: { value: 0 }, impact: { value: -1 }, fire: { value: 0 } },
    vertexShader: `
      uniform float age, impact, fire;
      attribute vec4 tint;
      attribute vec3 motion;
      varying vec4 paint;
      void main(){
        vec3 p=position;
        float edge=step(0.5,motion.x);
        float mote=step(1.5,motion.x);
        float t=age-motion.z;
        float draw=smoothstep(-0.07,0.24,t-motion.y*edge*0.135);
        float hit=max(0.0,impact);
        float burst=smoothstep(0.0,0.18,hit);
        float flash=1.0-smoothstep(0.0,0.14,abs(impact));
        float spin=mix(-0.21,0.46,fire)*age + edge*(draw-1.0)*0.72;
        float c=cos(spin),s=sin(spin);
        p.xz=mat2(c,s,-s,c)*p.xz;
        p.xz*=mix(.82,.92,fire)*(.45+.55*draw+burst*mix(.36,.12,edge)+mote*burst*.62);
        p.y*=mix(1.0,draw,edge);
        p.y+=mote*(t*1.42+burst*0.52)+edge*fire*(t*.31+burst*.36);
        // Preserve the outline behind the actor and open a sightline
        // through the foreground at the height of the eyes and hands.
        vec2 viewDir=cameraPosition.xz-modelMatrix[3].xz;
        float front=dot(viewDir,p.xz)/max(.01,length(viewDir)*length(p.xz));
        float windowMask=smoothstep(.26,.82,front)*smoothstep(.32,1.12,p.y);
        paint=tint;
        paint.a*=1.0-.91*windowMask;
        paint.rgb+=vec3(0.38,0.30,0.23)*flash;
        paint.a*=draw*(1.0-smoothstep(0.02,0.29,hit));
        paint.a*=1.0-smoothstep(0.90,1.15,age);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
      }
    `,
    fragmentShader: `
      varying vec4 paint;
      void main(){
        gl_FragColor=paint;
        #include <colorspace_fragment>
      }
    `,
  })
}

// Party turns are sequential. Only the observed party can trigger this
// effect. Its impact follows the counter flight, never a second wall timer.
export function watchfireEffects(scene) {
  const art = new Map()
  let mesh, actor, age, hit
  function clear() {
    if (mesh) mesh.visible = false
    actor = null
  }
  function start(source, kind) {
    if (kind !== 'flare' && kind !== 'shelter') return
    if (!art.has(kind)) art.set(kind, paintSignal(kind === 'flare'))
    if (!mesh) {
      mesh = new T.Mesh(art.get(kind), material())
      mesh.name = 'watchfire'
      mesh.frustumCulled = false
      mesh.renderOrder = 2
      scene.add(mesh)
    }
    actor = source
    hit = -1
    age = 0
    mesh.geometry = art.get(kind)
    mesh.material.uniforms.fire.value = Number(kind === 'flare')
    mesh.visible = false
  }
  function contact(recipient) {
    if (actor && actor === recipient && hit < 0) hit = age
  }
  function update(dt, valid) {
    if (!actor) return
    const elapsed = hit < 0 ? -1 : age - hit
    age += dt
    if (!valid(actor) || age >= 1.15 || elapsed >= 0.29) return clear()
    mesh.visible = actor.root.visible
    mesh.position.copy(actor.root.position)
    mesh.scale.setScalar(actor.root.scale.y)
    const u = mesh.material.uniforms
    u.age.value = age
    u.impact.value = elapsed
  }
  return { start, clear, contact, update }
}
