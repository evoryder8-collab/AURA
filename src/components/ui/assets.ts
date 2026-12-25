/** Resolves a file in `public/` against the deployment base path (e.g. /AURA/). */
export const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path}`

// Jewel tones deep enough for white initials (4.5:1 at their lightest).
const MONOGRAMS = [
  'linear-gradient(150deg, #1b8480, #2650a0)',
  'linear-gradient(150deg, #bb5138, #96285a)',
  'linear-gradient(150deg, #785ddc, #40319a)',
  'linear-gradient(150deg, #3a70d0, #263f9c)',
  'linear-gradient(150deg, #a3641c, #84402a)',
  'linear-gradient(150deg, #c2426a, #6e37ad)',
]

/** A gradient that belongs to a person's name, so monograms are recognisable at a glance. */
export function monogramGradient(name: string) {
  let hash = 0
  for (const character of name) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0
  return MONOGRAMS[hash % MONOGRAMS.length] as string
}
