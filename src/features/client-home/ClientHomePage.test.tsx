import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DEMO_CLIENT_IDS } from '@/data/demo/fixtures'
import { clientSummary } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { areaKeyLabel } from '@/domain/care'
import { demoAuth, renderPage, resetDemoStore } from '@/test/renderWithDemo'
import { ClientHomePage } from './ClientHomePage'

describe('client home', () => {
  it('leads with the same area as the therapist’s summary for every client, Lena’s higher side first', () => {
    resetDemoStore()
    const leads = Object.values(DEMO_CLIENT_IDS).map((id) => {
      const view = renderPage(<ClientHomePage />, { path: '/client/home', url: '/client/home', auth: demoAuth('client', id) })
      const card = screen.queryByRole('link', { name: /Open progress/ })?.getAttribute('aria-label') ?? null
      view.unmount()
      const area = clientSummary(useDemoStore.getState(), id, Date.now())?.area ?? null
      return { id, home: card?.split(':')[0] ?? null, summary: area && areaKeyLabel(area) }
    })
    expect(leads.map(({ id, home }) => ({ id, area: home }))).toEqual(leads.map(({ id, summary }) => ({ id, area: summary })))
    expect(leads.find(({ id }) => id === DEMO_CLIENT_IDS.lena)?.home).toBe('Right shoulder blade')
    // Jonas has recorded nothing; everyone else has something to lead with.
    expect(leads.filter(({ home }) => home === null).map(({ id }) => id)).toEqual([DEMO_CLIENT_IDS.jonas])
  })
})
