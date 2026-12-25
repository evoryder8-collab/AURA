import { expect, test, type Locator, type Page } from '@playwright/test'
import { DAY_SEVEN, IDS, freshDemo, signInAs } from './helpers'

const SIZES = [
  { name: 'small phone', width: 320, height: 568, oneScreen: false, body: 240 },
  { name: 'phone in a browser', width: 390, height: 664, oneScreen: true, body: 240 },
  { name: 'large phone', width: 430, height: 932, oneScreen: true, body: 240 },
  { name: 'tablet upright', width: 820, height: 1180, oneScreen: true, body: 480 },
  { name: 'tablet on its side', width: 1180, height: 820, oneScreen: true, body: 480 },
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
      // Neither client has been confirmed at arrival, so the "Not yet confirmed" note is on screen too.
      await signInAs(page, 'therapist', therapist, `/therapist/session/${visit}`)
      await page.getByRole('button', { name: 'Start session' }).click()

      const stage = page.getByRole('region', { name: 'Pain points on the body' })
      const figure = stage.getByRole('figure')
      // On a phone the area is named in the list under the body, so nothing at all lies on the figure.
      const phone = size.width <= 480
      const label = phone ? stage.getByRole('listitem', { includeHidden: true }).first() : figure.locator('.body-label').first()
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
        expect(figureBox.height, `${visit}: the body is too small to read`).toBeGreaterThanOrEqual(size.body)
        expect(overlap(labelBox, dotBox), `${visit}: the label covers its own pain point`).toBe(0)
        const letters = await Promise.all((await figure.locator('.body-stage__sides span').all()).map(boxOf))
        for (const letter of letters) {
          expect(overlap(labelBox, letter), `${visit}: the label covers the L or R that marks the client's side`).toBe(0)
        }
        if (phone) {
          expect(overlap(labelBox, figureBox), `${visit}: the label lies on the body`).toBe(0)
          expect(Math.abs((letters[0]?.y ?? 0) - (letters[1]?.y ?? 0)), `${visit}: L and R are not level`).toBeLessThanOrEqual(1)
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

for (const size of [
  { name: 'small tablet upright', width: 768, height: 1024 },
  { name: 'tablet upright', width: 820, height: 1180 },
  { name: 'tablet on its side', width: 1180, height: 820 },
]) {
  test(`with the table turned, a label stands past the client’s hand, not on it · ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height })
    await freshDemo(page)
    await page.evaluate(() => localStorage.setItem('aura-table-orientation-v1', '90'))
    await signInAs(page, 'therapist', IDS.pratana, '/therapist/session/appointment-noa-today')
    const figure = page.getByRole('region', { name: 'Pain points on the body' }).getByRole('figure')
    const label = figure.locator('.body-label').first()
    await expect(label).toBeVisible({ timeout: 20_000 })
    await expect(async () => {
      const [labelBox, picture, stage] = await Promise.all([boxOf(label), boxOf(figure.locator('.body-stage__picture')), boxOf(figure)])
      // The picture carries a narrow empty margin outside the hands, and the label may stand in it.
      const middle = picture.y + picture.height / 2
      const gap = Math.abs(labelBox.y + labelBox.height / 2 - middle) - labelBox.height / 2
      expect(gap).toBeGreaterThanOrEqual(picture.height * 0.42)
      expect(labelBox.y).toBeGreaterThanOrEqual(stage.y)
      expect(labelBox.y + labelBox.height).toBeLessThanOrEqual(stage.y + stage.height)
    }).toPass({ timeout: 10_000 })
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

/** Mira arrives with three pain points: both shoulders, level with each other, and the right calf on the back of the body. */
async function arriveWithThreePoints(page: Page) {
  await freshDemo(page)
  await page.clock.setSystemTime(new Date(DAY_SEVEN.getTime() + 25 * 3_600_000))
  await signInAs(page, 'therapist', IDS.wassana, '/therapist/arrival/appointment-mira-tomorrow')
  const card = (name: string) => page.locator('article', { has: page.getByRole('heading', { name }) })
  await card('Left shoulder').getByRole('button', { name: /Still accurate/ }).click()
  await page.getByText('Choose from a list instead').click()
  for (const [area, name, score] of [
    ['shoulder', 'Right shoulder', '6 out of 10'],
    ['calf', 'Right calf', '3 out of 10'],
  ] as const) {
    await page.getByRole('combobox', { name: 'Area' }).selectOption(area)
    await page.getByRole('group', { name: 'Side', exact: true }).getByRole('button', { name: 'Right', exact: true }).click()
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await card(name).getByRole('radio', { name: score }).click()
  }
  await page.getByRole('button', { name: 'I’m ready' }).click()
  await page.evaluate(() => localStorage.setItem('aura-table-orientation-v1', '0'))
  await page.getByRole('button', { name: 'Open Session Mode' }).click()
}

const POINTS = ['Left shoulder', 'Right shoulder', 'Right calf']

for (const size of [
  { name: 'small phone', width: 320, height: 568 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'large phone', width: 430, height: 932 },
  { name: 'tablet upright', width: 820, height: 1180 },
  { name: 'tablet on its side', width: 1180, height: 820 },
]) {
  test(`several pain points are all named, and no name covers a point or another name · ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height })
    await arriveWithThreePoints(page)
    const stage = page.getByRole('region', { name: 'Pain points on the body' })
    const figure = stage.getByRole('figure')
    await expect(figure.locator('.body-dot')).toHaveCount(POINTS.length, { timeout: 20_000 })
    for (const name of POINTS) await expect(stage.getByText(name, { exact: true }).first()).toBeVisible()
    if (size.width <= 480) {
      // No room for labels beside the body: each point carries its score, and the names are listed under it.
      await expect(figure.locator('.body-dot', { hasText: '6' })).toHaveCount(1)
      // It opens face down, where the calf is; face up, the list says which side it is on.
      const calf = stage.getByRole('listitem', { includeHidden: true }).filter({ hasText: 'Right calf' })
      await expect(calf).not.toContainText('on the back')
      await page.getByRole('button', { name: /Flip to face up/ }).click()
      await expect(calf).toContainText('on the back')
    }
    await expect(async () => {
      const dots = await Promise.all((await figure.locator('.body-dot').all()).map(boxOf))
      const labels = await Promise.all((await figure.locator('.body-label').all()).map(boxOf))
      labels.forEach((label, index) => {
        for (const dot of dots) expect(overlap(label, dot), 'a label covers a pain point').toBe(0)
        for (const other of labels.slice(index + 1)) expect(overlap(label, other), 'two labels overlap').toBe(0)
      })
    }).toPass({ timeout: 10_000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
  })
}

test('Session Mode opens at the top on a short phone, however far the previous screen was scrolled', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await freshDemo(page)
  await signInAs(page, 'therapist', IDS.pratana, '/therapist/today')
  await expect(page.getByRole('link', { name: 'Begin arrival' })).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 400))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100)
  // The same in-app move a link makes: the route changes and the page is not reloaded.
  await page.evaluate(() => {
    location.hash = '#/therapist/session/appointment-noa-today'
  })
  await expect(page.getByRole('button', { name: 'Start session' })).toBeAttached()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

