import {
  Bone,
  BufferAttribute,
  DetachedBindMode,
  Matrix4,
  MathUtils,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
} from 'three'

const { smoothstep } = MathUtils
// The belt turns a little with the chest. Its loose ends inherit the same
// heading while the hair and shoulder ribbons take the full turn.
export const waistTurn = 0.12

class Garment extends SkinnedMesh {
  // Ray tests on a selection pose or an unbound template can use the exact
  // rest positions. Three still applies the independent fabric morphs first.
  applyBoneTransform(index, point) {
    return this.skeleton?.bent ? super.applyBoneTransform(index, point) : point
  }
}

// The chest origin coincides with the pelvis in the rest pose. Once the
// pattern pieces are merged, give each the same field of weights. Layered
// bindings, hems and clasps then track the material underneath them.
export function weightCostume(chest, slim) {
  for (const patch of [...chest.children]) {
    if (!patch.isMesh) continue
    const geo = patch.geometry
    const p = geo.attributes.position
    // Short trouser fronts tuck behind the pocket. Let the long tabs
    // acquire the leg bend only as they leave that seam.
    const tucked = !slim && patch.name === 'panels'
    const joints = new Uint8Array(p.count * 4)
    const weights = new Uint8Array(joints.length)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const torso = Math.round(255 * smoothstep(y, 0.132, 0.406))
      // Anchor the belt to the pelvis. Let the lower layers ride over each
      // thigh, then ease out below the knee so the loose tips still trail.
      const fall = smoothstep(-y, -0.105, 0.011) * (1 - 0.43 * smoothstep(-y, 0.31, 0.61))
      const rear = z < -0.048
      const side = rear ? smoothstep(-z, 0.048, 0.17) : smoothstep(z, -0.048, 0.102)
      const knee = Math.round(255 * fall * side * (tucked ? smoothstep(-y, -0.02, 0.1) : 1))
      const left = Math.round(knee * smoothstep(-x, -0.072, 0.072))
      joints.set(rear ? [0, 1, 4, 5] : [0, 1, 2, 3], 4 * i)
      weights.set([torso, 255 - torso - knee, left, knee - left], 4 * i)
    }
    geo.setAttribute('skinIndex', new BufferAttribute(joints, 4))
    geo.setAttribute('skinWeight', new BufferAttribute(weights, 4, true))
    const fitted = new Garment(geo, patch.material)
    fitted.castShadow = patch.castShadow
    fitted.receiveShadow = patch.receiveShadow
    fitted.name = patch.name
    // A still-frame sphere would cull a forward hem at the edge of the view.
    // Enclose the entire sweep without reading every posed vertex per frame.
    fitted.boundingSphere = new Sphere(new Vector3(), 1.6)
    chest.remove(patch)
    chest.add(fitted)
  }
}

// One small bone palette per actor. Neither a second player's pose nor a
// simultaneous roster preview can alter the shared template's geometry.
export function bindCostume(chest, hips) {
  const bones = Array.from({ length: 6 }, () => new Bone())
  const pose = new Skeleton(bones)
  const bind = new Matrix4()
  for (const mesh of chest.children) {
    if (!mesh.isSkinnedMesh) continue
    mesh.bindMode = DetachedBindMode
    mesh.bind(pose, bind)
  }

  // Express the pelvis and leg frames relative to the moving chest. World
  // position, camera scale and formation placement never enter the palette.
  const pelvis = chest.position.clone()
  const translation = new Vector3(),
    rotation = new Quaternion(),
    unit = new Vector3(1, 1, 1)
  const anchor = bones[1].matrixWorld
  const thigh = new Matrix4()
  return {
    sample(motion) {
      // The leg solve can reach a full lift before the stride eases in.
      const weight = smoothstep(
        Math.max(motion, -hips[0].rotation.x - 0.17, -hips[1].rotation.x - 0.17),
        0,
        0.36,
      )
      if (!weight) return this.reset()
      pose.bent = true
      rotation.identity().slerp(chest.quaternion, weight)
      translation.copy(chest.position).sub(pelvis).multiplyScalar(weight)
      anchor.compose(translation, rotation, unit).invert()
      anchor.multiply(thigh.makeRotationY(chest.rotation.y * waistTurn * weight))

      for (let i = 0; i < 4; i++) {
        // Rotate the front over an advancing thigh and the back over a
        // retreating one. Each hinge sits on the cloth at the belt line.
        const hip = hips[i % 2].rotation.x
        const bend = weight * (i < 2 ? Math.min(0, hip + 0.026) : Math.max(0, hip + 0.125))
        const z = i < 2 ? 0.112 : -0.108,
          y = i < 2 ? 0.092 : 0.145
        const c = Math.cos(bend),
          s = Math.sin(bend)
        thigh.makeRotationX(bend)
        thigh.setPosition(
          (i % 2 ? 1 : -1) * 0.016 * (1 - c),
          y * (1 - c) + z * s,
          z * (1 - c) - y * s,
        )
        bones[2 + i].matrixWorld.multiplyMatrices(anchor, thigh)
      }
    },
    reset() {
      if (!pose.bent) return
      pose.bent = false
      for (const bone of bones) bone.matrixWorld.identity()
    },
    dispose() {
      pose.dispose()
    },
  }
}
