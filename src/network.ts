/** Older embedded web views can fetch with a signal but lack the newer
 * timeout and any helpers. Keep the same deadlines on those engines. */
export function requestLimit(ms: number, stop?: AbortSignal): AbortSignal {
  if (stop?.aborted) return stop
  if (typeof AbortSignal.timeout === 'function' && (!stop || typeof AbortSignal.any === 'function')) {
    const timer = AbortSignal.timeout(ms)
    return stop ? AbortSignal.any([stop, timer]) : timer
  }
  const controller = new AbortController()
  const abort = () => {
    clearTimeout(timer)
    stop?.removeEventListener('abort', abort)
    controller.abort()
  }
  const timer = setTimeout(abort, ms)
  stop?.addEventListener('abort', abort, { once: true })
  return controller.signal
}
