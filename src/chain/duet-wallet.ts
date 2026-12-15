import type { Address, Hex } from 'viem'
import { duetBytecode } from './duet-artifact.ts'
import { feeLimit, validHash, validMobileCall } from './duet.ts'
import type { MobileWallet } from './kub-mobile.ts'

type Request = { method: string; params?: object[] }
type Provider = {
  request: (request: Request) => Promise<unknown>
  on?(event:string, handler:()=>void):unknown
  removeListener?(event:string, handler:()=>void):unknown
}
type Transaction = { to?: Address; data: Hex; gas: bigint; gasPrice: bigint }
export type DuetWallet = { address: Address; send(tx: Transaction): Promise<Hex> }

const chainId = '0x60'
const hex = (value: bigint) => '0x' + value.toString(16)
const address = (v: unknown): v is Address =>
  typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v) && !/^0x0+$/.test(v)
const provider = (v: unknown): v is Provider => typeof (v as Provider | null)?.request === 'function'

// Discover only on a user gesture. KUB Wallet identifies itself by reverse DNS.
// For other wallets prefer the in-app browser's injected provider to a random extension.
function discover(): Promise<{ wallet: Provider; kub: boolean }> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return reject(Error('no-wallet'))
    const others = new Set<Provider>()
    const finish = (kub?: Provider) => {
      clearTimeout(timer)
      window.removeEventListener('eip6963:announceProvider', announce)
      const injected = (window as Window & { ethereum?: unknown }).ethereum
      const wallet = kub ?? (provider(injected) ? injected : others.size === 1 ? [...others][0] : undefined)
      if (wallet) resolve({ wallet, kub: !!kub })
      else reject(Error('no-wallet'))
    }
    const announce = (event: Event) => {
      const detail = (event as CustomEvent<{info?: {rdns?: string}; provider?: unknown}>).detail
      if (!provider(detail?.provider)) return
      if (detail.info?.rdns === 'com.kubwallet') finish(detail.provider)
      else others.add(detail.provider)
    }
    const timer = setTimeout(finish, 350)
    window.addEventListener('eip6963:announceProvider', announce)
    window.dispatchEvent(new Event('eip6963:requestProvider'))
  })
}

function code(err: unknown) {
  const e = err as { code?: number; data?: { originalError?: { code?: number } } } | undefined
  return Number(e?.data?.originalError?.code ?? e?.code)
}

async function ask(wallet: Provider, method: string, params?: object[]) {
  try {
    return await wallet.request(params ? { method, params } : { method })
  } catch (err) {
    if (code(err) === 4001 || code(err) === 5000) throw Error('rejected', {cause:err})
    if (code(err) === -32002) throw Error('wallet-busy', {cause:err})
    // A lost reply might follow a real broadcast. Never retry it automatically.
    throw Error(method === 'eth_sendTransaction' ? 'pending-confirmation' : 'wallet-failed', {cause:err})
  }
}

async function ensureKub(wallet: Provider) {
  if (await ask(wallet, 'eth_chainId') !== chainId) throw Error('wrong-network')
}

let inAppBusy = false
let detachInApp: (() => void) | undefined

