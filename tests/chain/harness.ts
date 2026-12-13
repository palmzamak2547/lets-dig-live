import { mkdirSync, mkdtempSync } from 'node:fs'
import { publish } from '../../scripts/chain/publish.ts'
import { Hall } from '../../server/chain/hall.ts'
import { makeChainApi } from '../../server/chain/index.ts'
import { ChainFault, Kub } from '../../server/chain/kub.ts'
import { localChain } from './anvil.ts'

/** Isolated browser-lap fixture only. No env keys, public RPC, explorer access or deployment writes. */
export async function localTestChain() {
  mkdirSync('work/chain', { recursive: true })
  const local = await localChain()
  try {
    const kub = new Kub({
      account: local.account,
      endpoint: local.url,
      directory: mkdtempSync('work/chain/browser-'),
    })
    const { hall: deployment, probe } = await publish(kub, { verify: async () => false, checkpoint: () => {} })
    const hall = new Hall(kub, deployment.address)
    let offline = false
    const chainApi = makeChainApi(() => {
      if (offline) throw new ChainFault('offline-mode')
      return hall
    })
    return {
      chainApi,
      hall,
      probe: probe.address,
      test: local.test,
      endpoint: local.url,
      setOffline: (value: boolean) => { offline = value },
      close: local.stop,
    }
  } catch (error) {
    await local.stop()
    throw error
  }
}
