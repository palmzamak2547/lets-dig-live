import { Hall } from './hall.ts'
import { ChainFault, Kub, signerFromEnv } from './kub.ts'
import { deployment } from './deployment.ts'

export { deployment, DEPLOYMENT_FILE, type Deployment, type Published } from './deployment.ts'

let cached: Hall | undefined
export function productionHall(d = deployment()): Hall {
  if (process.env.LETSDIG_OFFLINE === '1') throw new ChainFault('offline-mode')
  if (!d) throw new ChainFault('not-deployed')
  if (!cached || cached.contract !== d.hall.address) {
    const account = signerFromEnv()
    const kub = new Kub({ account: account?.address === d.relayer ? account : undefined, reserveWei: BigInt(d.reserveWei) })
    cached = new Hall(kub, d.hall.address)
  }
  return cached
}
