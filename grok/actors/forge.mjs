// Bake ornaments into their rigid bone. Every copy of a kind reuses these buffers.
import * as T from 'three'
import { bakeHand } from './hand-poses.mjs'
import { bakeDrape } from './drape.mjs'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function joint(parent, name, x = 0, y = 0, z = 0) {
  const group = new T.Group()
  group.name = name
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

export function forge({ metalness = 0.43, roughness = 0.34, illustrated = false } = {}) {
  const parts = new Map()
  const materials = {
    armor: new T.MeshStandardMaterial({
      vertexColors: true,
      metalness,
      roughness,
      side: T.DoubleSide,
    }),
    textile: new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      side: T.DoubleSide,
    }),
    light: new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  }
  if (illustrated) {
    // Keep authored colors legible under firelight. Two broad light bands
    // anchor the face planes; retain a little of the region's actual lighting.
    for (const material of [materials.armor, materials.textile]) {
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          vec3 nWorld=inverseTransformDirection(normal,viewMatrix);
          float facing=dot(nWorld,normalize(vec3(-.45,.83,.36)));
          vec3 band=mix(vec3(.54,.52,.69),vec3(.96,.91,.87),smoothstep(-.18,-.06,facing));
          band*=mix(.90,1.04,smoothstep(-.65,.60,facing));
          band+=vec3(.10,.09,.06)*smoothstep(.52,.63,facing);
          outgoingLight = mix(diffuseColor.rgb*band,clamp(outgoingLight,vec3(0.),diffuseColor.rgb*1.8),.18);
          // Retain a narrow metal glint at grazing angles in the illustrated lighting.
          vec3 halfLight=normalize(normalize(vec3(-.45,.83,.36))+inverseTransformDirection(normalize(vViewPosition),viewMatrix));
          float glint=smoothstep(.90,.98,dot(nWorld,halfLight));
          outgoingLight+=metalnessFactor*glint*vec3(.39,.32,.23);
          // A restrained silhouette light separates dark cloth from hair.
          float rim=1.-abs(dot(normalize(normal),normalize(vViewPosition)));
          vec3 edge=mix(vec3(.07,.09,.15),vec3(.21,.145,.092),smoothstep(-.55,.45,nWorld.y));
          outgoingLight+=edge*rim*rim*(.35+.65*smoothstep(.16,.78,rim));
          outgoingLight*=.95+.12*smoothstep(-.45,.34,nWorld.x);
          #include <opaque_fragment>`,
        )
      }
    }
  }
  const matrix = new T.Matrix4()
  function add(parent, geometry, color, pos, size, orientation, lit = false) {
    const quat = orientation?.isQuaternion
      ? orientation
      : new T.Quaternion().setFromEuler(new T.Euler(...(orientation || [0, 0, 0])))
    matrix.compose(new T.Vector3(...pos), quat, new T.Vector3(...size))
    geometry.applyMatrix4(matrix)
    // Wrist batches contain only parametric shells. Preserve their shared
    // vertices so the second glove pose has one sample per grid point.
    const indexed = parent.name.startsWith('wrist')
    const surface = geometry.index && !indexed ? geometry.toNonIndexed() : geometry
    surface.deleteAttribute('uv')
    if (!surface.hasAttribute('normal')) surface.computeVertexNormals()
    if (!surface.hasAttribute('color')) {
      const rgb = new T.Color(color)
      const colors = new Float32Array(surface.attributes.position.count * 3)
      for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
      surface.setAttribute('color', new T.BufferAttribute(colors, 3))
    }
    if (!parts.has(parent)) parts.set(parent, { armor: [], light: [], textile: [] })
    parts.get(parent)[lit === 'textile' ? 'textile' : lit ? 'light' : 'armor'].push(surface)
    return surface
  }
  const gem = (p, c, pos, size, rotation, lit) =>
    add(p, new T.SphereGeometry(1, 8, 5), c, pos, size, rotation, lit)
  function rod(p, c, start, end, r0, r1 = r0, lit = false, sides = 6, open = false) {
    const dir = new T.Vector3(...end).sub(new T.Vector3(...start))
    const middle = new T.Vector3(...start).addScaledVector(dir, 0.5)
    const quat = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      dir.clone().normalize(),
    )
    add(
      p,
      new T.CylinderGeometry(r1, r0, dir.length(), sides, 1, open),
      c,
      middle.toArray(),
      [1, 1, 1],
      quat,
      lit,
    )
  }
  function ring(p, c, pos, radius, tube, rotation, lit = false, arc = Math.PI * 2) {
    add(p, new T.TorusGeometry(radius, tube, 4, 32, arc), c, pos, [1, 1, 1], rotation, lit)
  }
  // A ridged plate with a beveled perimeter, defined in the frontal plane.
  function plate(p, c, outline, depth, ridge, lit = false) {
    const xyz = []
    const center = outline.reduce(
      (v, [x, y]) => [v[0] + x / outline.length, v[1] + y / outline.length],
      [0, 0],
    )
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i],
        b = outline[(i + 1) % outline.length]
      xyz.push(...a, depth, ...b, depth, ...center, depth + ridge)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    add(p, geo, c, [0, 0, 0], [1, 1, 1], null, lit)
  }
  // A sampled shell carries continuous normals across the rigid bone's baked batch.
  function shell(parent, color, columns, rows, point, textile = false, fold) {
    const folded = fold && []
    const vertices = [],
      indices = [],
      colors = []
    const rgb = new T.Color()
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        vertices.push(...point(i / columns, j / rows))
        if (fold) folded.push(...fold(i / columns, j / rows))
        if (typeof color === 'function') {
          rgb.setHex(color(i / columns, j / rows))
          colors.push(rgb.r, rgb.g, rgb.b)
        }
        if (i === columns || j === rows) continue
        const a = j * (columns + 1) + i,
          b = a + columns + 1
        indices.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.setIndex(indices)
    if (colors.length) geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.computeVertexNormals()
    const surface = add(parent, geometry, color, [0, 0, 0], [1, 1, 1], null, textile ? 'textile' : false)
    if (fold) {
      const closed = new T.BufferGeometry()
      closed.setAttribute('position', new T.Float32BufferAttribute(folded, 3))
      closed.setIndex(indices)
      closed.computeVertexNormals()
      surface.userData.fold = closed
    }
    return surface
  }
  function flexShell(...args) {
    shell(...args).userData.flexible = true
  }
  function finish() {
    // Accessories are authored in convenient local frames, then flattened into their bone.
    const foldsIntoParent = (name) =>
      !name || name === 'sword' || (!illustrated && name.startsWith('grip'))
    for (const [frame, batches] of [...parts]) {
      if (!foldsIntoParent(frame.name)) continue
      const transform = new T.Matrix4()
      let bone = frame
      while (foldsIntoParent(bone.name)) {
        bone.updateMatrix()
        transform.premultiply(bone.matrix)
        bone = bone.parent
      }
      if (!parts.has(bone)) parts.set(bone, { armor: [], light: [], textile: [] })
      for (const surface of ['armor', 'light', 'textile'])
        for (const geometry of batches[surface]) {
          geometry.applyMatrix4(transform)
          parts.get(bone)[surface].push(geometry)
        }
      parts.delete(frame)
    }
    for (const [bone, batches] of parts)
      for (const [surface, geometries] of Object.entries(batches)) {
        if (!geometries.length) continue
        const merged = mergeGeometries(geometries)
        if (illustrated) bakeDrape(bone.name, merged, geometries)
        if (illustrated && bone.name.startsWith('wrist')) bakeHand(merged, geometries)
        bone.add(new T.Mesh(merged, materials[surface]))
      }
  }
  return { add, gem, rod, ring, plate, shell, flexShell, finish }
}
