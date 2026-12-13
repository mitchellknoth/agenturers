import { BufferGeometry, MathUtils } from 'three'
import { mouthLead } from './mouth.mjs'

// Build once per head. Use the actual painted landmarks to place the muscle
// groups, preserving the different jaw lengths and lash angles of the cast.
// Only the face moves. The UVs stay registered to the sculpted surface.
export function sculptExpressions(geometry, alias) {
  const { position, uv } = geometry.attributes
  const shapes = ['focus', 'flinch', 'relief', 'speak'].map((name) => {
    const target = position.clone()
    target.name = name
    return target
  })
  const [focus, flinch, relief, speak] = shapes
  const open = alias === 'goldveil'
  const smiling = ['pathfinder', 'glasswing', 'thorn', 'augur', 'oathkeeper'].includes(alias)
  const lead = mouthLead(alias)
  const falloff = (x) => Math.exp(-x * x)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    // Rotate the lower face around the hinge behind the cheek. Include
    // the underside and the pole so they follow the tip of the chin.
    const hinge = MathUtils.smoothstep(-y, 0.048, 0.129) * MathUtils.smoothstep(z, -0.048, 0.114)
    const angle = hinge * 0.188
    // Ease the chin back, but roll the lower lip forward as the mouth
    // opens. Keep the nasal tip fixed throughout the stroke.
    const mask = MathUtils.smoothstep(z, 0.088, 0.15) * MathUtils.smoothstep(-y, 0.034, 0.056)
    const roll = mask * falloff(x / 0.042) * falloff((y + 0.091) / 0.017)
    const draw = mask * falloff((x - lead * 0.033) / 0.027) * falloff((y + 0.068) / 0.021)
    const dy = y + 0.028,
      dz = z + 0.022
    speak.setXYZ(
      i,
      x + lead * (0.002 * hinge + 0.004 * draw),
      dy * Math.cos(angle) - dz * Math.sin(angle) - 0.028 + 0.003 * draw,
      dy * Math.sin(angle) + dz * Math.cos(angle) - 0.022 + 0.007 * roll,
    )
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

  // Absolute targets let Three compute a bound for each sculpt. Include
  // the lower edge of the jaw under a simultaneous flinch below.
  geometry.morphAttributes.position = shapes
  geometry.morphAttributes.normal = shapes.map((target) => {
    const posed = new BufferGeometry().setAttribute('position', target).setIndex(geometry.index)
    posed.computeVertexNormals()
    return posed.attributes.normal
  })
  // A flinch adds up to .009 of downward travel beneath an open jaw.
  geometry.computeBoundingBox()
  geometry.boundingBox.expandByScalar(0.016)
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius += 0.016
}

// Keep reactions inside the envelope of the three emotional shapes. A hit
// interrupts a cast, while a level-up can outlast the recovery of a strike.
export function express(face, intent, shock, relief) {
  const weights = face.morphTargetInfluences
  weights[0] = intent * (1 - shock)
  weights[1] = shock
  weights[2] = relief * (1 - shock) * (1 - intent)
  weights[3] = 0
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

// Apply the acting pass after the standing pose and before fitting the
// loose hair. Preserve the head angle and handedness of each pilot.
export function perform(bone, acting) {
  const { facePaint, head, lashes } = bone
  const { smile, brow, wide, turn, nod, tilt, blink, open } = acting
  express(facePaint, Math.max(0, -brow * 0.73), Math.max(0, wide * 0.41), Math.max(0, smile * 0.79))
  // The hinge is additive. Speaking an open vowel must leave the
  // eyebrows and cheek expression intact through the entire word.
  facePaint.morphTargetInfluences[3] = open
  head.rotation.x += nod
  head.rotation.y += turn
  head.rotation.z += tilt
  bone.chest.rotation.x += nod * 0.36
  bone.chest.rotation.y += turn * 0.23
  bone.chest.rotation.z += tilt * 0.19
  // A field blink is on a random phase and could cover a directed look.
  // The next update samples the field again as soon as we leave dialogue.
  lashes.scale.y = 1 - 0.98 * blink
}
