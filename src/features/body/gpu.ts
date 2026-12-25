import { WebGLRenderer, type Camera, type Scene } from 'three'
import { isSoftwareRenderer } from '@/lib/webgl/renderer'

/**
 * One WebGL renderer for every body on the page. Each stage asks for a picture and gets it copied onto its own
 * 2D canvas, so several figures share one context, one compiled shader and one copy of the textures.
 */
export type SharedGpu = {
  /** False while the browser has taken the graphics away; the watcher hears when they return. */
  available: () => boolean
  /** Draws `scene` at the canvas's pixel size, supersampled by `scale`. */
  draw: (scene: Scene, camera: Camera, target: CanvasRenderingContext2D, scale: number) => void
  release: () => void
}

type Watcher = { lost: () => void; restored: () => void }

/** Leaving one screen and entering the next should not rebuild everything. */
const KEEP_MS = 20_000

let renderer: WebGLRenderer | null = null
let closing: ReturnType<typeof setTimeout> | undefined
const watchers = new Set<Watcher>()

function close() {
  renderer?.dispose()
  renderer?.forceContextLoss()
  renderer = null
}

function open(): WebGLRenderer {
  const canvas = document.createElement('canvas')
  const created = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  if (isSoftwareRenderer(created.getContext())) {
    // No usable GPU: the pictures of the same figure are shown instead (see BodyStage).
    created.dispose()
    created.forceContextLoss()
    throw new Error('Software WebGL renderer')
  }
  created.setPixelRatio(1)
  created.setClearColor(0x000000, 0)
  created.setScissorTest(true)
  // three.js rebuilds its own state on restore; the stages show their still pictures meanwhile.
  canvas.addEventListener('webglcontextlost', () => {
    if (renderer === created) for (const watcher of watchers) watcher.lost()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    if (renderer === created) for (const watcher of watchers) watcher.restored()
  })
  return created
}

export function acquireGpu(watcher: Watcher): SharedGpu {
  clearTimeout(closing)
  renderer ??= open()
  const gpu = renderer
  watchers.add(watcher)
  const available = () => !gpu.getContext().isContextLost()
  return {
    available,
    draw(scene, camera, target, scale) {
      if (!available()) return
      const { width, height } = target.canvas
      const limit = gpu.capabilities.maxTextureSize
      const fit = Math.min(scale, limit / width, limit / height)
      const w = Math.round(width * fit)
      const h = Math.round(height * fit)
      const surface = gpu.domElement
      if (surface.width < w || surface.height < h) gpu.setSize(Math.max(surface.width, w), Math.max(surface.height, h), false)
      gpu.setViewport(0, 0, w, h)
      gpu.setScissor(0, 0, w, h)
      gpu.clear()
      gpu.render(scene, camera)
      target.clearRect(0, 0, width, height)
      target.imageSmoothingQuality = 'high'
      target.drawImage(surface, 0, surface.height - h, w, h, 0, 0, width, height)
    },
    release() {
      if (!watchers.delete(watcher) || watchers.size) return
      closing = setTimeout(close, KEEP_MS)
    },
  }
}
