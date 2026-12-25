import { RotateCcw, Square } from 'lucide-react'
import { Button } from '@/components/design-system/Button'

/** The small control beside a headline that runs a chart's story again; `text` prints its words beside the icon. */
export function ReplayButton({ playing, onToggle, label = 'Play it again', text = false }: { playing: boolean; onToggle: () => void; label?: string; text?: boolean }) {
  const icon = (size: number) => (playing ? <Square size={size - 3} fill="currentColor" /> : <RotateCcw size={size} />)
  const words = playing ? 'Stop' : label
  if (text) {
    return (
      <Button variant="secondary" size="sm" icon={icon(18)} onClick={onToggle}>
        {words}
      </Button>
    )
  }
  return (
    <button type="button" className="icon-button" aria-label={words} onClick={onToggle}>
      {icon(20)}
    </button>
  )
}
