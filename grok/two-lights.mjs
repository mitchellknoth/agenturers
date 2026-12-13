import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const iron = 0x282435,
  bronze = 0x935635,
  gilt = 0xe8ac56,
  lip = 0xffdf97
const stem = 0x453136,
  slate = 0x484457
const span = 0.43,
  height = 2.51

// Turn a profile around the vertical axis. The same eight facets run
// uninterrupted through the cowl, brass lip and fluted foot.
function turning(w, x, rings, sides = 8) {
  for (let j = 1; j < rings.length; j++) {
    const [a, y] = rings[j - 1],
      [b, top, tint] = rings[j]
    w.put(new T.CylinderGeometry(b, a, top - y, sides, 1, true), tint, x, (top + y) / 2, 0)
  }
}

function frame(w) {
  // One dressed basalt footing, a tapered post and the fork of a willow.
  turning(w, 0, [
    [0.41, -0.35],
    [0.41, 0.16, slate],
    [0.33, 0.23, bronze],
    [0.33, 0.29, iron],
    [0.29, 0.31, gilt],
    [0.23, 0.49, slate],
    [0.2, 0.53, gilt],
    [0.2, 0.6, iron],
    [0.155, 0.64, bronze],
    [0.124, 1.36, stem],
    [0.165, 1.39, gilt],
    [0.165, 1.48, iron],
    [0.128, 1.5, lip],
    [0, 1.94, bronze],
  ])
  for (const s of [-1, 1]) {
    const x = s * span
    const arm = [
      [0, 1.33],
      [0.24, 1.58],
      [0.39, 1.69],
      [0.47, 1.87],
      [span, 2.05],
    ]
    for (let i = 1; i < arm.length; i++) {
      const [u, v] = arm[i - 1],
        [a, b] = arm[i]
      w.rod(iron, [s * u, v, 0], [s * a, b, 0], 0.123 - i * 0.012, 0.114 - i * 0.012, 6)
      for (const z of [-0.068, 0.068]) w.rod(gilt, [s * u, v, z], [s * a, b, z], 0.022, 0.017, 4)
    }
    turning(w, x, [
      [0, 1.88],
      [0.14, 1.99, gilt],
      [0.15, 2.04, iron],
      [0.31, 2.14, bronze],
      [0.34, 2.18, lip],
      [0.29, 2.21, iron],
      [0.23, 2.24, gilt],
    ])
    turning(w, x, [
      [0.24, 2.79],
      [0.34, 2.82, iron],
      [0.35, 2.86, lip],
      [0.27, 2.88, bronze],
      [0.13, 3.02, iron],
      [0.1, 3.05, gilt],
      [0.08, 3.11, iron],
      [0, 3.29, lip],
    ])
    // Brass ribs continue past the drip edge as swept-up leaves.
    for (const side of [-1, 1]) {
      const u = x + side * 0.245,
        v = x + side * 0.295
      w.rod(gilt, [u, 2.17, 0], [v, 2.49, 0], 0.036, 0.024, 5)
      w.rod(lip, [v, 2.49, 0], [u, 2.86, 0], 0.024, 0.036, 5)
      if (side === s) {
        w.rod(bronze, [v, 2.17, 0], [v + s * 0.118, 2.29, 0], 0.059, 0.049, 5)
        w.rod(gilt, [v + s * 0.118, 2.29, 0], [v + s * 0.153, 2.53, 0], 0.055, 0, 5)
      }
    }
    w.put(new T.OctahedronGeometry(0.074), lip, x, 3.085, 0)
  }
  w.put(new T.TorusGeometry(0.135, 0.035, 4, 12), gilt, 0, 1.77, 0)
  w.put(new T.OctahedronGeometry(0.088), 0xcb4332, 0, 1.77, 0)
}

function panes(level, time) {
  const halves = [-span, span].map((x) => {
    const g = new T.LatheGeometry(
      [
        [0.218, -0.3],
        [0.271, -0.12],
        [0.278, 0.025],
        [0.247, 0.24],
        [0.218, 0.31],
      ].map((p) => new T.Vector2(...p)),
      8,
    )
    return g.translate(x, height, 0)
  })
  const glass = mergeGeometries(halves)
  halves.forEach((g) => g.dispose())
  return new T.Mesh(
    glass,
    new T.ShaderMaterial({
      uniforms: { level, time },
      vertexShader: `
      varying vec3 pane;
      void main() {
        pane=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      uniform float level,time;
      varying vec3 pane;
      void main() {
        float side=step(0.,pane.x);
        vec2 q=vec2(abs(pane.x)-${span},pane.y-${height});
        float a=atan(q.x,pane.z);
        float edge=pow(abs(cos(4.*a)),26.);
        float y=q.y/.30;
        float x=sin(a);
        float glint=(1.-smoothstep(.0,.24,abs(x+.46)))*(.53+.37*y);
        vec3 c=mix(vec3(.009,.009,.032),vec3(.062,.102,.185),.5+.46*y);
        c+=vec3(.19,.23,.36)*glint;
        if(level>side){
          float t=time*2.3+side*2.1;
          float bend=.17*sin(t+y*3.)+.05*cos(t*1.7);
          float wick=abs(x-bend*(1.+y))+.54*y;
          float fire=1.-smoothstep(.21,.39,wick);
          float core=(1.-smoothstep(.08,.29,wick+.19))*(1.-smoothstep(.45,.95,abs(y)));
          c=mix(vec3(.78,.036,.003),vec3(1.,.43,.027),1.-abs(y*.88));
          c=mix(c,vec3(1.,.96,.53),fire);
          c+=core*vec3(.28,.19,.59)+.17*glint;
        }
        c=mix(c,vec3(.23,.107,.036),.42*edge);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
}

export function twoLights(scene, ground, w) {
  const root = new T.Group()
  root.name = 'cinderwatch-lights'
  root.position.set(8, ground(8, -5.79), -5.79)
  root.scale.set(0.45, 0.48, 0.45)
  root.rotation.y = -0.79
  const level = { value: 0 },
    time = { value: 0 }
  frame(w)
  const glass = panes(level, time)
  const metal = w.finish()
  root.add(metal, glass)
  scene.add(root)
  root.visible = false
  const bounds = new T.Box3().setFromObject(root)
  // An unavailable snapshot is distinct from a confirmed empty yard.
  const states = ['empty', 'waiting', 'paired']
  let present = false
  return {
    setLights(state) {
      const n = states.indexOf(state)
      present = n >= 0
      level.value = present ? n : 0
      if (!present) root.visible = false
    },
    update(player, dt, field, sight) {
      root.visible =
        present &&
        field &&
        (player.x - root.position.x) ** 2 + (player.z - root.position.z) ** 2 < 23 ** 2 &&
        !sight.obstructs(bounds)
      if (root.visible && level.value) time.value += dt
    },
  }
}
