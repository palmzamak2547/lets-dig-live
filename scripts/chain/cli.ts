import { existsSync } from 'node:fs'
import { formatEther } from 'viem'
import { ChainFault, Kub, signerFromEnv } from '../../server/chain/kub.ts'
import { deployment } from '../../server/chain/config.ts'
import { NETWORK } from '../../src/chain/protocol.ts'

export async function setup() {
  if (!process.env.KUB_DEPLOYER_PRIVATE_KEY && existsSync('.env')) process.loadEnvFile()
  const account = signerFromEnv()
  if (!account) throw new ChainFault('no-signer')
  const prior = deployment()
  const reserveWei = prior?.relayer === account.address ? BigInt(prior.reserveWei) : 0n
  const kub = new Kub({ account, reserveWei })
  await kub.guard()
  const balance = await kub.rpc.getBalance({ address: account.address })
  console.log('KUB Testnet', NETWORK, account.address, formatEther(balance), 'tKUB')
  if (!balance && !prior) throw new ChainFault('reserve')
  return { kub, prior }
}

export function report(error: unknown) {
  const help: Record<string, string> = {
    'no-signer': 'Set a valid KUB_DEPLOYER_PRIVATE_KEY in the server .env.',
    'wrong-network': 'The node did not identify as KUB Testnet 25925. Signing refused.',
    'offline-mode': 'LETSDIG_OFFLINE is enabled. No public network calls were made.',
    'not-deployed': 'Run npm run deploy to create contracts/deployment.json first.',
    'reserve': 'Insufficient tKUB above the protected half-balance reserve. Fund the testnet sender, then retry.',
    'daily-gas': 'Check KUB_DAILY_TKUB_CAP and the remaining allowance. It must cover the full estimated fee. The limit resets at midnight in Bangkok.',
    'source-changed': 'The local source differs from this deployment. Restore the matching source or use --fresh.',
    'relayer-changed': 'The key does not match the installed minter. Restore it or use --fresh for a new Hall.',
    'busy': 'Another relay is using this signer. Retry when it settles.',
    'pending': 'No final receipt yet. Retry this same command to resume safely.',
    'journal': 'The local relay journal failed validation. Preserve it and inspect outstanding transactions first.',
    'metadata': 'The NFT data or owner did not match the submitted DNA. Check the recorded transaction.',
  }
  const reason = error instanceof ChainFault ? error.message : 'rpc'
  console.error('KUB', reason, help[reason] ?? 'Operation unconfirmed. Check the testnet and retry the same command.')
  process.exitCode = 1
}
