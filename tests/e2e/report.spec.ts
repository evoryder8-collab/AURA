/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { IDS, freshDemo, signInAs } from './helpers'

const PRIVATE = 'Private working note: guarded on rotation; check the bolster height next time.'
const FOR_DOCTOR = 'Left shoulder discomfort has stayed at 5–7/10 across both therapists for six weeks.'

test('on the smallest phone the report page stays short and the whole report is one key press away', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await freshDemo(page)
  await signInAs(page, 'therapist', IDS.pratana, `/therapist/clients/${IDS.mira}/report`)
  const open = page.getByRole('button', { name: 'Read the whole report' })
  await expect(open).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(2600)
  // Asking the client comes right after it, and a range in the note never splits across two lines.
  const [reading, asking] = [await open.boundingBox(), await page.getByRole('button', { name: /ask mira to review/i }).boundingBox()]
  expect((asking?.y ?? 0) - (reading?.y ?? 0)).toBeLessThan(120)
  const range = page.getByRole('form', { name: 'Report settings' }).locator('summary').getByText('5–6/10', { exact: true })
  expect(await range.evaluate((element) => element.getClientRects().length)).toBe(1)

  await open.focus()
  await page.keyboard.press('Enter')
  const sheet = page.getByRole('dialog', { name: 'The whole report' })
  for (const part of ['Affected areas', 'Body map', 'Pain over time', 'Visits', 'About this report']) {
    await expect(sheet.getByRole('heading', { name: part, exact: true })).toBeAttached()
  }
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await expect(open).toBeFocused()
})

test('notes stay separate, the client consents, and the PDF downloads', async ({ page }) => {
  await freshDemo(page)
  await signInAs(page, 'therapist', IDS.wassana, `/therapist/clients/${IDS.mira}`)

  // History spans both therapists.
  const sections = page.getByRole('group', { name: 'Client sections' })
  await sections.getByRole('button', { name: 'History' }).click()
  await expect(page.getByText(/Visit with Pratana/).first()).toBeVisible()
  await expect(page.getByText(/Visit with Wassana/).first()).toBeVisible()

  // A private note and a separate doctor-facing note.
  await sections.getByRole('button', { name: 'Notes' }).click()
  const purpose = page.getByRole('group', { name: 'Who the note is for' })
  await purpose.getByRole('button', { name: 'Private' }).click()
  await page.getByRole('textbox', { name: 'Note' }).fill(PRIVATE)
  await page.getByRole('button', { name: 'Save note' }).click()
  await purpose.getByRole('button', { name: 'For a report' }).click()
  await page.getByRole('textbox', { name: 'Note' }).fill(FOR_DOCTOR)
  await page.getByRole('button', { name: 'Save note' }).click()
  await expect(page.getByText(PRIVATE)).toBeVisible()
  await expect(page.getByText(FOR_DOCTOR)).toBeVisible()

  // The builder offers only the report note.
  await page.getByRole('link', { name: 'Prepare report for a doctor' }).click()
  await page.getByText('Your note', { exact: true }).click()
  const notes = page.getByRole('radiogroup', { name: /choose a note/i })
  await expect(notes).toContainText(FOR_DOCTOR)
  await expect(page.getByText(PRIVATE)).toHaveCount(0)
  await notes.getByRole('radio', { name: new RegExp(FOR_DOCTOR.slice(0, 30)) }).click()
  // Without opening anything, the page says what leaves the practice, word for word.
  const settings = page.getByRole('form', { name: 'Report settings' })
  await expect(settings).toContainText('Photographs are not included.')
  await expect(settings.locator('summary', { hasText: 'Your note' })).toContainText(FOR_DOCTOR)
  await page.getByText('Contains', { exact: true }).click()
  await expect(page.getByRole('checkbox', { name: /include photographs/i })).not.toBeChecked()
  await expect(page.getByRole('button', { name: /download pdf/i })).toHaveCount(0)
  await page.getByRole('button', { name: /ask mira to review/i }).click()

  // Mira reviews and agrees on the practice device.
  await page.getByRole('button', { name: /mira is here/i }).click()
  const sheet = page.getByRole('dialog', { name: /review with mira/i })
  await expect(sheet).toContainText(FOR_DOCTOR)
  await expect(sheet).not.toContainText(PRIVATE)
  await sheet.getByRole('button', { name: /i agree to share this with my family doctor/i }).click()
  await expect(sheet).toContainText('You agreed to share it')
  await sheet.getByRole('button', { name: 'Hand back to Wassana' }).click()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /download pdf/i }).first().click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^aura-report-\d{4}-\d{2}-\d{2}\.pdf$/)
  const path = await download.path()
  const bytes = readFileSync(path)
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
  expect(bytes.length).toBeGreaterThan(50_000)

  // The client sees the shared report in her own portal.
  await signInAs(page, 'client', IDS.mira, '/client/me')
  await expect(page.getByText('Shared').first()).toBeVisible()
})
