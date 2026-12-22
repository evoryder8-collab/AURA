import { RotateCcw, Square } from 'lucide-react'

/** The small round control beside a headline that runs a chart's story again. */
export function ReplayButton({ playing, onToggle, label = 'Play it again' }: { playing: boolean; onToggle: () => void; label?: string }) {
  return (
    <button type="button" className="icon-button" aria-label={playing ? 'Stop' : label} onClick={onToggle}>
      {playing ? <Square size={17} fill="currentColor" /> : <RotateCcw size={20} />}
    </button>
  )
}
