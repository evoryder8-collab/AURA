import { LinearSRGBColorSpace, Mesh, MeshStandardMaterial, Vector3, type BufferGeometry, type Texture } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { BodyFigure } from '@/domain/care'
import type { Vec3 } from './anchors'

export type BodyModel = {
  readonly geometry: BufferGeometry
  readonly normalMap: Texture
  /** R occlusion, G hair pigment, B garment seam. */
  readonly dataMap: Texture
  /** Width, height and depth, measured symmetrically about the long axis. */
  readonly size: Vector3
  readonly centre: Vector3
  /** Signed arm and leg weights of the skin at a point: how the shader keeps a hand from warming the hip beside it. */
  limbAt: (point: Vec3) => readonly [arm: number, leg: number]
}

const models = new Map<BodyFigure, Promise<BodyModel>>()

/** The figure's mesh and textures, downloaded once and shared by every stage. Only the figure asked for is fetched. */
export function loadBodyModel(figure: BodyFigure): Promise<BodyModel> {
  let loading = models.get(figure)
  if (!loading) {
    loading = fetchModel(figure)
    models.set(figure, loading)
    loading.catch(() => models.delete(figure))
  }
  return loading
}

async function fetchModel(figure: BodyFigure): Promise<BodyModel> {
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/body-${figure}.glb`)
  let mesh: Mesh | null = null
  gltf.scene.traverse((node) => {
    if (node instanceof Mesh) mesh = node
  })
  const found = mesh as Mesh | null
  const source = found?.material
  if (!found || !(source instanceof MeshStandardMaterial) || !source.normalMap || !source.aoMap) throw new Error('Incomplete body model')
  const geometry = found.geometry
  // glTF custom attributes start with an underscore; GLSL reads better without it.
  geometry.setAttribute('body', geometry.getAttribute('_body'))
  geometry.deleteAttribute('_body')
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  const box = geometry.boundingBox
  if (!box) throw new Error('Empty body model')
  for (const map of [source.normalMap, source.aoMap]) {
    map.colorSpace = LinearSRGBColorSpace
    map.anisotropy = 4
  }
  const position = geometry.getAttribute('position')
  const body = geometry.getAttribute('body')
  return {
    geometry,
    normalMap: source.normalMap,
    dataMap: source.aoMap,
    size: new Vector3(2 * Math.max(-box.min.x, box.max.x), box.max.y - box.min.y, box.max.z - box.min.z),
    centre: new Vector3(0, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2),
    limbAt([x, y, z]) {
      let best = 0
      let nearest = Infinity
      for (let i = 0; i < position.count; i += 1) {
        const distance = (position.getX(i) - x) ** 2 + (position.getY(i) - y) ** 2 + (position.getZ(i) - z) ** 2
        if (distance < nearest) {
          nearest = distance
          best = i
        }
      }
      return [body.getX(best), body.getY(best)]
    },
  }
}
