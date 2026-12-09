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

for (const size of SIZES) {
  test(`a running session shows the whole body, its label and the time without one covering another · ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height })
    await freshDemo(page)
    // Noa has not been confirmed at arrival, so the "Latest report" note is on screen too.
    await signInAs(page, 'therapist', IDS.pratana, '/therapist/session/appointment-noa-today')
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
      expect(figureBox.y + figureBox.height, 'the body is cut off by its frame').toBeLessThanOrEqual(stageBox.y + stageBox.height + 1)
      expect(figureBox.height, 'the body is too small to read').toBeGreaterThanOrEqual(240)
      expect(overlap(noteBox, labelBox), 'the arrival note covers the pain label').toBe(0)
      expect(overlap(noteBox, dotBox), 'the arrival note covers the pain point').toBe(0)
      expect(overlap(timeBox, figureBox), 'the time overlaps the body').toBe(0)
      expect(overlap(startedBox, figureBox), 'the start and end times overlap the body').toBe(0)
    }).toPass({ timeout: 10_000 })

    const finish = page.getByRole('button', { name: 'Finish' })
    if (size.oneScreen) {
      await expect(finish, 'Finish needs scrolling').toBeInViewport({ ratio: 1 })
    } else {
      await finish.scrollIntoViewIfNeeded()
      await expect(finish).toBeInViewport({ ratio: 1 })
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
  })
}
