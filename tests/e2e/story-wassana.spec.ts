import { expect, test } from '@playwright/test'
import { DAY_SEVEN, IDS, dotOffset, freshDemo, signInAs } from './helpers'

test('a day-seven update reaches Wassana before day eight; arrival adds the calf; sides survive the flip', async ({ page }) => {
  await freshDemo(page)

  // Day seven, at home: Mira logs her left shoulder.
  await signInAs(page, 'client', IDS.mira, '/client/home')
  await expect(page.getByRole('heading', { level: 1, name: /, Mira$/ })).toBeVisible()
  await page.locator('.log-prompt').getByRole('button', { name: 'Log how I feel' }).click()
  await page.getByRole('button', { name: 'Choose from a list' }).click()
  await page.getByRole('button', { name: 'Shoulder', exact: true }).click()
  const shoulder = page.locator('article', { has: page.getByRole('heading', { name: 'Left shoulder' }) })
  await shoulder.getByRole('radio', { name: '7 out of 10' }).click()
  await page.getByLabel(/Anything to add/).fill('Turning to look behind the car still hurts.')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.log__saved')).toContainText('Wassana will see this before your visit tomorrow at 10:00.')

  // Wassana sees others today; the dated update waits for her in her client list and on Mira's page.
  await signInAs(page, 'therapist', IDS.wassana, '/therapist/clients')
  const row = page.getByRole('link', { name: /Mira Ellison/ })
  await expect(row).toContainText(/Tomorrow\s+10:00.*with you/)
  await expect(row).toContainText('Left shoulder')
  await expect(row).toContainText('7 out of 10')
  await row.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Mira Ellison' })).toBeVisible()
  const latest = page.getByRole('main')
  await expect(latest).toContainText('today at 08:30')
  await expect(latest).toContainText('Turning to look behind the car still hurts.')

  // Day eight, at the practice: the update now reads "Yesterday".
  await page.clock.setSystemTime(new Date(DAY_SEVEN.getTime() + 25 * 3_600_000 + 20 * 60_000))
  await signInAs(page, 'therapist', IDS.wassana, '/therapist/today')
  const next = page.locator('.next')
  await expect(next).toContainText('Mira Ellison')
  await expect(next).toContainText('Left shoulder')
  await expect(next).toContainText('7 out of 10')
  await expect(next).toContainText('yesterday at 08:30')
  await expect(next).toContainText('Turning to look behind the car still hurts.')
  await page.getByRole('link', { name: 'Begin arrival' }).click()
  await expect(page.getByText('Please hand this screen to Mira')).toBeVisible()
  const card = page.locator('article', { has: page.getByRole('heading', { name: 'Left shoulder' }) })
  await expect(card).toContainText(/yesterday\sat\s08:30/)
  await card.getByRole('button', { name: /Still accurate/ }).click()
  await page.getByText('Choose from a list instead').click()
  await page.getByRole('combobox', { name: 'Area' }).selectOption('calf')
  await page.getByRole('group', { name: 'Side' }).getByRole('button', { name: 'Right' }).click()
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  const calf = page.locator('article', { has: page.getByRole('heading', { name: 'Right calf' }) })
  await calf.getByRole('radio', { name: '3 out of 10' }).click()
  await page.getByRole('button', { name: 'I’m ready' }).click()
  await page.evaluate(() => localStorage.setItem('aura-table-orientation-v1', '0'))
  await page.getByRole('button', { name: 'Open Session Mode' }).click()

  // Session Mode: both regions with their own scores and sides.
  const caption = page.locator('.body-stage figcaption')
  await expect(caption).toContainText('Left shoulder, 7 out of 10')
  await expect(page.locator('.body-label', { hasText: 'Left shoulder' })).toContainText('confirmed')
  // It opens on the side that shows the most: the calf is on the back, and the shoulder shows from both sides.
  // Face down, head at the top: the client's left is on the viewer's left, with the calf in view…
  await expect(caption).toContainText('Right calf, 3 out of 10')
  await expect(caption).not.toContainText('Right calf, 3 out of 10, on the')
  await expect.poll(() => dotOffset(page, 'shoulder:left')).toBeLessThan(0)
  await expect.poll(() => dotOffset(page, 'calf:right')).toBeGreaterThan(0)
  // …and after turning over, on the viewer's right, with the calf said to be on the back.
  await page.getByRole('button', { name: /Flip to face up/ }).click()
  await expect(caption).toContainText('Left shoulder, 7 out of 10')
  await expect(caption).toContainText('Right calf, 3 out of 10, on the back of the body')
  await expect.poll(() => dotOffset(page, 'shoulder:left')).toBeGreaterThan(0)
  await expect.poll(() => dotOffset(page, 'calf:right')).toBeLessThan(0)
})
