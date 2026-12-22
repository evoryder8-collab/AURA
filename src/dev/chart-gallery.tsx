import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { LivingSky } from '@/components/sky/LivingSky'
import { Journeys, SmallCharts } from './gallery-charts'
import { Primitives } from './gallery-primitives'
import '@/index.css'
import './gallery.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LivingSky />
    <main className="gallery">
      <Journeys />
      <SmallCharts />
      <Primitives />
    </main>
  </StrictMode>,
)
