import type { BodyFigure, RomMovement } from '@/domain/care'

/**
 * What a figure needs to move, beside its web model: which joints carry each vertex, and how skin, cloth and shade settle
 * at a few angles of every movement. Written by scripts/body/rig.py as one gzipped file per figure.
 */
export type Flesh = {
  /** Vertices of the web model this file was made for. */
  readonly vertices: number
  /** Four joints and four shares (adding up to 255) per vertex. */
  readonly joints: Uint8Array
  readonly shares: Uint8Array
  /** Metres that a stored shift of 1 stands for. */
  readonly reach: number
  readonly movements: Readonly<Record<RomMovement, { readonly angles: readonly number[]; readonly settled: (index: number) => Int8Array }>>
}

type Head = {
  vertices: number
  joints: number
  /** Bytes of the web model it was made for: a rebuilt model needs a new file. */
  body: number
  reach: number
  keys: Record<RomMovement, { angles: number[]; vertices: number }>
}

/** Bytes per vertex and angle once unpacked: shift (3), shade, normal (3), spare. */
export const STRIDE = 8
const STORED = 7

export function readHead(buffer: ArrayBuffer): { head: Head; at: number } {
  const size = new DataView(buffer).getUint32(0, true)
  return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))) as Head, at: 4 + size }
}

export function readFlesh(buffer: ArrayBuffer): Flesh {
  const { head, at: start } = readHead(buffer)
  const { vertices } = head
  let at = start
  const take = (length: number) => {
    const bytes = new Uint8Array(buffer, at, length)
    at += length
    return bytes
  }
  // Similar bytes were stored next to each other, because that packs better.
  const four = () => {
    const planes = take(vertices * 4)
    return new Uint8Array(vertices * 4).map((_, i) => planes[(i % 4) * vertices + (i >> 2)] ?? 0)
  }
  const joints = four()
  const shares = four()
  const movements = Object.fromEntries(
    Object.entries(head.keys).map(([movement, { angles, vertices: count }]) => {
      const steps = take(count * 2)
      const values = take(count * STORED * angles.length)
      const settled = (index: number) => {
        const out = new Int8Array(vertices * STRIDE)
        let vertex = 0
        for (let i = 0; i < count; i += 1) {
          vertex += (steps[i] ?? 0) + (steps[count + i] ?? 0) * 256
          for (let c = 0; c < STORED; c += 1) out[vertex * STRIDE + c] = values[(index * STORED + c) * count + i] ?? 0
        }
        return out
      }
      return [movement, { angles, settled }]
    }),
  ) as unknown as Flesh['movements']
  if (at !== buffer.byteLength) throw new Error('Incomplete movement file')
  return { vertices, joints, shares, reach: head.reach, movements }
}

/** Which two settled angles surround this one, and how much of each. At rest nothing has settled. */
export function between(angles: readonly number[], degrees: number): { segment: number; shares: readonly [number, number] } {
  const first = angles[0] ?? 1
  if (degrees <= first) return { segment: 0, shares: [Math.max(0, degrees / first), 0] }
  const last = angles.length - 1
  const segment = Math.min(last - 1, angles.findLastIndex((angle) => angle < degrees))
  const from = angles[segment] ?? 0
  const share = Math.min(1, (degrees - from) / ((angles[segment + 1] ?? from) - from))
  return { segment, shares: [1 - share, share] }
}

const loads = new Map<BodyFigure, Promise<Flesh>>()

export function loadFlesh(figure: BodyFigure): Promise<Flesh> {
  const known = loads.get(figure)
  if (known) return known
  const loading = fetch(`${import.meta.env.BASE_URL}models/move-${figure}.bin`).then(async (response) => {
    if (!response.ok || !response.body) throw new Error('No movement file')
    return readFlesh(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  })
  loads.set(figure, loading)
  loading.catch(() => loads.delete(figure))
  return loading
}
