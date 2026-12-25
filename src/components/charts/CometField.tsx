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

/** A column of rows is at least this wide, so that two points of change always show beside the number. */
const COLUMN = 280

/**
 * Many people in one picture: each is a thin comet that travels from their first pain score to
 * their latest, on the pain curve's own scale. Groups stand apart. Names stand under the comets when
 * every one of them fits; otherwise each person gets a named row, 0 on the left and 10 on the right.
 */
export function CometField({ label, groups, className }: { label: string; groups: ReadonlyArray<readonly FieldComet[]>; className?: string }) {
  const { ref, phase } = useReveal<HTMLDivElement>({ duration: 1400 })
  const width = useWidth(ref, 320)
  const filled = groups.filter((group) => group.length)
  const people = filled.flat()
  if (!people.length) return null
  const nameWidth = Math.max(...people.map((person) => textWidth(person.name, 15, 600)))
  const standing = nameWidth + 4 <= (width - 26 - (filled.length - 1) * 18) / people.length
  const columns = people.length > 6 ? Math.max(1, Math.floor(width / COLUMN)) : 1
  const long = Math.ceil(people.length / columns)
  const person = (one: FieldComet) => ({
    'data-same': one.first === one.latest || undefined,
    style: { '--i': people.indexOf(one), '--first': one.first, '--latest': one.latest, '--was': painRamp(one.first), '--is': painRamp(one.latest) } as CSSProperties,
  })
  const tail = (one: FieldComet) => <i className="field__tail" data-rising={one.latest > one.first || undefined} />
  return (
    <div ref={ref} className={clsx('chart field', standing ? 'field--standing' : 'field--rows', className)} data-phase={phase} role="img" aria-label={label}>
      {standing ? (
        <>
          <span className="field__scale" aria-hidden="true">
            {[10, 5, 0].map((value) => (
              <i key={value} style={{ '--at': value } as CSSProperties}>
                <span className="num">{value}</span>
              </i>
            ))}
          </span>
          <div className="field__groups" aria-hidden="true">
            {filled.map((group) => (
              <span key={group[0]?.id} className="field__group" style={{ flexGrow: group.length }}>
                {group.map((one) => (
                  <span key={one.id} className="field__one" {...person(one)}>
                    <span className="field__track">
                      {tail(one)}
                      <i className="field__head" />
                    </span>
                    <span className="field__name">{one.name}</span>
                  </span>
                ))}
              </span>
            ))}
          </div>
        </>
      ) : (
        <div className="field__columns" style={{ '--name': `${Math.ceil(nameWidth) + 2}px` } as CSSProperties} aria-hidden="true">
          {Array.from({ length: Math.ceil(people.length / long) }, (_, index) => people.slice(index * long, (index + 1) * long)).map((column) => (
            <span key={column[0]?.id} className="field__column">
              <span className="field__ends num">
                <span>0</span>
                <span>10</span>
              </span>
              {column.map((one) => (
                <span key={one.id} className="field__one" data-opens={(one !== column[0] && filled.some((group) => group[0] === one)) || undefined} {...person(one)}>
                  <span className="field__name">{one.name}</span>
                  <span className="field__track">
                    {tail(one)}
                    <b className="field__head num">{one.latest}</b>
                  </span>
                </span>
              ))}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
