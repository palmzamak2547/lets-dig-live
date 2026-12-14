import { readFileSync } from 'node:fs'
import { reason } from '../../server/audio/files.ts'
import { bake } from './bake.ts'
import { budgetPlan, cues } from './plan.ts'

const args = process.argv.slice(2)
const edit = args.indexOf('--edits')
const stdin = args.includes('--edits-stdin')
if (args.includes('--estimate')) {
  const plan = budgetPlan(cues())
  console.log({ plan, singlePassHolds: Object.values(plan).reduce((a, b) => a + b, 0) })
} else if ((edit >= 0 && (!args[edit + 1] || stdin)) || (stdin && process.stdin.isTTY) || args.some((v, i) =>
  !(edit >= 0 && i === edit + 1) && !['--edits', '--edits-stdin', '--fallback', '--retry-missing'].includes(v))) {
  console.error('Usage: npm run bake -- [--fallback] [--retry-missing] [--estimate]\nFor edits add either --edits BASE64URL or --edits-stdin.')
  process.exitCode = 2
} else {
  try {
    const edits = stdin ? readFileSync(0, 'utf8').trim() : edit >= 0 ? args[edit + 1] : undefined
    if (stdin && !edits) throw new Error('Expected edits')
    const { manifest, rendered, requests, blocked } = await bake({
      forceLocal: args.includes('--fallback'), edits,
      retry: args.includes('--retry-missing'), progress: console.log
    })
    console.log(JSON.stringify({
      total: Object.keys(manifest.assets).length,
      rendered, apiCalls: requests, creditsOrHolds: manifest.credits,
      fallback: manifest.fallback, discrepancies: manifest.discrepancies,
      unverified: manifest.unverifiedLines.length, mode: blocked || 'configured',
      designs: manifest.designs.map(d => d.name),
      warnings: [...new Set(manifest.warnings)]
    }, null, 2))
  } catch (error) {
    console.error('Audio bake stopped (' + reason(error) + '). See docs/AUDIO.md.')
    process.exitCode = 1
  }
}
