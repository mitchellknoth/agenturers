import { BufferGeometry, MathUtils } from 'three'

// Build once per head. Use the actual painted landmarks to place the muscle
// groups, preserving the different jaw lengths and lash angles of the cast.
// Only the face moves. The UVs stay registered to the sculpted surface.
export function sculptExpressions(geometry, alias) {
  const { position, uv } = geometry.attributes
  const shapes = ['focus', 'flinch', 'relief'].map((name) => {
    const target = position.clone()
    target.name = name
    return target
  })
  const [focus, flinch, relief] = shapes
  const open = alias === 'goldveil'
  const smiling = ['pathfinder', 'glasswing', 'thorn', 'augur', 'oathkeeper'].includes(alias)
  const lead = ['pathfinder', 'marshal', 'augur', 'thorn', 'herald'].includes(alias) ? -1 : 1
  const falloff = (x) => Math.exp(-x * x)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    if (z <= 0.075) continue
    const u = uv.getX(i) - 0.5,
      a = Math.abs(u),
      v = uv.getY(i)
    const side = Math.sign(u)
    const near = side === lead ? 1 : 0.56
    const front = MathUtils.smoothstep(z, 0.075, 0.145)
    const brow = front * falloff((a - 0.225) / 0.206) * falloff((v - 0.215) / 0.082)
    const root = 1 - MathUtils.smoothstep(a, 0.125, 0.365)
    const eye = front * falloff((a - 0.255) / 0.163) * falloff((v - 0.366) / 0.086)
    const cheek = front * falloff((a - 0.332) / 0.165) * falloff((v - 0.507) / 0.136)
    const lip = front * falloff(a / 0.182) * falloff((v - 0.814) / 0.107)
    const corner = front * falloff((a - 0.145) / 0.098) * falloff((v - 0.808) / 0.085)
    const jaw = front * falloff(x / 0.087) * MathUtils.smoothstep(v, 0.77, 1.06)
    focus.setXYZ(
      i,
      x - 0.005 * side * brow * root + 0.003 * side * corner,
      y +
        (0.009 - 0.027 * root) * brow +
        0.066 * (v - 0.38) * eye +
        0.004 * cheek -
        (smiling ? 0.013 : 0.007) * corner +
        (open ? 0.195 : 0.045) * (v - 0.803) * lip,
      z + 0.003 * brow + 0.003 * cheek - 0.003 * lip + 0.003 * jaw,
    )
    flinch.setXYZ(
      i,
      x - 0.004 * side * corner,
      y +
        (0.005 + 0.013 * root) * brow * near -
        0.066 * (v - 0.355) * eye -
        0.008 * corner -
        0.008 * jaw -
        0.003 * lip,
      z + 0.004 * lip - 0.004 * jaw,
    )
    relief.setXYZ(
      i,
      x + 0.004 * side * corner,
      y +
        0.009 * brow * near +
        0.006 * cheek +
        0.046 * (v - 0.36) * eye +
        (smiling ? 0.007 : 0.012) * corner * near -
        0.002 * lip,
      z + 0.005 * cheek - 0.0025 * corner + 0.001 * lip,
    )
  }

  // Absolute shapes give the culler the union of the posed bounds. Adding
  // relative brow displacement to the underside of the chin overstates it.
  geometry.morphAttributes.position = shapes
  geometry.morphAttributes.normal = shapes.map((target) => {
    const posed = new BufferGeometry().setAttribute('position', target).setIndex(geometry.index)
    posed.computeVertexNormals()
    return posed.attributes.normal
  })
}

// Keep reactions inside the envelope of the three sculpted shapes. A hit
// interrupts a cast, while a level-up can outlast the recovery of a strike.
export function express(face, intent, shock, relief) {
  const weights = face.morphTargetInfluences
  weights[0] = intent * (1 - shock)
  weights[1] = shock
  weights[2] = relief * (1 - shock) * (1 - intent)
}

// A restrained three-quarter smile suits the portraits. Keep the same
// expression when the player changes cameras, turns or saves the portrait.
const warmth = {
  marshal: 0.51,
  ironwright: 0.17,
  pathfinder: 0.41,
  runekeeper: 0.21,
  glasswing: 0.64,
  watchtower: 0.11,
  aegis: 0.34,
  thorn: 0.33,
  astrolabe: 0.26,
  oathkeeper: 0.59,
  goldveil: 0.18,
  augur: 0.53,
  herald: 0.28,
}

export function portraitExpression(face, pilot, age) {
  express(face, 0, 0, (warmth[pilot] ?? 0.18) * (0.82 + 0.18 * Math.sin(age * 1.31)))
}
