import { tokenLink } from '../../src/chain/protocol.ts'
import { Hall } from '../../server/chain/hall.ts'
import { ChainFault } from '../../server/chain/kub.ts'
import { report, setup } from './cli.ts'
import { verifyEtch } from './smoke.ts'

async function main() {
  const { kub, prior } = await setup()
  if (!prior) throw new ChainFault('not-deployed')
  const address = prior.hall.address
  const result = await verifyEtch(new Hall(kub, address), prior.relayer)
  console.log('Test etch at block', result.block, result.url)
  console.log('On-chain names, owner, DNA and sigil verified.', result.gas, 'gas', tokenLink(address, result.tokenId))
}

main().catch(report)
