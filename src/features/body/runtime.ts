import { Group, Mesh, OrthographicCamera, Raycaster, Scene, Vector2, Vector3 } from 'three'
import type { BodyFigure, TableRotation } from '@/domain/care'
import { BODY_ANCHORS, anchorFor, anchorVisible, nearestAnchor, type BodyAnchor, type FigureFace, type Vec3 } from './anchors'
import { painRamp } from '@/components/ui/pain'
import { placeFigure, type Room } from './projection'
import { acquireGpu } from './gpu'
import { MAX_SPOTS, easeHeat, heatIntensity, heatRadius, type HeatMarker, type HeatSpot } from './heat'
import { loadBodyModel } from './model'
import { createSkin } from './skin'

export type BodyRuntime = {
  /** False while the browser has taken the graphics away: nothing would be drawn. */
  available: () => boolean
  update: (state: BodyState) => void
  dispose: () => void
}

export type BodyState = { face: FigureFace; rotation: TableRotation; markers: readonly HeatMarker[] }

const TURN_MS = 720
const RIPPLE_MS = 900
/** One slow breath of the warm areas, drawn at a low frame rate: the change per frame is far below what the eye can count. */
const BREATH_MS = 6200
const BREATH_FRAME_MS = 80
const MAX_DRAG = 0.95

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/** Smallest signed angle from `from` to `to`. */
const angleDelta = (from: number, to: number) => {
  let delta = (to - from) % (Math.PI * 2)
  if (delta > Math.PI) delta -= Math.PI * 2
  if (delta < -Math.PI) delta += Math.PI * 2
  return delta
}