// Only the Connect gesture calls this. A generic extension is not a KUB smart wallet.
export async function injectedKub(onChange: () => void, useBrowserWallet=false): Promise<MobileWallet | undefined> {
  if (inAppBusy) throw Error('wallet-busy')
  inAppBusy = true
  try {
    const found = await discover().catch(err => {
      if (err instanceof Error && err.message === 'no-wallet') return
      throw err
    })
    if (!found || (!found.kub && !useBrowserWallet)) return
    const { wallet } = found
    const [accounts] = await Promise.all([ask(wallet,'eth_requestAccounts'), ensureKub(wallet)])
    const from = Array.isArray(accounts) ? accounts[0] : undefined
    if (!address(from)) throw Error('account-changed')

    detachInApp?.()
    let active = true
    const events = ['accountsChanged','chainChanged','disconnect']
    const changed = () => {
      if (!active) return
      detach()
      onChange()
    }
    const detach = () => {
      if (!active) return
      active = false
      for (const event of events) wallet.removeListener?.(event,changed)
      if (detachInApp === detach) detachInApp = undefined
    }
    detachInApp = detach
    if (wallet.on && wallet.removeListener) for (const event of events) wallet.on(event,changed)
    return {
      address:from,
      async disconnect() { detach() },
      // The provider owns the approval sheet in this tab, so never trigger an app link.
      async send(tx) {
        if (!active) throw Error('account-changed')
        if (inAppBusy) throw Error('wallet-busy')
        const {to,data,gas,gasPrice} = tx
        if (!to || !validMobileCall(to,data) || 'value' in tx || typeof gas !== 'bigint' ||
            typeof gasPrice !== 'bigint' || gas < 21000n || gasPrice <= 0n) throw Error('invalid-transaction')
        if (gas * gasPrice > feeLimit) throw Error('fee-limit')
        inAppBusy = true
        try {
          const [current] = await Promise.all([ask(wallet,'eth_accounts'), ensureKub(wallet)])
          if (!active || !Array.isArray(current) || !address(current[0]) ||
              current[0].toLowerCase() !== from.toLowerCase()) throw Error('account-changed')
          // KUB estimates the outer smart account transaction in its own approval sheet.
          const hash = await ask(wallet,'eth_sendTransaction',[{
            from, to, data, value:'0x0', chainId, gasPrice:hex(gasPrice), ...(!found.kub?{gas:hex(gas)}:{}),
          }])
          if (!validHash(hash)) throw Error('pending-confirmation')
          return hash
        } finally {
          inAppBusy = false
        }
      },
    }
  } finally {
    inAppBusy = false
  }
}

// Only the explicit network button invokes this. Connecting and sending never switch networks.
export async function switchToKub(): Promise<void> {
  const { wallet } = await discover()
  if (await ask(wallet, 'eth_chainId') === chainId) return
  const select = () => ask(wallet, 'wallet_switchEthereumChain', [{ chainId }])
  try {
    await select()
  } catch (err) {
    if (!(err instanceof Error && code(err.cause) === 4902)) throw err
    await ask(wallet, 'wallet_addEthereumChain', [{
      chainId, chainName: 'KUB Mainnet',
      nativeCurrency: { name: 'KUB', symbol: 'KUB', decimals: 18 },
      rpcUrls: ['https://rpc.bitkubchain.io'], blockExplorerUrls: ['https://kubscan.com'],
    }])
    if (await ask(wallet, 'eth_chainId') === chainId) return
    await select()
  }
  await ensureKub(wallet)
}

export async function connectDuet(): Promise<DuetWallet> {
  const { wallet, kub } = await discover()
  const accounts = await ask(wallet, 'eth_requestAccounts')
  const from = Array.isArray(accounts) ? accounts[0] : undefined
  if (!address(from)) throw Error('account-changed')
  await ensureKub(wallet)
  let busy = false
  return {
    address: from,
    async send(tx) {
      if (busy) throw Error('wallet-busy')
      const {to, data, gas, gasPrice} = tx
      // Only the exact creation code or engrave(uint64,uint64,bool,bytes32,uint16).
      // The game also verifies the target's deployed bytecode before offering this action.
      if (typeof gas !== 'bigint' || typeof gasPrice !== 'bigint' || gas < 21000n || gasPrice <= 0n ||
          gas * gasPrice > 50_000_000_000_000_000n || 'value' in tx || typeof data !== 'string' ||
          (to === undefined ? data !== duetBytecode : !address(to) || !/^0x50f8a453[0-9a-fA-F]{320}$/.test(data)))
        throw Error('invalid-transaction')
      if (!to && kub) throw Error('smart-deploy')
      busy = true
      try {
        const current = await ask(wallet, 'eth_accounts')
        if (!Array.isArray(current) || !address(current[0]) || current[0].toLowerCase() !== from.toLowerCase())
          throw Error('account-changed')
        await ensureKub(wallet)
        const hash = await ask(wallet, 'eth_sendTransaction', [{
          from, ...(to ? {to} : {}), data, value: '0x0', chainId, gas: hex(gas), gasPrice: hex(gasPrice),
        }])
        if (typeof hash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(hash) || /^0x0+$/.test(hash))
          throw Error('pending-confirmation')
        return hash as Hex
      } finally {
        busy = false
      }
    },
  }
}
