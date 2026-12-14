import { requestLimit } from '../network.ts'

const revision = /^[a-zA-Z0-9_-]{6,80}$/

/** One comparison per interval on visible clients. Network failures do not
 * block input, erase a previously detected release or cause reload loops. */
export function releaseCheck(current: string, offer: (changed: boolean) => void,
  request: typeof fetch = fetch, clock: () => number = Date.now) {
  let earliest = 0
  let checking = false
  let changed = false
  return async () => {
    if (!revision.test(current) || checking || clock() < earliest) return
    earliest = clock() + 60_000
    checking = true
    try {
      const response = await request('/version.json', {
        cache: 'no-store', credentials: 'omit', redirect: 'error', signal: requestLimit(4000),
      })
      if (!response.ok || !response.headers.get('content-type')?.startsWith('application/json')) return
      const next = (await response.json())?.id
      if (typeof next !== 'string' || !revision.test(next)) return
      if ((next !== current) !== changed) {
        changed = next !== current
        offer(changed)
      }
    } catch { /* Keep this session on the current immutable graph. */ }
    finally { checking = false }
  }
}

export function watchRelease(current: string, offer: (changed: boolean) => void) {
  const compare = releaseCheck(current, offer)
  const check = () => { if (!document.hidden && navigator.onLine !== false) void compare() }
  const timer = setInterval(check, 3 * 60_000)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
  check()
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('online', check)
  }
}
