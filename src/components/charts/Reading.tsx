import type { ReactNode } from 'react'

/**
 * The line above a small chart. It names the entry under the finger; at rest it says the `summary`,
 * or the latest entry when there is none. The entries themselves are spoken by the chart's slider.
 */
export function Reading({ summary, active, title, children }: { summary: string | undefined; active: boolean; title: string; children: ReactNode }) {
  if (summary && !active) return <p className="chart__reading chart__reading--line">{summary}</p>
  return (
    <p className={summary ? 'chart__reading chart__reading--line' : 'chart__reading'} aria-hidden="true" data-active={active || undefined}>
      <strong>{title}</strong> <span>{children}</span>
    </p>
  )
}
