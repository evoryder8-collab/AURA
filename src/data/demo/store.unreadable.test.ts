import { expect, it, vi } from 'vitest'
import { createDemoState } from './fixtures'
import { mirrorKey } from './mirror'

const put = vi.fn(async () => undefined)
vi.mock('idb', () => ({ openDB: async () => ({ get: async () => Promise.reject(new Error('read failed')), put }) }))

it('opens on the mirror when IndexedDB cannot be read, and never writes over what it could not read', async () => {
  vi.stubGlobal('indexedDB', {})
  const { DEMO_STORAGE_KEY, STATE_VERSION, useDemoStore } = await import('./store')
  await vi.waitFor(() => expect(useDemoStore.getState().hydrated).toBe(true), { timeout: 10_000 })
  const saved = { ...createDemoState(), notes: [], version: STATE_VERSION, savedAt: Date.now() + 1_000 }
  localStorage.setItem(mirrorKey(DEMO_STORAGE_KEY), JSON.stringify({ state: saved, version: STATE_VERSION }))
  await useDemoStore.persist.rehydrate()
  expect(useDemoStore.getState().notes).toEqual([])
  useDemoStore.getState().addNote({ clientId: 'demo-client-mira', therapistId: 'demo-therapist-amara', visibility: 'private', body: 'Prefers a warmer room.' })
  await Promise.resolve()
  expect(localStorage.getItem(mirrorKey(DEMO_STORAGE_KEY))).toContain('Prefers a warmer room.')
  expect(put).not.toHaveBeenCalled()
})
