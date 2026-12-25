/**
 * Writes the still pictures of both figures to public/body/<figure>/:
 *   front.webp, back.webp   lit by the app's own runtime, so a thumbnail is the live figure standing still
 *   front.png, back.png     the light version for printed reports
 *
 *   node scripts/body/render_views.mjs http://127.0.0.1:5173/     (a running `npm run dev`)
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const origin = process.argv[2]
if (!origin) throw new Error('Usage: node scripts/body/render_views.mjs <dev server url>')
const PICTURE_HEIGHT = 1200

const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] })
const page = await browser.newPage()
page.on('pageerror', (error) => console.error(error.message))
await page.route('**/__figure', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }))
await page.goto(new URL('__figure', origin).href)

for (const figure of ['female', 'male']) {
  const folder = new URL(`../../public/body/${figure}/`, import.meta.url)
  const views = JSON.parse(await readFile(new URL('views.json', folder), 'utf8'))
  for (const face of ['front', 'back']) {
    const pictures = await page.evaluate(
      async ({ figure, face, views, tall }) => {
        const [{ createBodyRuntime }, { printView }] = await Promise.all([
          import('/src/features/body/runtime.ts'),
          import('/scripts/body/print_view.js'),
        ])
        const margin = (tall * (1 - views.size.height / (views.front.top - views.front.bottom))) / 2
        const host = document.createElement('div')
        Object.assign(host.style, { width: `${Math.round((tall * views.width) / views.height)}px`, height: `${tall}px` })
        const canvas = document.createElement('canvas')
        host.append(canvas)
        document.body.replaceChildren(host)
        const runtime = await createBodyRuntime(canvas, {
          figure,
          room: { head: margin, foot: margin, side: 0 },
          draggable: false,
          pickable: () => false,
          onPick() {},
          onTurning() {},
          onContext() {},
        })
        runtime.update({ face, rotation: 0, markers: [] })
        await new Promise((done) => setTimeout(done, 300))
        const webp = canvas.toDataURL('image/webp', 0.92)
        runtime.dispose()
        return { webp, png: await printView(figure, face, views) }
      },
      { figure, face, views, tall: PICTURE_HEIGHT },
    )
    for (const [type, url] of Object.entries(pictures)) {
      const file = new URL(`${face}.${type}`, folder)
      const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
      await writeFile(file, data)
      console.log(fileURLToPath(file), data.length)
    }
  }
}
await browser.close()
