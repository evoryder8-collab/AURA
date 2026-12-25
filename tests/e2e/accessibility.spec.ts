import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { IDS, freshDemo, signInAs } from './helpers'

async function expectNoSeriousViolations(page: Page, name: string) {
  const results = await new AxeBuilder({ page }).exclude('canvas').analyze()
  const serious = results.violations.filter((item) => item.impact === 'serious' || item.impact === 'critical')
  expect(serious.map((item) => `${name}: ${item.id} — ${item.help} (${item.nodes.length})`)).toEqual([])
}

test('@a11y client screens have no serious axe violations', async ({ page }) => {
  await freshDemo(page)
  await expectNoSeriousViolations(page, 'entrance')
  await signInAs(page, 'client', IDS.mira, '/client/home')
  await expect(page.getByRole('heading', { level: 1, name: /, Mira$/ })).toBeVisible()
  await expectNoSeriousViolations(page, 'client home')
  for (const [hash, heading] of [
    ['/client/log', 'Where do you feel it?'],
    ['/client/progress', null],
    ['/client/visits', null],
    ['/client/me', null],
  ] as const) {
    await page.goto(`/AURA/#${hash}`)
    if (heading) await expect(page.getByRole('heading', { name: heading })).toBeVisible({ timeout: 15_000 })
    else await page.waitForLoadState('networkidle')
    await expectNoSeriousViolations(page, hash)
  }
})

test('@a11y therapist screens have no serious axe violations', async ({ page }) => {
  await freshDemo(page)
  await signInAs(page, 'therapist', IDS.wassana, '/therapist/today')
  await expect(page.locator('.next')).toBeVisible()
  await expectNoSeriousViolations(page, 'therapist today')
  for (const hash of [
    '/therapist/clients',
    `/therapist/clients/${IDS.mira}`,
    '/therapist/calendar',
    '/therapist/arrival/appointment-mira-tomorrow',
    '/therapist/session/appointment-mira-tomorrow',
    `/therapist/clients/${IDS.mira}/report`,
  ]) {
    await page.goto(`/AURA/#${hash}`)
    await page.waitForLoadState('networkidle')
    // The report preview loads lazily; check it once it is on screen, not before.
    if (hash.endsWith('/report')) await expect(page.getByRole('article', { name: 'Live preview of the report' })).toBeVisible({ timeout: 15_000 })
    await expectNoSeriousViolations(page, hash)
  }
})

test('@a11y a phone’s own layouts for clients and the report have no serious axe violations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await freshDemo(page)
  await signInAs(page, 'therapist', IDS.wassana, '/therapist/clients')
  await expect(page.getByRole('heading', { name: 'Everyone, first entry to latest' })).toBeVisible()
  await expectNoSeriousViolations(page, 'clients on a phone')
  await page.goto(`/AURA/#/therapist/clients/${IDS.mira}/report`)
  await expect(page.getByRole('article', { name: 'The top of the report' })).toBeVisible({ timeout: 15_000 })
  await expectNoSeriousViolations(page, 'report on a phone')
  await page.getByRole('button', { name: 'Read the whole report' }).click()
  await expect(page.getByRole('dialog').getByRole('article', { name: 'Live preview of the report' })).toBeVisible()
  await expectNoSeriousViolations(page, 'the whole report on a phone')
})

test('@a11y a phone’s client screens, from sign-in to the day after a visit, have no serious axe violations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await freshDemo(page)
  await page.goto('/AURA/#/login/client')
  await expect(page.getByRole('group', { name: 'Fictional demo people' })).toBeVisible()
  await expectNoSeriousViolations(page, 'sign-in')
  await page.getByRole('button', { name: 'Mira Ellison, age 34' }).click()
  await page.getByRole('button', { name: 'That’s me' }).click()
  await expect(page.getByLabel('Password')).toBeVisible()
  await expectNoSeriousViolations(page, 'sign-in details')

  await signInAs(page, 'client', IDS.mira, '/client/home')
  await expect(page.getByRole('heading', { level: 1, name: /, Mira$/ })).toBeVisible()
  await expectNoSeriousViolations(page, 'home on a phone')
  await page.goto('/AURA/#/client/visits/book')
  await page.getByRole('button', { name: /Wassana Schlaepfer/ }).click()
  await page.getByRole('button', { name: /Longer massage/ }).click()
  await expect(page.getByRole('group', { name: /Start time/ })).toBeVisible()
  await expectNoSeriousViolations(page, 'booking a time')
  await page.goto('/AURA/#/client/log')
  await page.getByRole('button', { name: 'Choose from a list' }).click()
  await expectNoSeriousViolations(page, 'the list of places')
  await page.getByRole('button', { name: 'Shoulder', exact: true }).click()
  await page.getByRole('slider').press('4')
  await expectNoSeriousViolations(page, 'a scored place')
  // Her one visit whose question was never answered.
  await page.goto('/AURA/#/client/follow-up/appointment-mira-v4')
  await page.getByRole('radio', { name: 'A little better' }).check({ force: true })
  await expectNoSeriousViolations(page, 'the day after a visit')
})

test('@a11y the log form works with the keyboard alone', async ({ page }) => {
  await freshDemo(page)
  await signInAs(page, 'client', IDS.mira, '/client/log')
  await page.getByRole('button', { name: 'Choose from a list' }).focus()
  await page.keyboard.press('Enter')
  const shoulder = page.getByRole('button', { name: 'Shoulder', exact: true })
  await shoulder.focus()
  await page.keyboard.press('Enter')
  // The list has closed; the slider takes over without another Tab.
  const scale = page.getByRole('slider', { name: 'Pain in Left shoulder, 0 to 10' })
  await expect(scale).toBeFocused()
  for (let step = 0; step < 5; step += 1) await page.keyboard.press('ArrowRight')
  await expect(scale).toHaveAttribute('aria-valuetext', '5 out of 10, moderate')
  await page.getByRole('button', { name: 'Save', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.log__saved')).toContainText('Saved to your record')
})
