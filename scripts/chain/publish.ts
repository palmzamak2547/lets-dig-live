import { keccak256, parseAbi, stringToHex, type Address } from 'viem'
import { NETWORK } from '../../src/chain/protocol.ts'
import { abi } from '../../server/chain/hall.ts'
import { ChainFault, type Kub } from '../../server/chain/kub.ts'
import type { Deployment, Published } from '../../server/chain/config.ts'
import { compile, compiler } from './compile.ts'

export type Artifact = ReturnType<typeof compile>

type Options = {
  prior?: Deployment
  fresh?: boolean
  verify: (contract: Address, artifact: Artifact) => Promise<boolean>
  checkpoint: (descriptor: Deployment) => void
}

export async function publish(kub: Kub, options: Options) {
  const { prior, fresh, verify, checkpoint } = options
  const account = kub.account
  if (!account) throw new ChainFault('no-signer')
  await kub.guard()
  const balance = await kub.rpc.getBalance({ address: account.address })
  const current = fresh ? undefined : prior
  if (current && current.relayer !== account.address) throw new ChainFault('relayer-changed')
  if (!current && balance <= kub.reserve()) throw new ChainFault('reserve')
  const instance = current?.instance ?? (prior?.instance ?? 0) + 1
  const prepare = async (artifact: Artifact, old?: Published) => {
    const sourceDigest = keccak256(stringToHex(artifact.input))
    if (old) {
      if (old.sourceDigest !== sourceDigest) throw new ChainFault('source-changed')
      return { ...old }
    }
    const tx = await kub.submit({ data: artifact.bytecode, instance: artifact.name === 'Probe' ? 0 : instance })
    if (!tx.contractAddress || tx.type !== 'legacy') throw new ChainFault('bad-deployment')
    return {
      address: tx.contractAddress, hash: tx.transactionHash, gas: Number(tx.gasUsed),
      gasPriceWei: tx.effectiveGasPrice.toString(), block: Number(tx.blockNumber), sourceDigest, verified: false,
    }
  }

  // Only an isolated loopback node may consume a cached test artifact.
  const preflight = compile('Probe', kub.local)
  const reusable = prior?.relayer === account.address &&
    prior.probe.sourceDigest === keccak256(stringToHex(preflight.input)) ? prior.probe : undefined
  const probe = await prepare(preflight, current?.probe ?? reusable)
  const network = await kub.rpc.readContract({
    address: probe.address, abi: parseAbi(['function network() view returns (uint256)']), functionName: 'network',
  })
  if (network !== BigInt(NETWORK)) throw new ChainFault('wrong-network')
  probe.verified = await verify(probe.address, preflight)

  const nft = compile('HallOfEchoes', kub.local)
  const hall = await prepare(nft, current?.hall)
  const minter = await kub.rpc.readContract({ address: hall.address, abi, functionName: 'minter' })
  if (minter !== account.address) throw new ChainFault('relayer-changed')
  const descriptor: Deployment = {
    chainId: NETWORK, instance, compiler, relayer: minter, reserveWei: kub.reserve().toString(), probe, hall,
  }
  checkpoint(descriptor)
  hall.verified = await verify(hall.address, nft)
  checkpoint(descriptor)
  return descriptor
}
