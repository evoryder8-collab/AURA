/**
 * The mask for the light under a curve: it fades out at both ends of every stretch, so a stop in the entries is
 * never a wall. Use it as `mask={`url(#${id})`}` on the fill. Positions and `reach` are in the drawing's own units.
 */
export function RunFade({ id, runs, width, height, reach }: { id: string; runs: ReadonlyArray<ReadonlyArray<{ readonly x: number }>>; width: number; height: number; reach: number }) {
  const stops = runs.flatMap((run) => {
    const [left, right] = [run[0]?.x ?? 0, run.at(-1)?.x ?? 0]
    const fade = Math.min(reach, (right - left) / 2)
    return [[left, 0], [left + fade, 1], [right - fade, 1], [right, 0]] as const
  })
  return (
    <>
      <linearGradient id={`${id}-shade`} gradientUnits="userSpaceOnUse" x1="0" x2={width} y1="0" y2="0">
        {stops.map(([x, light], index) => (
          <stop key={index} offset={x / width} stopColor="#fff" stopOpacity={light} />
        ))}
      </linearGradient>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
        <rect width={width} height={height} fill={`url(#${id}-shade)`} />
      </mask>
    </>
  )
}
