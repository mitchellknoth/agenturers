import { BufferAttribute, Vector3 } from 'three'
import { portraitLighting } from './face-light.mjs'

// Keep a single shader for mixed gloves, unbroken fabric and polished trim.
// Six bytes of linear color preserve the original sRGB swatches, including
// dark inks. With one exposure byte the streams use 7 bytes instead of 12.
export function packPigments(batch, sources) {
  const color = batch.attributes.color.array
  const dye = new Uint16Array(color.length)
  for (let i = 0; i < dye.length; i++)
    dye[i] = Math.round(Math.max(0, Math.min(1, color[i])) * 65535)
  batch.setAttribute('color', new BufferAttribute(dye, 3, true))
  const mask = new Uint8Array(batch.attributes.position.count)
  let cursor = 0
  for (const g of sources) {
    const size = g.attributes.position.count
    const start = g.userData.skinFrom
    if (start !== undefined) mask.fill(255, cursor + start, cursor + size)
    cursor += size
  }
  batch.setAttribute('complexion', new BufferAttribute(mask, 1, true))
}

// The two edges of a wrapped pattern must retain separate UVs and dye.
// Give their shared silhouette one light direction. Leave open panels, sharp
// creases and collapsed ends alone.
export function shadeShell(geometry, columns, rows) {
  geometry.computeVertexNormals()
  const { position: p, normal: n } = geometry.attributes
  const left = new Vector3(),
    right = new Vector3()
  for (let j = 0; j <= rows; j++) {
    const i = j * (columns + 1)
    left.fromBufferAttribute(p, i)
    right.fromBufferAttribute(p, i + columns)
    if (left.distanceToSquared(right) > 1e-14) return
  }
  for (let j = 0; j <= rows; j++) {
    const i = j * (columns + 1)
    left.fromBufferAttribute(n, i)
    right.fromBufferAttribute(n, i + columns)
    if (left.dot(right) < 0.5) continue
    left.add(right).normalize()
    n.setXYZ(i, left.x, left.y, left.z)
    n.setXYZ(i + columns, left.x, left.y, left.z)
  }
}

// Use the same key as the faces and hair, including the scene-dependent fill.
// Keep the two paint levels, with a wider penumbra in the sky-facing light.
export const lightResponse = /* glsl */ `
  varying vec3 actorKey;
  varying vec3 actorTint;
  float bandStep(float t){
    float w=clamp(fwidth(t)*.72,.045,.36);
    return mix(smoothstep(-.34,.48,t),smoothstep(-w,w,t),.62);
  }
  vec3 skinResponse(vec3 base, float direct, float facing){
    float lit=mix(bandStep(direct+.095),smoothstep(-.44,.67,direct),.36);
    vec3 shade=mix(vec3(.742,.497,.536),vec3(1.106,1.039,1.024),lit);
    shade+=vec3(.11,.118,.11)*smoothstep(.45,.87,direct);
    shade*=.91+.09*smoothstep(.0,.70,facing);
    vec3 color=base*shade;
    color=mix(color,color*vec3(1.054,.89,.87),1.-smoothstep(.06,.50,facing));
    color+=vec3(.108,.066,.045)*smoothstep(.07,.54,direct)*(1.-smoothstep(.04,.32,facing));
    color*=mix(vec3(.68,.48,.52),vec3(1.),smoothstep(.025,.136,facing));
    return color;
  }
  vec3 textileResponse(vec3 base, vec3 N, vec3 V, float direct, float facing, float metal) {
    float mid=mix(bandStep(direct+.11),smoothstep(-.46,.74,direct),.21);
    float sheen=bandStep(direct-.55);
    vec3 band=mix(vec3(.464,.432,.586),vec3(.989,.945,.93),mid);
    band*=.90+.18*smoothstep(-.54,.55,direct);
    band+=vec3(.115,.106,.074)*sheen;
    vec3 halfLight=normalize(actorKey+V);
    float flash=dot(N,halfLight);
    vec3 swatch=base*band;
    vec3 gold=mix(vec3(.86,.85,1.),vec3(1.,.82,.52),smoothstep(.02,.2,base.r-base.b));
    swatch+=metal*gold*(.075*smoothstep(.78,.96,flash)+.44*bandStep((flash-.965)*5.));
    float rim=1.-smoothstep(.041,.31,facing);
    vec3 bounce=mix(vec3(.068,.073,.114),vec3(.219,.164,.128),smoothstep(-.48,.41,N.y));
    swatch+=bounce*rim*(.26+.74*mid)*(.59+.41*sheen);
    swatch*=.63+.37*smoothstep(.03,.15,facing);
    return swatch;
  }
`
export const studioKey = /* glsl */ `
  varying vec3 actorKey;
  varying vec3 actorTint;
  ${portraitLighting}
`
export function lightPilot(shader) {
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      /*glsl*/ `
    #include <common>
    attribute float complexion;
    varying float skinPigment;
    ${studioKey}
  `,
    )
    .replace(
      '#include <begin_vertex>',
      /*glsl*/ `
    #include <begin_vertex>
    portraitLight(actorKey,actorTint);
    skinPigment=complexion;
  `,
    )
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      /*glsl*/ `
    #include <common>
    varying float skinPigment;
    ${lightResponse}
  `,
    )
    .replace(
      '#include <opaque_fragment>',
      /*glsl*/ `
    vec3 normalWorld=inverseTransformDirection(normal,viewMatrix);
    vec3 eyeWorld=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
    float direct=dot(normalWorld,actorKey);
    float facing=clamp(dot(normalWorld,eyeWorld),0.,1.);
    vec3 garment=textileResponse(diffuseColor.rgb,normalWorld,eyeWorld,direct,facing,metalnessFactor*2.);
    vec3 wash=mix(garment,skinResponse(diffuseColor.rgb,direct,facing),skinPigment);
    float bounce=.11-.06*skinPigment;
    outgoingLight=mix(wash*actorTint,clamp(outgoingLight,vec3(0.),diffuseColor.rgb*1.7),bounce);
    #include <opaque_fragment>`,
    )
}
