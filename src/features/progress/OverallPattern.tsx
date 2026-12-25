import { Fragment, useId, type CSSProperties } from 'react'
import { IndexArc } from '@/components/charts'
import { Badge } from '@/components/design-system/Badge'
import type { ClientSummary, clientRecovery } from '@/data/demo/selectors'
import { changeAmount } from '@/domain/care'
import { PROTOTYPE_V1_CONFIG, type EvidenceStream } from '@/domain/engine'
import { unbroken } from '@/lib/formatting/time'
import { AnswerCard, type SubHeading } from './Answers'
import { lowerFirst, outOf10, percentOfTypical, plural, round1, signed } from './model'
import { longDate } from './story'

type Result = ReturnType<typeof clientRecovery>['result']

/** Each stream on its own scale: lower pain and stiffness are the favourable direction, so a raw change never reads as its opposite. */
const SCALE: Record<EvidenceStream, (value: number) => string> = {
  pain: (value) => outOf10(round1(value)),
  stiffness: (value) => outOf10(round1(value)),
  rom: (value) => `${percentOfTypical(value)} of typical`,
  functionalAbility: (value) => outOf10(round1(value)),
}
const PARTS = [
  ['pain', 'Pain'],
  ['stiffness', 'Stiffness'],
  ['rom', 'Range of motion'],
] as const
const percent = (weight: number) => unbroken(`${Math.round(weight * 100)}%`)

/**
 * The prototype Recovery Index, for the therapist alone: the engine's output, unchanged, with its method one
 * tap away. The client's own page never mounts this.
 */
export function OverallPattern({ result, newestEntryAt, summary, Heading }: { result: Result; newestEntryAt: number; summary: ClientSummary | null; Heading: SubHeading }) {
  const { evidence, explanation, confidence } = result
  const partsId = useId()
  const first = evidence.includedPoints[0]
  const last = evidence.includedPoints.at(-1)
  const weights = PROTOTYPE_V1_CONFIG.recoveryWeights
  const change = (stream: EvidenceStream) => {
    const delta = evidence.deltas[stream]
    return delta && delta.pointCount > 1 ? `${SCALE[stream](delta.start)} to ${SCALE[stream](delta.end)}` : 'Not enough entries'
  }
  if (!first || !last) return null
  const visits = evidence.includedPoints.length
  const newer = newestEntryAt > Date.parse(last.observedAt)
  // The index stops at the last visit, so whatever moved after it is said beside it.
  const since = newer && summary?.sinceVisit ? `${summary.areaLabel} pain is ${unbroken(lowerFirst(changeAmount(summary.sinceVisit)))} since then. ` : ''
  // The change is read from the same rounded figures the table prints, so the two always agree.
  const indexChange = visits > 1 ? unbroken(`${signed(round1(round1(last.recoveryIndex) - round1(first.recoveryIndex)))} points`) : 'Not enough entries'

  return (
    <AnswerCard Heading={Heading} wide className="pattern" title={`Overall pattern, ${lowerFirst(explanation.patternLabel).toLocaleLowerCase()}${newer ? ` ${unbroken('up to')} ${longDate(last.observedAt)}` : ''}`} detail={<Badge tone="attention">Prototype, not clinically validated</Badge>}>
      <IndexArc label="Recovery Index, prototype" value={last.recoveryIndex} first={visits > 1 ? first.recoveryIndex : undefined} />
      <div className="pattern__body">
        <p>
          {visits > 1 ? `From ${round1(first.recoveryIndex)} to ${round1(last.recoveryIndex)} over ${plural(visits, 'visit')}.` : 'From one visit so far.'}{' '}
          {newer ? 'Entries since the last visit are not counted. ' : ''}
          {since}
          A prompt for conversation that requires professional judgment.
        </p>
        <p id={partsId} className="pattern__made">
          What the index is made of
        </p>
        <ul className="pattern__parts" aria-labelledby={partsId}>
          {PARTS.map(([stream, label]) => (
            <li key={stream} style={{ '--weight': weights[stream] * 100 } as CSSProperties}>
              <strong>{label}</strong>
              <span>{percent(weights[stream])}</span>
            </li>
          ))}
        </ul>
        <details className="more">
          <summary>How this is worked out</summary>
          <p>Each visit’s pain, stiffness and range of motion are put on one scale from 0 to 100, where higher is more favourable, and weighed together. Fixed rules then name the pattern. No model decides it.</p>
          <dl>
            <div>
              <dt>Index, first to last visit</dt>
              <dd>{indexChange}</dd>
            </div>
            {PARTS.map(([stream, label]) => (
              <div key={stream}>
                <dt>{label}, first to last visit</dt>
                <dd>{change(stream)}</dd>
              </div>
            ))}
            <div>
              <dt>Goal ease, first to last visit</dt>
              <dd>{change('functionalAbility')}</dd>
            </div>
            <div>
              <dt>Confidence</dt>
              <dd>
                {confidence.level.charAt(0).toLocaleUpperCase() + confidence.level.slice(1)}, {unbroken(`${Math.round(confidence.score)} of 100`)}
              </dd>
            </div>
            <div>
              <dt>Rule</dt>
              <dd>
                <code>
                  {explanation.triggeredRule.split(/(?<=[._])/).map((part, index) => (
                    <Fragment key={index}>
                      {part}
                      <wbr />
                    </Fragment>
                  ))}
                </code>
              </dd>
            </div>
            <div>
              <dt>Version</dt>
              <dd>
                <code>{result.engineVersion}</code>, <code>{result.ruleVersion}</code>
              </dd>
            </div>
            <div>
              <dt>Left out</dt>
              <dd>
                {explanation.facts.excludedPointCount ? `${plural(explanation.facts.excludedPointCount, 'measure')} that could not be compared` : 'Nothing'}
              </dd>
            </div>
          </dl>
        </details>
      </div>
    </AnswerCard>
  )
}
