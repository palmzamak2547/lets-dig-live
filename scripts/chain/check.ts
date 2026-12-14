import { formatEther, formatGwei, parseAbi, size } from 'viem'
import { NETWORK, blockLink } from '../../src/chain/protocol.ts'
import { dailyCap } from '../../server/chain/budget.ts'
import { deployment } from '../../server/chain/deployment.ts'
import { Kub, signerFromEnv } from '../../server/chain/kub.ts'
import { compile } from './compile.ts'
import { estimate } from './estimate.ts'
import { report } from './cli.ts'
import { blockSong, KubRpc } from '../../server/chain/rpc.ts'
import { phrase, recording } from '../../src/chain/song.ts'
import { ORES } from '../../src/core/dna.ts'

// Use only the public client. No signer is attached to this RPC connection.
async function check() {
  const kub = new Kub()
  await kub.guard()
  const { rpc } = kub
  const blockNumber = await rpc.getBlockNumber()
  const descriptor = deployment()
  const local = signerFromEnv()?.address
  const account = descriptor?.relayer ?? local
  const price = await rpc.getGasPrice()
  console.log('KUB Testnet', NETWORK, blockLink(Number(blockNumber)), formatGwei(price), 'gwei')
  const reader = new KubRpc(Date.now() + 12000)
  for (const height of [await reader.head(), recording.block]) {
    const song = await blockSong(reader, height)
    if (!song || (height === recording.block && song.hash !== recording.hash)) throw Error('Block song mismatch')
    console.log(blockLink(height), song.hash, song.digest, phrase(song).map(i => ORES[i].note).join(' '))
  }
  if (descriptor) {
    const minter = await rpc.readContract({
      address: descriptor.hall.address, abi: parseAbi(['function minter() view returns (address)']),
      functionName: 'minter', blockNumber,
    })
    if (minter.toLowerCase() !== descriptor.relayer.toLowerCase() ||
      (local && local.toLowerCase() !== minter.toLowerCase())) throw Error('Deployment mismatch')
    console.log('Hall minter matches deployment. Both sources verified:', descriptor.hall.verified && descriptor.probe.verified)
  } else {
    for (const name of ['Probe', 'HallOfEchoes'] as const) {
      const result = await rpc.call({ account, data: compile(name, false).bytecode, blockNumber })
      if (!result.data || !size(result.data)) throw Error('Empty runtime')
      console.log('Simulated creation with eth_call', name, size(result.data), 'bytes of runtime code')
    }
    const gas = estimate(price).typical.slice(0, 3).reduce((sum, row) => sum + BigInt(row.gas), 0n)
    console.log('Estimated deployment and hidden test', formatEther(gas * price), 'tKUB before reserve and gas margin')
  }
  if (account) {
    const balance = await rpc.getBalance({ address: account, blockNumber })
    const floor = kub.reserve(balance)
    const existing = BigInt(descriptor?.reserveWei ?? 0)
    console.log('Balance', formatEther(balance), 'tKUB. Minimum reserve', formatEther(existing > floor ? existing : floor), 'tKUB')
  }
  console.log('Local signer configured', !!local, 'Local daily limit', formatEther(dailyCap()), 'tKUB')
  console.log('Read only. No transaction signed or broadcast.')
}

check().catch(report)
