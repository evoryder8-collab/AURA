import { render } from '@testing-library/react'
import { Ranges } from './Ranges'

it('keeps every range and its unit together and leaves the words as they were', () => {
  const text = 'Reported at 5–6/10 at each visit, 10:00–10:45, “4–7”. Then 6/10.'
  const { container } = render(<Ranges text={text} />)
  expect(container).toHaveTextContent(text)
  expect([...container.querySelectorAll('.nowrap')].map((part) => part.textContent)).toEqual(['5–6/10', '10:00–10:45,', '“4–7”.'])
})
