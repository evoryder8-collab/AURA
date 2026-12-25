export const HOUR = 3_600_000
/** One short visit alone would otherwise fill the whole day. */
const SHORTEST_DAY = 6 * HOUR
/** The light of the present joins the day when it is this close to the first or last visit. */
const NEARBY = 2 * HOUR

/** The hours the ribbon spans: every visit, the present when it is close, and never so few that one visit fills it. */
export function daySpan(bookings: ReadonlyArray<{ readonly start: number; readonly minutes: number }>, now: number): readonly [open: number, close: number] {
  const starts = Math.min(...bookings.map((item) => item.start))
  const ends = Math.max(...bookings.map((item) => item.start + item.minutes * 60_000))
  let open = Math.floor((now < starts && starts - now <= NEARBY ? now : starts) / HOUR) * HOUR
  let close = Math.ceil((now > ends && now - ends <= NEARBY ? now : ends) / HOUR) * HOUR
  for (let later = true; close - open < SHORTEST_DAY; later = !later) {
    if (later) close += HOUR
    else open -= HOUR
  }
  return [open, close]
}
