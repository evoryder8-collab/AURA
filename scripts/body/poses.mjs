/**
 * Prints the app's own poses for rig.py, so both use one definition of every movement.
 *   node scripts/body/poses.mjs <female|male> '{"trunk_flexion":[40,80]}'   ->   {"trunk_flexion":[[12 numbers per joint]]}
 */
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const [figure, wanted] = process.argv.slice(2)
const file = fileURLToPath(new URL('../../src/features/body/pose.ts', import.meta.url))
const { module } = await runnerImport(file, { configFile: false, logLevel: 'error' })
const out = {}
for (const [movement, angles] of Object.entries(JSON.parse(wanted))) {
  out[movement] = angles.map((degrees) => module.poseBody(figure, movement, degrees).joints.map(({ turn, shift }) => turn.flatMap((row, i) => [...row, shift[i]])))
}
process.stdout.write(JSON.stringify(out))
