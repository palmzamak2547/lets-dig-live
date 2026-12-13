import { existsSync, readFileSync } from 'node:fs'
import { address, NETWORK, type Address } from '../../src/chain/protocol.ts'
import { Hall } from './hall.ts'
import { ChainFault, Kub, signerFromEnv } from './kub.ts'

export const DEPLOYMENT_FILE = 'contracts/deployment.json'
export type Published = {
  address: Address
  hash: string
  block: number
  gas: number
  gasPriceWei: string
  sourceDigest: string
  verified: boolean
}
export type Deployment = {
  chainId: typeof NETWORK
  instance: number
  relayer: Address
  reserveWei: string
  compiler: string
  probe: Published
  hall: Published
}

export function deployment(filename = DEPLOYMENT_FILE): Deployment | undefined {
  if (!existsSync(filename)) return
  const d = JSON.parse(readFileSync(filename, 'utf8')) as Deployment
  if (d.chainId !== NETWORK || !address(d.hall?.address) || !address(d.probe?.address) ||
    !address(d.relayer) || !/^[1-9]\d*$/.test(d.reserveWei) || !Number.isSafeInteger(d.instance) || d.instance < 1) {
    throw new ChainFault('deployment')
  }
  return d
}

let cached: Hall | undefined
export function productionHall(): Hall {
  if (process.env.LETSDIG_OFFLINE === '1') throw new ChainFault('offline-mode')
  const d = deployment()
  if (!d) throw new ChainFault('not-deployed')
  if (!cached || cached.contract !== d.hall.address) {
    const account = signerFromEnv()
    const kub = new Kub({ account: account?.address === d.relayer ? account : undefined, reserveWei: BigInt(d.reserveWei) })
    cached = new Hall(kub, d.hall.address)
  }
  return cached
}
