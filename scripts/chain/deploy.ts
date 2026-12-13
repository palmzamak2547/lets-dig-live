import { mkdirSync, writeFileSync } from 'node:fs'
import { DEPLOYMENT_FILE } from '../../server/chain/config.ts'
import { writeJSON } from '../../server/chain/kub.ts'
import { EXPLORER } from '../../src/chain/protocol.ts'
import { explorer } from './verification.ts'
import { publish } from './publish.ts'
import { report, setup } from './cli.ts'
import { estimate } from './estimate.ts'

async function main() {
  const { kub, prior } = await setup()
  const costs = estimate(await kub.rpc.getGasPrice())
  console.log('Local Paris samples at', costs.gwei, 'gwei. Actual transactions are estimated individually.')
  console.table([...costs.typical, costs.total])
  console.log('Other dive outcomes, excluded from the sample total')
  console.table(costs.variants)
  const verify = explorer()
  const result = await publish(kub, {
    prior,
    fresh: process.argv.includes('--fresh'),
    checkpoint: descriptor => writeJSON(DEPLOYMENT_FILE, descriptor),
    verify: async (address, artifact) => {
      mkdirSync('work/chain', { recursive: true })
      writeFileSync('work/chain/' + address + '.json', artifact.input)
      console.log(artifact.name, EXPLORER + '/address/' + address + '?tab=contract')
      return verify(address, artifact)
    },
  })
  for (const item of [result.probe, result.hall]) {
    console.log(item.verified ? 'Verified' : 'Verification pending', item.gas, 'gas', EXPLORER + '/tx/' + item.hash)
    if (!item.verified) process.exitCode = 1
  }
  if (process.exitCode) console.error('Addresses saved. Retry npm run deploy without --fresh to recheck source.')
}

main().catch(report)
