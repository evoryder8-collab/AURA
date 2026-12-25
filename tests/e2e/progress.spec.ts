import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { IDS, freshDemo, signInAs } from './helpers'

const curve = (page: Page) => page.getByRole('slider', { name: /pain from 0 to 10/ })
const figure = (page: Page) => page.locator('.journey-hero figure.body-stage')

test('the figure and the curve share one phone screen, and a finger on the curve moves both', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await freshDemo(page)
  await signInAs(page, 'client', IDS.mira, '/client/progress')
  await expect(page.locator('.journey[data-phase="done"]')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.journey-hero__figure')).toBeInViewport({ ratio: 1 })
  await expect(curve(page)).toBeInViewport({ ratio: 1 })

  const rest = await curve(page).getAttribute('aria-valuetext')
  const box = (await curve(page).boundingBox())!
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2)
  await expect(curve(page)).not.toHaveAttribute('aria-valuetext', rest ?? '')
  const score = /^\d+/.exec((await curve(page).getAttribute('aria-valuetext')) ?? '')?.[0]
  await expect(figure(page)).toHaveAttribute('aria-label', new RegExp(`: ${score} out of 10`))
  await page.mouse.move(2, 2)
  await expect(curve(page)).toHaveAttribute('aria-valuetext', rest ?? '')
})

test('the journey plays again, can be stopped, and ends on today', async ({ page }) => {
  await freshDemo(page)
  await signInAs(page, 'client', IDS.mira, '/client/progress')
  await expect(page.locator('.journey[data-phase="done"]')).toBeVisible({ timeout: 20_000 })
  const rest = await curve(page).getAttribute('aria-valuetext')
  await page.getByRole('button', { name: 'Play again' }).click()
  await expect(page.locator('.journey[data-playing]')).toBeVisible()
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.locator('.journey[data-playing]')).toHaveCount(0)
  await expect(curve(page)).toHaveAttribute('aria-valuetext', rest ?? '')
})

for (const size of [
  { width: 320, height: 640 },
  { width: 1180, height: 820 },
]) {
  test(`@a11y progress with everything open, for both readers, at ${size.width}`, async ({ page }) => {
    await page.setViewportSize(size)
    await freshDemo(page)
    for (const [role, id, path] of [
      ['client', IDS.mira, '/client/progress'],
      ['therapist', IDS.wassana, `/therapist/clients/${IDS.mira}`],
    ] as const) {
      await signInAs(page, role, id, path)
      if (role === 'therapist') await page.getByRole('button', { name: 'Progress', exact: true }).click()
      await expect(page.locator('.journey[data-phase="done"]')).toBeVisible({ timeout: 20_000 })
      for (const summary of await page.locator('.progress details > summary').all()) await summary.click()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow).toBeLessThanOrEqual(1)
      const { violations } = await new AxeBuilder({ page }).include('.progress').exclude('canvas').analyze()
      expect(violations.filter((item) => item.impact === 'serious' || item.impact === 'critical').map((item) => `${role}: ${item.id} (${item.nodes.length})`)).toEqual([])
    }
  })
}
