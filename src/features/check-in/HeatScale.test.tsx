import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { HeatScale } from './HeatScale'

const Scale = ({ onSlide }: { onSlide?: (value: number | null) => void }) => {
  const [value, setValue] = useState<number | null>(null)
  return <HeatScale label="Pain in Neck, 0 to 10" value={value} onChange={setValue} {...(onSlide ? { onSlide } : {})} />
}

const track = () => {
  const element = document.querySelector<HTMLElement>('.heat-scale__track')
  if (!element) throw new Error('no track')
  // 56 px of knob and 300 px to travel: 30 px a point.
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 356, 56))
  element.setPointerCapture = () => undefined
  return element
}

describe('HeatScale', () => {
  it('starts without an answer, and zero is one', async () => {
    const user = userEvent.setup()
    render(<Scale />)
    const slider = screen.getByRole('slider', { name: 'Pain in Neck, 0 to 10' })
    expect(slider).toHaveAttribute('aria-valuetext', 'Not chosen yet')
    slider.focus()
    await user.keyboard('0')
    expect(slider).toHaveAttribute('aria-valuetext', '0 out of 10, no pain')
    await user.keyboard('7')
    expect(slider).toHaveAttribute('aria-valuetext', '7 out of 10, strong')
  })

  it('follows the finger between two scores and keeps the whole one when it lifts', () => {
    const onSlide = vi.fn()
    render(<Scale onSlide={onSlide} />)
    const element = track()
    fireEvent.pointerDown(element, { clientX: 28 + 100, pointerId: 1, button: 0 })
    expect(onSlide.mock.lastCall?.[0]).toBeCloseTo(3.33, 1)
    fireEvent.pointerMove(element, { clientX: 28 + 190, pointerId: 1 })
    expect(onSlide.mock.lastCall?.[0]).toBeCloseTo(6.33, 1)
    fireEvent.pointerUp(element, { pointerId: 1 })
    expect(onSlide).toHaveBeenLastCalledWith(null)
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', '6 out of 10, moderate')
  })

  it('takes a scroll that began on the track for a scroll', () => {
    render(<Scale />)
    const element = track()
    fireEvent.pointerDown(element, { clientX: 200, pointerId: 1, button: 0 })
    fireEvent.pointerCancel(element, { pointerId: 1 })
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Not chosen yet')
  })
})
