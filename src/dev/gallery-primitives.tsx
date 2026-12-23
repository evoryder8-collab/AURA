import { Clock3 } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/design-system/Badge'
import { Button } from '@/components/design-system/Button'
import { Card } from '@/components/design-system/Card'
import { Field, Input, Select, Textarea } from '@/components/design-system/FormField'
import { Modal } from '@/components/design-system/Modal'
import { PainChip } from '@/components/ui/PainChip'
import { ScoreScale } from '@/components/ui/ScoreScale'
import { Segmented } from '@/components/ui/Segmented'
import { At, Section } from './gallery-frame'

const same = (values: readonly string[]) => values.map((value) => ({ value, label: value }))
const PURPOSE = same(['Private working note', 'For a doctor’s report'])
const VIEWS = same(['Automatic', 'Front', 'Back', 'Front and back'])
const RANGE = same(['Week', 'Month', 'All'])

function Choices({ width }: { width: number }) {
  const [purpose, setPurpose] = useState('Private working note')
  const [view, setView] = useState('Front')
  const [range, setRange] = useState('Month')
  const [score, setScore] = useState<number | null>(4)
  return (
    <At width={width} id={`choices-${width}`}>
      <Segmented label="Purpose" value={purpose} options={PURPOSE} onChange={setPurpose} />
      <Segmented label="Views" value={view} options={VIEWS} onChange={setView} />
      <Segmented label="Period" value={range} options={RANGE} onChange={setRange} />
      <ScoreScale label="Pain now" value={score} onChange={setScore} />
      <ScoreScale label="Ease" tone="ease" value={null} onChange={setScore} lowLabel="Cannot do it" highLabel="With ease" />
    </At>
  )
}

export function Primitives() {
  const [open, setOpen] = useState(false)
  return (
    <Section id="primitives" title="Primitives">
      <At id="buttons">
        <div className="row row--wrap">
          <Button size="lg">Start the session</Button>
          <Button>Save</Button>
          <Button variant="secondary" icon={<Clock3 size={18} />}>
            Add a visit
          </Button>
          <Button variant="ghost">Not now</Button>
          <Button variant="danger">Delete the photo</Button>
          <Button disabled>Saving</Button>
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
            Open the sheet
          </Button>
        </div>
        <div className="row row--wrap">
          <Badge>Draft</Badge>
          <Badge tone="favourable">Shared with the client</Badge>
          <Badge tone="attention">Waiting for a reply</Badge>
          <Badge tone="concern">Consider review</Badge>
          <Badge tone="gold">10 extra minutes</Badge>
          {[0, 2, 5, 7, 10].map((value) => (
            <PainChip key={value} score={value} />
          ))}
        </div>
      </At>
      <Card tone="hero" title="Hero surface" style={{ width: 340 }}>
        <p className="figure">Down 5</p>
        <p className="muted">One per screen. It carries the answer.</p>
      </Card>
      <Card title="Default surface" style={{ width: 340 }}>
        <p>Primary text on the glass.</p>
        <p className="muted">Secondary text on the glass.</p>
      </Card>
      <Card tone="flat" title="Flat group" style={{ width: 340 }}>
        <p>Quiet grouping, no edge.</p>
        <p className="muted">Secondary text on the flat group.</p>
      </Card>
      <Card tone="gold" title="Extra care" style={{ width: 340 }}>
        <p>Gifted time only.</p>
      </Card>
      <Card tone="concern" title="Consider review" style={{ width: 340 }}>
        <p>Requires professional judgment.</p>
      </Card>
      <At width={340} id="fields">
        <Field label="What brings you in" hint="Your therapist reads this before the visit.">
          <Textarea rows={3} defaultValue="Left shoulder, mostly after a day at the desk" />
        </Field>
        <Field label="Name" error="Please add a name.">
          <Input placeholder="First and last name" />
        </Field>
        <Field label="Side">
          <Select defaultValue="left">
            <option value="left">Left</option>
            <option value="right">Right</option>
          </Select>
        </Field>
      </At>
      {[240, 288, 390, 620].map((width) => (
        <Choices key={width} width={width} />
      ))}
      <Modal open={open} onOpenChange={setOpen} title="Correct the time" description="The change is written to the visit’s history.">
        <Button fullWidth onClick={() => setOpen(false)}>
          Save the change
        </Button>
      </Modal>
    </Section>
  )
}
