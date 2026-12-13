import { isDeepStrictEqual } from 'node:util'
import { packDNA, sigil } from '../../src/chain/codec.ts'
import { nameOf, type DNA } from '../../src/core/dna.ts'
import { tokenLink } from '../../src/chain/protocol.ts'
import { abi, Hall } from '../../server/chain/hall.ts'
import { ChainFault } from '../../server/chain/kub.ts'
import { report, setup } from './cli.ts'

async function main() {
  const { kub, prior } = await setup()
  if (!prior) throw new ChainFault('not-deployed')
  const address = prior.hall.address
  const hall = new Hall(kub, address)
  // A fixed test vector per contract makes a second live verification read-only.
  const dna: DNA = { version: 1, grade: 4, form: 0, alloy: [6, 5, 3, 2], seed: Number('0x' + address.slice(-8)) }
  const result = await hall.smoke(dna)
  console.log('Test etch at block', result.block, result.url)
  if (!result.tokenId) throw new ChainFault('metadata')
  const args = [BigInt(result.tokenId)] as const
  const [uri, owner, tx] = await Promise.all([
    kub.rpc.readContract({ abi, address, args, functionName: 'tokenURI' }),
    kub.rpc.readContract({ abi, address, args, functionName: 'ownerOf' }),
    kub.rpc.getTransactionReceipt({ hash: result.hash as `0x${string}` }),
  ])
  const data = JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'))
  const svg = Buffer.from(data.image.split(',')[1], 'base64').toString('utf8')
  const name = nameOf(dna)
  if (owner !== prior.relayer || data.name !== name.en || data.name_th !== name.th || svg !== sigil(dna) ||
    data.dna !== packDNA(dna) || !isDeepStrictEqual(data.alloy, dna.alloy)) throw new ChainFault('metadata')
  console.log('On-chain names, owner and sigil verified.', Number(tx.gasUsed), 'gas', tokenLink(address, result.tokenId))
}

main().catch(report)
