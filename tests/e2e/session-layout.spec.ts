import { expect, test, type Locator } from '@playwright/test'
import { IDS, freshDemo, signInAs } from './helpers'

const SIZES = [
  { name: 'small phone', width: 320, height: 568, oneScreen: false },
  { name: 'phone in a browser', width: 390, height: 664, oneScreen: true },
  { name: 'large phone', width: 430, height: 932, oneScreen: true },
  { name: 'tablet upright', width: 820, height: 1180, oneScreen: true },
  { name: 'tablet on its side', width: 1180, height: 820, oneScreen: true },
] as const

type Box = { x: number; y: number; width: number; height: number }

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Nothing on screen to measure')
  return box
}

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))

// Noa's lower back sits on the body's midline; Mira's left shoulder sits off it, where a label has the least room.
const VISITS = [
  { therapist: IDS.pratana, visit: 'appointment-noa-today' },
  { therapist: IDS.wassana, visit: 'appointment-mira-tomorrow' },
] as const

for (const size of SIZES) {
  test(`a running session shows the whole body, its label and the time without one covering another · ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height })
    await freshDemo(page)
    for (const { therapist, visit } of VISITS) {
      // Neither client has been confirmed at arrival, so the "Latest report" note is on screen too.
      await signInAs(page, 'therapist', therapist, `/therapist/session/${visit}`)
      await page.getByRole('button', { name: 'Start session' }).click()

      const stage = page.getByRole('region', { name: 'Pain points on the body' })
      const figure = stage.getByRole('figure')
      const label = figure.locator('.body-label').first()
      const dot = figure.locator('.body-dot').first()
      const note = page.getByRole('note')
      await expect(label).toBeVisible({ timeout: 20_000 })
      await expect(note).toContainText('Not yet confirmed at arrival')

      await expect(async () => {
        const [stageBox, figureBox, labelBox, dotBox, noteBox, timeBox, startedBox] = await Promise.all([
          boxOf(stage),
          boxOf(figure),
          boxOf(label),
          boxOf(dot),
          boxOf(note),
          boxOf(page.getByRole('timer')),
          boxOf(page.getByText(/^Started /)),
        ])
        // The body is drawn into the figure; a figure taller than its frame is a body cut off at the knees.
        expect(figureBox.y + figureBox.height, `${visit}: the body is cut off by its frame`).toBeLessThanOrEqual(stageBox.y + stageBox.height + 1)
        expect(figureBox.height, `${visit}: the body is too small to read`).toBeGreaterThanOrEqual(240)
        expect(overlap(labelBox, dotBox), `${visit}: the label covers its own pain point`).toBe(0)
        for (const letter of await figure.locator('.body-stage__sides span').all()) {
          expect(overlap(labelBox, await boxOf(letter)), `${visit}: the label covers the L or R that marks the client's side`).toBe(0)
        }
        expect(overlap(noteBox, labelBox), `${visit}: the arrival note covers the pain label`).toBe(0)
        expect(overlap(noteBox, dotBox), `${visit}: the arrival note covers the pain point`).toBe(0)
        expect(overlap(timeBox, figureBox), `${visit}: the time overlaps the body`).toBe(0)
        expect(overlap(startedBox, figureBox), `${visit}: the start and end times overlap the body`).toBe(0)
      }).toPass({ timeout: 10_000 })

      const finish = page.getByRole('button', { name: 'Finish' })
      if (size.oneScreen) {
        await expect(finish, `${visit}: Finish needs scrolling`).toBeInViewport({ ratio: 1 })
      } else {
        await finish.scrollIntoViewIfNeeded()
        // After a scroll the page can rest a fraction of a pixel off, so "all of it" is 99%.
        await expect(finish, `${visit}: Finish cannot be reached by scrolling`).toBeInViewport({ ratio: 0.99 })
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
    }
  })
}

test('a visit that cannot be opened says so in the middle of the screen, clear of the test-build banner', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await freshDemo(page)
  await signInAs(page, 'therapist', IDS.wassana, '/therapist/session/appointment-noa-today')
  const message = await boxOf(page.getByText('This session isn’t available to you.'))
  const middle = message.y + message.height / 2
  expect(middle).toBeGreaterThan(844 / 3)
  expect(middle).toBeLessThan((844 * 2) / 3)
})

