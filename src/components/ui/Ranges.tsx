/** Text whose ranges ("5–6/10", "10:00–10:45") stay on one line; browsers break a line after the dash. */
export function Ranges({ text }: { text: string }) {
  return text.split(/(\S*\d–\d\S*)/).map((part, index) =>
    index % 2 ? (
      <span key={index} className="nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  )
}
