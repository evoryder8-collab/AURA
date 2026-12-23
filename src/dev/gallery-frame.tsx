import type { ReactNode } from 'react'
import { Card } from '@/components/design-system/Card'

/** `/gallery.html?only=journey` shows one section, which keeps screenshots quick. */
const only = new URLSearchParams(location.search).get('only')

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  if (only && !only.split(',').includes(id)) return null
  return (
    <section className="gallery__section" id={id}>
      <h2 className="title-lg">{title}</h2>
      <div className="gallery__row">{children}</div>
    </section>
  )
}

export const At = ({ width, id, children, hero = false }: { width?: number; id?: string; children: ReactNode; hero?: boolean }) => (
  <Card as="div" tone={hero ? 'hero' : 'default'} id={id} style={{ width: width ? width + 48 : '100%' }}>
    {children}
  </Card>
)
