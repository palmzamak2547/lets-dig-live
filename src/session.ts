import { requestLimit } from './network.ts'

type Signal = 'start' | 'error'

/** Aggregate anonymous play starts and fatal errors only. No exception
 * strings, device data, addresses, guest keys or saves are transmitted. */
export function sessionCounter(request: typeof fetch = fetch) {
  const seen = new Set<Signal>()
  return (kind: Signal) => {
    if (seen.has(kind)) return
    seen.add(kind)
    try {
      void request('/api/session', {
        method: 'POST', mode: 'same-origin', redirect: 'error', credentials: 'same-origin',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind }),
        signal: requestLimit(2500),
      }).catch(() => {})
    } catch { /* A restricted web view must still accept the first strike. */ }
  }
}
