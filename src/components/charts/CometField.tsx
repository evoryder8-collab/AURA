import { clsx } from 'clsx'
import type { CSSProperties } from 'react'
import { painRamp } from '@/components/ui/pain'
import { useReveal, useWidth } from './motion'
import { textWidth } from './text'
import './charts.css'
import './field.css'

export type FieldComet = {
  readonly id: string
  readonly name: string
  readonly first: number
  readonly latest: number
}

/**
 * Many people in one picture: each is a thin comet that travels from their first pain score to
 * their latest, on the pain curve's own scale, so falling is better. Groups stand apart.
 * Names stand under the comets when every one of them fits.
 */
export function CometField({ label, groups, className }: { label: string; groups: ReadonlyArray<readonly FieldComet[]>; className?: string }) {
  const { ref, phase } = useReveal<HTMLDivElement>({ duration: 1400 })
  const width = useWidth(ref, 320)
  const filled = groups.filter((group) => group.length)
  const people = filled.flat()
  if (!people.length) return null
  const column = (width - 26 - (filled.length - 1) * 18) / people.length
  const named = people.every((person) => textWidth(person.name, 14, 600) + 4 <= column)
  return (
    <div className={clsx('chart field', className)} data-phase={phase} data-named={named || undefined} role="img" aria-label={label}>
      <span className="field__scale" aria-hidden="true">
        {[10, 5, 0].map((value) => (
          <i key={value} style={{ '--at': value } as CSSProperties}>
            <span className="num">{value}</span>
          </i>
        ))}
      </span>
      <div ref={ref} className="field__groups" aria-hidden="true">
        {filled.map((group) => (
          <span key={group[0]?.id} className="field__group" style={{ flexGrow: group.length }}>
            {group.map((person) => (
              <span
                key={person.id}
                className="field__one"
                data-same={person.first === person.latest || undefined}
                style={
                  {
                    '--i': people.indexOf(person),
                    '--first': person.first,
                    '--latest': person.latest,
                    '--was': painRamp(person.first),
                    '--is': painRamp(person.latest),
                  } as CSSProperties
                }
              >
                <span className="field__track">
                  <i className="field__tail" data-rising={person.latest > person.first || undefined} />
                  <i className="field__head" />
                </span>
                {named ? <span className="field__name">{person.name}</span> : null}
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  )
}
