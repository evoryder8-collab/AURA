import { expect, test } from '@playwright/test'
import { DAY_SEVEN, IDS, freshDemo, signInAs } from './helpers'

test('a session timer started by mistake is reset after a confirmation, and the reset is on the activity log', async ({ page }) => {
  await freshDemo(page)
  await signInAs(page, 'therapist', IDS.pratana, '/therapist/session/appointment-noa-today')
  await expect(page.getByRole('timer')).toHaveText('90:00')
  await expect(page.getByRole('button', { name: 'Reset timer' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Start session' }).click()
  await page.getByRole('button', { name: '+10 min' }).click()
  await expect(page.getByRole('timer')).toHaveText(/^(80:00|79:5\d)$/)

  // Backing out of the question keeps the session running.
  await page.getByRole('button', { name: 'Reset timer' }).click()
  const dialog = page.getByRole('dialog', { name: 'Are you sure you want to reset the timer?' })
  await expect(dialog).toContainText('recorded in the practice activity log')
  await dialog.getByRole('button', { name: 'Keep going' }).click()
  await expect(page.getByText('Remaining', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Reset timer' }).click()
  await dialog.getByRole('button', { name: 'Yes, reset the timer' }).click()
  await expect(page.getByRole('timer')).toHaveText('90:00')
  await expect(page.getByRole('button', { name: 'Start session' })).toBeVisible()

  // The reset survives a reload and is listed with who did it.
  await page.goto('/AURA/#/therapist/settings')
  await page.reload()
  const log = page.getByRole('region', { name: 'Activity log' })
  await expect(log).toContainText('Pratana Halstrick reset a session timer')
  await expect(log).toContainText('Noa Lindqvist')
  await expect(log).toContainText(/10\s+minutes on the clock/)
})

test('a timer left running for a week is corrected before any of it reaches the client', async ({ page }) => {
  const visit = 'appointment-noa-today'
  await freshDemo(page)
  await signInAs(page, 'therapist', IDS.pratana, `/therapist/session/${visit}`)
  await page.getByRole('button', { name: 'Start session' }).click()
  await expect(page.getByText('Remaining', { exact: true })).toBeVisible()

  // Nobody presses Finish. The tablet is picked up a week later.
  await page.clock.setSystemTime(new Date(DAY_SEVEN.getTime() + 7 * 24 * 3_600_000))
  await page.reload()
  await expect(page.getByText('Timer left running', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByRole('dialog')).toContainText('This timer was left running')
  await page.getByRole('button', { name: 'Finish and review time' }).click()

  // Nothing can be confirmed, and the client is shown no length, until the real end time is set.
  const warning = page.getByRole('region', { name: 'This timer was left running' })
  await expect(warning).toContainText(/It ran for 7\s+days/)
  await expect(page.getByRole('button', { name: /^Confirm \d/ })).toHaveCount(0)
  await signInAs(page, 'client', 'demo-client-noa', '/client/visits')
  const past = page.getByRole('region', { name: 'Past visits' })
  await expect(past).toBeVisible()
  await expect(past).not.toContainText('10080')
  // Only what was booked, and no minutes on top.
  await expect(past.getByRole('listitem').first()).toContainText('Booked 90 minutes with Pratana')
  await expect(past.getByRole('listitem').first()).not.toContainText('+')

  // The session started at 08:30 and really ended at 10:05: 95 minutes on a 90-minute booking.
  await signInAs(page, 'therapist', IDS.pratana, `/therapist/session/${visit}/finish`)
  await page.getByLabel('Session ended at').fill('10:05')
  await page.getByRole('button', { name: 'Set end time' }).click()
  const times = page.getByRole('region', { name: 'Session time' })
  await expect(times).toContainText(/Actual\s*95/)
  await expect(times).toContainText(/Extra\s*5/)
  await page.getByRole('button', { name: /Confirm 5/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'confirmed for Noa' })).toBeVisible()

  // Noa sees the corrected visit and five free minutes; the owner sees who corrected it.
  await signInAs(page, 'client', 'demo-client-noa', '/client/visits')
  await expect(past.getByRole('listitem').first()).toContainText('95 minutes with Pratana+5 min')
  await expect(past).not.toContainText('10080')
  await signInAs(page, 'therapist', IDS.pratana, '/therapist/settings')
  const log = page.getByRole('region', { name: 'Activity log' })
  await expect(log).toContainText('Pratana Halstrick corrected a session’s end time')
  await expect(log).toContainText(/timer showed 7\s+days, corrected to 95\s+minutes/)
})