export async function createBodyRuntime(
  canvas: HTMLCanvasElement,
  options: {
    figure: BodyFigure
    room: Room
    /** A mouse may turn the figure a little and let go; never where the figure must match the real table. */
    draggable: boolean
    pickable: () => boolean
    onPick: (anchor: BodyAnchor) => void
    /** True while the figure is on its way to another position: labels have nothing to point at yet. */
    onTurning: (turning: boolean) => void
    /** The graphics context went away or came back. */
    onContext: (available: boolean) => void
  },
): Promise<BodyRuntime> {
  const host = canvas.parentElement
  const target = canvas.getContext('2d')
  if (!host || !target) throw new Error('No canvas to draw on')
  let redraw = () => {}
  const gpu = acquireGpu({
    lost: () => options.onContext(false),
    restored: () => {
      options.onContext(true)
      redraw()
    },
  })
  const { figure } = options
  const model = await loadBodyModel(figure).catch((error: unknown) => {
    gpu.release()
    throw error
  })
  const { material, uniforms } = createSkin(model)
  const mesh = new Mesh(model.geometry, material)
  mesh.position.copy(model.centre).negate()
  const turn = new Group() // face up / face down: rotation about the body's long axis
  turn.add(mesh)
  const table = new Group() // in-plane rotation: head towards the head of the real table
  table.add(turn)
  const scene = new Scene()
  scene.add(table)
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
  camera.position.z = 6

  let state: BodyState = { face: 'front', rotation: 0, markers: [] }
  let started = false
  let width = 0
  let height = 0
  let tableAngle = 0
  let turnAngle = 0
  /** Pixels per metre, and how far the figure's middle stands from the stage's, in pixels. */
  let view = { scale: 1, x: 0, y: 0 }
  let turning: { start: number; table: number; turn: number; view: typeof view } | null = null
  let drag = 0
  let dragFrom: number | null = null
  const spots: HeatSpot[] = []
  let warming = false
  let ripple = -1
  let hoverWanted: BodyAnchor | null = null
  let last = 0
  let frame = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let onScreen = true

  const limbs = new Map<BodyAnchor, readonly [number, number]>()
  const limbOf = (anchor: BodyAnchor) => {
    const known = limbs.get(anchor) ?? model.limbAt(anchor.position)
    limbs.set(anchor, known)
    return known
  }

  const wake = () => {
    if (frame) return
    clearTimeout(timer)
    frame = requestAnimationFrame(tick)
  }
  redraw = wake

  const size = { width: model.size.x, height: model.size.y }
  const wantedView = () => {
    const { scale, centre } = placeFigure(size, { width, height }, state.rotation, options.room)
    return { scale, x: centre.x - width / 2, y: centre.y - height / 2 }
  }
  const wantedTable = () => (-state.rotation * Math.PI) / 180
  const wantedTurn = () => (state.face === 'back' ? Math.PI : 0)

  function advance(now: number, elapsed: number): boolean {
    let moving = false
    if (turning) {
      const t = Math.min(1, (now - turning.start) / TURN_MS)
      const eased = easeInOut(t)
      tableAngle = turning.table + angleDelta(turning.table, wantedTable()) * eased
      turnAngle = turning.turn + angleDelta(turning.turn, wantedTurn()) * eased
      const [from, to] = [turning.view, wantedView()]
      view = { scale: from.scale + (to.scale - from.scale) * eased, x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased }
      moving = true
      if (t === 1) {
        turning = null
        options.onTurning(false)
      }
    } else {
      view = wantedView()
    }
    if (dragFrom === null && drag !== 0) {
      drag *= Math.exp(-elapsed / 110)
      moving = true
      if (Math.abs(drag) < 0.002) {
        drag = 0
        options.onTurning(false)
      }
    }
    if (warming) {
      warming = easeHeat(spots, state.markers, elapsed)
      moving ||= warming
    }
    if (ripple >= 0) {
      ripple = ripple + elapsed / RIPPLE_MS
      if (ripple >= 1) ripple = -1
      moving = true
    }
    uniforms.uRipple.value.w = ripple
    const hover = uniforms.uHover.value
    const k = 1 - Math.exp(-elapsed / 90)
    if (hoverWanted) {
      const [x, y, z] = hoverWanted.position
      const [nx, ny, nz] = hoverWanted.normal
      const glide = hover.w < 0.05 ? 1 : k
      const before = hover.x + hover.y + hover.z
      hover.set(hover.x + (x - hover.x) * glide, hover.y + (y - hover.y) * glide, hover.z + (z - hover.z) * glide, hover.w + (1 - hover.w) * k)
      const normal = uniforms.uHoverNormal.value
      normal.set(normal.x + (nx - normal.x) * glide, normal.y + (ny - normal.y) * glide, normal.z + (nz - normal.z) * glide)
      if (hover.w < 0.99 || Math.abs(hover.x + hover.y + hover.z - before) > 1e-4) moving = true
    } else if (hover.w > 0) {
      hover.w = hover.w < 0.01 ? 0 : hover.w * (1 - k)
      moving = true
    }
    return moving
  }

  function light(now: number) {
    const shown = spots.slice(0, MAX_SPOTS)
    uniforms.uCount.value = shown.length
    shown.forEach((spot, index) => {
      const anchor = anchorFor(figure, spot.area)
      if (!anchor) return
      const radius = heatRadius(spot.pain)
      uniforms.uSpot.value[index]?.set(...anchor.position, radius)
      uniforms.uSpotNormal.value[index]?.set(...anchor.normal, heatIntensity(spot.pain) * spot.strength * (1 - 0.3 * spot.muted) * (1 + 0.25 * spot.selected))
      uniforms.uSpotLimb.value[index]?.set(...limbOf(anchor), spot.selected, spot.muted)
      uniforms.uSpotColor.value[index]?.set(painRamp(spot.pain))
    })
    uniforms.uBreath.value = breathing() ? Math.sin((now / BREATH_MS) * Math.PI * 2) : 0
  }

  const breathing = () => spots.length > 0 && !reducedMotion()

  function draw() {
    if (!target || width < 2 || height < 2) return
    camera.left = (-width / 2 - view.x) / view.scale
    camera.right = (width / 2 - view.x) / view.scale
    camera.top = (height / 2 + view.y) / view.scale
    camera.bottom = (-height / 2 + view.y) / view.scale
    camera.updateProjectionMatrix()
    table.rotation.z = tableAngle
    turn.rotation.y = turnAngle + drag
    uniforms.uTurn.value.set(Math.cos(turn.rotation.y), 0, Math.sin(turn.rotation.y), 0, 1, 0, -Math.sin(turn.rotation.y), 0, Math.cos(turn.rotation.y))
    // Two samples per screen pixel at least, on top of MSAA: edges stay smooth on a plain 1x monitor too.
    gpu.draw(scene, camera, target, Math.max(1, 2 / (canvas.width / width)))
  }

  function tick(now: number) {
    frame = 0
    const elapsed = Math.min(64, Math.max(0, now - last))
    last = now
    const moving = advance(now, elapsed)
    light(now)
    draw()
    if (moving) wake()
    else if (breathing() && onScreen && !document.hidden) timer = setTimeout(wake, BREATH_FRAME_MS)
  }

  const resize = () => {
    const rect = host.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) return
    width = rect.width
    height = rect.height
    const ratio = Math.min(window.devicePixelRatio || 1, 2.5)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    // Drawn in the same task as the resize, so the stage never blinks.
    view = wantedView()
    light(last)
    draw()
    wake()
  }
  const resizing = new ResizeObserver(resize)
  resizing.observe(host)
  const seeing = new IntersectionObserver(([entry]) => {
    onScreen = entry?.isIntersecting ?? true
    if (onScreen) wake()
  })
  seeing.observe(host)
  document.addEventListener('visibilitychange', wake)

  const raycaster = new Raycaster()
  /** The spot on the figure under the pointer, or null beside it. */
  const touch = (event: PointerEvent): Vec3 | null => {
    const rect = canvas.getBoundingClientRect()
    scene.updateMatrixWorld(true)
    raycaster.setFromCamera(
      new Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2),
      camera,
    )
    const hit = raycaster.intersectObject(mesh, false)[0]
    if (!hit) return null
    const local = mesh.worldToLocal(hit.point.clone())
    return [local.x, local.y, local.z]
  }

  /** A near miss on a small figure still counts: the closest visible area within a fingertip. */
  const nearMiss = (event: PointerEvent): BodyAnchor | undefined => {
    const rect = canvas.getBoundingClientRect()
    let best: BodyAnchor | undefined
    let nearest = 30
    for (const anchor of BODY_ANCHORS[figure]) {
      if (!anchorVisible(anchor, state.face)) continue
      const point = new Vector3(...anchor.position).applyMatrix4(mesh.matrixWorld).project(camera)
      const distance = Math.hypot(
        ((point.x + 1) / 2) * rect.width - (event.clientX - rect.left),
        ((1 - point.y) / 2) * rect.height - (event.clientY - rect.top),
      )
      if (distance < nearest) {
        nearest = distance
        best = anchor
      }
    }
    return best
  }

  let down: { x: number; y: number } | null = null
  let looking = 0
  const onDown = (event: PointerEvent) => {
    down = { x: event.clientX, y: event.clientY }
  }
  const onMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    if (down && options.draggable && event.buttons === 1) {
      const across = event.clientX - down.x
      if (dragFrom === null && Math.abs(across) > 8) {
        dragFrom = drag
        canvas.setPointerCapture(event.pointerId)
        hoverWanted = null
        options.onTurning(true)
      }
      if (dragFrom !== null) {
        // Resistance grows with the turn, like something held by a spring.
        drag = MAX_DRAG * Math.tanh((dragFrom + across * 0.0062) / MAX_DRAG)
        wake()
      }
      return
    }
    if (!options.pickable() || looking) return
    looking = requestAnimationFrame(() => {
      looking = 0
      if (dragFrom !== null || turning) return
      const point = touch(event)
      hoverWanted = (point ? nearestAnchor(figure, point, state.face) : nearMiss(event)) ?? null
      canvas.style.cursor = hoverWanted ? 'pointer' : ''
      wake()
    })
  }
  const release = () => {
    down = null
    if (dragFrom === null) return
    dragFrom = null
    if (reducedMotion()) {
      drag = 0
      options.onTurning(false)
    }
    wake()
  }
  const onUp = (event: PointerEvent) => {
    const start = down
    const dragged = dragFrom !== null
    release()
    if (!start || dragged || !options.pickable() || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) return
    const point = touch(event)
    const anchor = point ? nearestAnchor(figure, point, state.face) : nearMiss(event)
    if (!anchor) return
    if (!reducedMotion()) {
      uniforms.uRipple.value.set(...(point ?? anchor.position), 0)
      ripple = 0
      last = performance.now()
    }
    wake()
    options.onPick(anchor)
  }
  const onLeave = () => {
    hoverWanted = null
    wake()
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', release)
  canvas.addEventListener('pointerleave', onLeave)
  resize()

  return {
    available: gpu.available,
    update(next) {
      const moved = next.face !== state.face || next.rotation !== state.rotation
      state = next
      // The first state is where the figure starts, not somewhere it travels to.
      const still = !started || reducedMotion()
      started = true
      if (moved && !still) {
        turning = { start: performance.now(), table: tableAngle, turn: turnAngle, view }
        options.onTurning(true)
      } else if (moved) {
        turning = null
        tableAngle = wantedTable()
        turnAngle = wantedTurn()
      }
      warming = easeHeat(spots, state.markers, still ? Infinity : 0) || !still
      // Mid-flight the clock runs on, so markers that change every frame keep easing.
      if (!frame) last = performance.now()
      wake()
    },
    dispose() {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(looking)
      clearTimeout(timer)
      resizing.disconnect()
      seeing.disconnect()
      document.removeEventListener('visibilitychange', wake)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', release)
      canvas.removeEventListener('pointerleave', onLeave)
      material.dispose()
      gpu.release()
    },
  }
}
