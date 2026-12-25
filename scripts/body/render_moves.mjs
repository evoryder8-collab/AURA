/**
 * Writes the still pictures of every measured movement to public/body/<figure>/move/, one every STILL_STEP degrees.
 * A movement card shows the nearest one when the live figure cannot be drawn.
 *
 *   node scripts/body/render_moves.mjs http://127.0.0.1:5173/     (a running `npm run dev`)
 */
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = process.argv[2]
if (!origin) throw new Error('Usage: node scripts/body/render_moves.mjs <dev server url>')

const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] })
const page = await browser.newPage()
page.on('pageerror', (error) => console.error(error.message))
await page.route('**/__figure', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }))
await page.goto(new URL('__figure', origin).href)

for (const figure of ['female', 'male']) {
  const pictures = await page.evaluate(async (figure) => {
    const [{ createMover }, { STILL_FRAME, STILL_SCALE, STILL_STEP, movementStill }, { LIMITS }] = await Promise.all([
      import('/src/features/body/mover.ts'),
      import('/src/features/body/stills.ts'),
      import('/src/features/body/pose.ts'),
    ])
    const mover = await createMover(figure, () => {})
    const out = {}
    for (const [movement, frame] of Object.entries(STILL_FRAME)) {
      for (const side of movement === 'trunk_flexion' ? ['centre'] : ['left', 'right']) {
        for (let degrees = 0; degrees <= LIMITS[movement]; degrees += STILL_STEP) {
          const { src, ...window } = movementStill(figure, movement, side, degrees)
          const canvas = document.createElement('canvas')
          canvas.width = Math.round((frame.right - frame.left) * STILL_SCALE)
          canvas.height = Math.round((frame.top - frame.bottom) * STILL_SCALE)
          const context = canvas.getContext('2d')
          mover.draw(context, { movement, side, degrees, window })
          const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
          const solid = (x, y) => data[(y * canvas.width + x) * 4 + 3] > 8
          const cut = [
            ...Array.from({ length: canvas.width }, (_, x) => solid(x, 0)),
            ...Array.from({ length: Math.round(canvas.height * 0.7) }, (_, y) => solid(0, y) || solid(canvas.width - 1, y)),
          ].some(Boolean)
          if (cut) throw new Error(`${src} does not fit its frame`)
          out[src.slice(src.lastIndexOf('/') + 1)] = canvas.toDataURL('image/webp', 0.86)
        }
      }
    }
    mover.release()
    return out
  }, figure)
  const folder = new URL(`../../public/body/${figure}/move/`, import.meta.url)
  await rm(folder, { recursive: true, force: true })
  await mkdir(folder, { recursive: true })
  let bytes = 0
  for (const [name, url] of Object.entries(pictures)) {
    const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
    bytes += data.length
    await writeFile(new URL(name, folder), data)
  }
  console.log(`${figure}: ${Object.keys(pictures).length} pictures, ${bytes.toLocaleString('en')} bytes`)
}
await browser.close()
