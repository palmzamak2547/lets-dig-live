import { setTimeout as delay } from 'node:timers/promises'
import { EXPLORER, type Address } from '../../src/chain/protocol.ts'
import { compiler, type compile } from './compile.ts'

type Artifact = ReturnType<typeof compile>
const base = EXPLORER + '/api/v2/smart-contracts/'

/** Blockscout's standard-input endpoint takes a map of files and checks the JSON MIME type. */
export function standardInput(artifact: Artifact) {
  const body = new FormData()
  body.set('compiler_version', compiler)
  body.set('contract_name', artifact.name)
  body.set('autodetect_constructor_args', 'true')
  body.set('license_type', 'mit')
  body.set('files[0]', new Blob([artifact.input], { type: 'application/json' }), 'standard-input.json')
  return body
}

export function explorer(request: typeof fetch = fetch, wait: (ms: number) => Promise<void> = delay) {
  let last = -Infinity
  async function call(url: string, body?: FormData) {
    const interval = 5_300 - (performance.now() - last)
    if (interval > 0) await wait(interval)
    last = performance.now()
    return request(url, {
      method: body ? 'POST' : 'GET',
      body, redirect: 'error', signal: AbortSignal.timeout(12_000),
    })
  }
  return async (address: Address, artifact: Artifact) => {
    const url = base + address
    try {
      let submitted = false
      for (let i = 0; i < 9; i++) {
        const response = await call(url)
        if (response.ok) {
          const info = await response.json() as {
            is_verified: boolean; is_partially_verified?: boolean; name: string; compiler_version: string
          }
          if (info.is_verified && !info.is_partially_verified && info.name === artifact.name &&
            info.compiler_version.replace(/^v/, '') === compiler.slice(1)) return true
        }
        if (!submitted && (response.ok || response.status === 404)) {
          const post = await call(url + '/verification/via/standard-input', standardInput(artifact))
          if (post.ok || post.status === 409) submitted = true
          else if (post.status !== 404 && post.status !== 429) break
        }
      }
    } catch { /* Keep the deployed address. A later run can verify without spending gas. */ }
    return false
  }
}
