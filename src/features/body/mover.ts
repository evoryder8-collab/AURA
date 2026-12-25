import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh, Scene, Camera as ThreeCamera } from 'three'
import type { AnatomicalSide, BodyFigure, RomMovement } from '@/domain/care'
import { cameraFor, type Camera } from './camera'
import { between, loadFlesh, STRIDE } from './flesh'
import { acquireGpu } from './gpu'
import { loadBodyModel } from './model'
import { poseBody } from './pose'
import { createSkin } from './skin'
import { turned } from './solid'

/** What part of the picture a canvas shows, in metres (see camera.ts). */
export type Window = { readonly left: number; readonly right: number; readonly bottom: number; readonly top: number }
/** A still shot is drawn at twice the size and scaled down; a moving one need not be. */
export type Shot = { readonly movement: RomMovement; readonly side: AnatomicalSide; readonly degrees: number; readonly window: Window; readonly sharp?: boolean; readonly camera?: Camera }

const JOINTS = 55
/** The first and last joint of the part that moves (see `Pose`). It stands in full light; the rest of the body settles back a little. */
const MOVING: Record<RomMovement, readonly [number, number]> = { trunk_flexion: [0, 40], neck_rotation: [9, 12], shoulder_abduction: [13, 26], shoulder_flexion: [13, 26], shoulder_external_rotation: [15, 26] }
const SETTLED = 0.74
/** Half the depth that is drawn, in metres. */
const DEPTH = 2.5

type Actor = { scene: Scene; mesh: Mesh; uniforms: ReturnType<typeof createSkin>['uniforms']; settle: (movement: RomMovement, degrees: number) => void }
const actors = new Map<BodyFigure, Promise<Actor>>()

/** One posable body per figure; it is posed and drawn within one call, so every card can use the same one. */
function actorFor(figure: BodyFigure): Promise<Actor> {
  const known = actors.get(figure)
  if (known) return known
  const making = Promise.all([loadBodyModel(figure), loadFlesh(figure)]).then(([model, flesh]) => {
    const rest = model.geometry
    if (rest.getAttribute('position').count !== flesh.vertices) throw new Error('The movement file belongs to another model')
    const { material, uniforms } = createSkin(model, JOINTS)
    uniforms.uReach.value = flesh.reach
    const skinIndex = new BufferAttribute(flesh.joints, 4)
    const skinWeight = new BufferAttribute(flesh.shares, 4, true)
    const angles = new Map<string, InterleavedBuffer>()
    const settledAt = (movement: RomMovement, index: number) => {
      const key = `${movement} ${index}`
      const buffer = angles.get(key) ?? new InterleavedBuffer(flesh.movements[movement].settled(index), STRIDE)
      angles.set(key, buffer)
      return { shift: new InterleavedBufferAttribute(buffer, 4, 0, true), normal: new InterleavedBufferAttribute(buffer, 3, 4, true) }
    }
    // The resting body is shared; every pair of neighbouring angles adds its own four attributes.
    const geometries = new Map<string, BufferGeometry>()
    const geometryFor = (movement: RomMovement, segment: number) => {
      const key = `${movement} ${segment}`
      const made = geometries.get(key)
      if (made) return made
      const geometry = new BufferGeometry().setIndex(rest.getIndex())
      for (const [name, attribute] of Object.entries(rest.attributes)) geometry.setAttribute(name, attribute)
      const [from, to] = [settledAt(movement, segment), settledAt(movement, segment + 1)]
      geometry.setAttribute('skinIndex', skinIndex).setAttribute('skinWeight', skinWeight)
      geometry.setAttribute('fromShift', from.shift).setAttribute('fromNormal', from.normal)
      geometry.setAttribute('toShift', to.shift).setAttribute('toNormal', to.normal)
      geometries.set(key, geometry)
      return geometry
    }
    const mesh = new Mesh(rest, material)
    mesh.frustumCulled = false
    const scene = new Scene()
    scene.add(mesh)
    const settle: Actor['settle'] = (movement, degrees) => {
      const { segment, shares } = between(flesh.movements[movement].angles, degrees)
      mesh.geometry = geometryFor(movement, segment)
      uniforms.uSettled.value.set(...shares)
    }
    return { scene, mesh, uniforms, settle }
  })
  actors.set(figure, making)
  making.catch(() => actors.delete(figure))
  return making
}

export type Mover = {
  /** False while the browser has taken the graphics away: nothing would be drawn. */
  available: () => boolean
  draw: (target: CanvasRenderingContext2D, shot: Shot) => void
  release: () => void
}

export async function createMover(figure: BodyFigure, onContext: (available: boolean) => void): Promise<Mover> {
  const gpu = acquireGpu({ lost: () => onContext(false), restored: () => onContext(true) })
  const { scene, mesh, uniforms, settle } = await actorFor(figure).catch((error: unknown) => {
    gpu.release()
    throw error
  })
  const camera = new ThreeCamera()
  return {
    available: gpu.available,
    draw(target, { movement, side, degrees, window, sharp = true, camera: view = cameraFor(movement, side) }) {
      const { joints } = poseBody(figure, movement, degrees)
      settle(movement, degrees)
      const rows = uniforms.uJoints.value
      joints.forEach(({ turn, shift }, joint) => turn.forEach((row, index) => rows.set([...row, shift[index] ?? 0], (joint * 3 + index) * 4)))
      const [first, last] = MOVING[movement]
      joints.forEach((_, joint) => (uniforms.uLit.value[joint] = joint >= first && joint <= last ? 1 : SETTLED))
      const [a, b, c] = view.turn
      uniforms.uTurn.value.set(...a, ...b, ...c)
      const [la, lb, lc] = view.lamps
      uniforms.uLamps.value.set(...la, ...lb, ...lc)
      mesh.scale.x = view.mirrored ? -1 : 1
      // Perspective straight from the picture's own metres, so the arc drawn over it lands exactly.
      const [mx, my, mz] = turned(view.turn, view.centre)
      const [w, h] = [2 / (window.right - window.left), 2 / (window.top - window.bottom)]
      const [cx, cy] = [(window.right + window.left) / 2, (window.top + window.bottom) / 2]
      const d = view.distance
      camera.projectionMatrix.copy(
        new Matrix4()
          .set(w, 0, (cx * w) / d, -cx * w, 0, h, (cy * h) / d, -cy * h, 0, 0, -1 / DEPTH, 0, 0, 0, -1 / d, 1)
          .multiply(new Matrix4().makeTranslation(-mx, -my, -mz)),
      )
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      gpu.draw(scene, camera, target, sharp ? 2 : 1)
    },
    release: () => gpu.release(),
  }
}
