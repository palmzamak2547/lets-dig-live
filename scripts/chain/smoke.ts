import { isDeepStrictEqual } from 'node:util'
import type { Address, Hex } from 'viem'
import { alloyKey, packDNA, sigil } from '../../src/chain/codec.ts'
import { nameOf, type DNA } from '../../src/core/dna.ts'
import { abi, type Hall } from '../../server/chain/hall.ts'
import { ChainFault } from '../../server/chain/kub.ts'

/** Exercise the largest DNA width and every ore. The contract-specific vector makes retries read-only. */
export async function verifyEtch(hall: Hall, expectedOwner: Address) {
  const address = hall.contract
  const dna: DNA = {
    version: 2, grade: 4, form: 2, alloy: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 5],
    seed: Number('0x' + address.slice(-8)),
  }
  const result = await hall.smoke(dna)
  if (!result.tokenId) throw new ChainFault('metadata')
  const args = [BigInt(result.tokenId)] as const
  const { rpc } = hall.kub
  const [uri, owner, tx, [discoverer, , firstBlock]] = await Promise.all([
    rpc.readContract({ abi, address, args, functionName: 'tokenURI' }),
    rpc.readContract({ abi, address, args, functionName: 'ownerOf' }),
    rpc.getTransactionReceipt({ hash: result.hash as Hex }),
    rpc.readContract({ abi, address, functionName: 'firstOf', args: [BigInt(alloyKey(dna))] }),
  ])
  if (tx.status !== 'success' || tx.blockHash !== result.blockHash ||
    (discoverer === expectedOwner && firstBlock === result.block) ||
    !uri.startsWith('data:application/json;base64,')) throw new ChainFault('metadata')
  const data = JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'))
  const svg = 'data:image/svg+xml;base64,' + Buffer.from(sigil(dna)).toString('base64')
  const name = nameOf(dna)
  if (owner !== expectedOwner || data.name !== name.en || data.name_th !== name.th || data.image !== svg ||
    data.dna !== packDNA(dna) || data.version !== dna.version || data.form !== dna.form ||
    data.grade !== dna.grade || data.seed !== dna.seed || !isDeepStrictEqual(data.alloy, dna.alloy)) {
    throw new ChainFault('metadata')
  }
  return { ...result, tokenId: result.tokenId, gas: Number(tx.gasUsed) }
}
