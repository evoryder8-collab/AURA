import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/** The classes a stylesheet styles on their own, so wherever they appear: the first one of each selector. */
function owned(file: string): Set<string> {
  const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const selectors = [...css.matchAll(/([^{}]+)\{/g)].flatMap(([, selector]) => (selector ?? '').split(','))
  return new Set(selectors.flatMap((selector) => /^\s*\.([\w-]+)/.exec(selector)?.[1] ?? []))
}

// Stylesheets stay loaded once a screen has been open, so a shared name restyles every screen opened after it.
it('the charts and the progress page own their class names alone', () => {
  const sheets = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.css'))
    .map((file) => ({ file, names: owned(join('src', file)), ours: /^(components\/charts|features\/progress)\//.test(file) }))
  const ours = sheets.filter((sheet) => sheet.ours)
  expect(ours.length).toBeGreaterThan(5)
  const shared = ours.flatMap(({ file, names }) => sheets.filter((other) => !other.ours).flatMap((other) => [...names].filter((name) => other.names.has(name)).map((name) => `.${name} in ${file} and ${other.file}`)))
  expect(shared).toEqual([])
})
