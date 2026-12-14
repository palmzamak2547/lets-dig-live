import { mkdir, writeFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { Monitor, check, publicOrigin, reason, target } from './network.ts'
import { Seat } from './seat.ts'

/** The public run has no user-supplied rate, request path, duration or
 * concurrency parameters. The only alternative is the loopback test fixture. */
async function measure(fixture: number | null) {
  const local = fixture !== null
  const seats = local ? 2 : 20
  const duration = local ? 4_000 : 600_000
  const monitor = new Monitor()
  const players = Array.from({ length: seats }, (_, i) => new Seat(i, monitor, fixture ?? undefined))
  const errors: string[] = []
  const started = performance.now()
  const startUtc = new Date().toISOString()
  const setup = async (fn: (s: Seat) => Promise<void>) => {
    const results = await Promise.allSettled(players.map(fn))
    for (const result of results) if (result.status === 'rejected') errors.push(reason(result.reason))
  }
  await setup(player => player.open())
  if (!errors.length && new Set(players.map(p => p.version)).size !== 1) errors.push('inconsistent release')
  if (!errors.length) await setup(player => player.begin())
  const barrier = performance.now()
  const playing = errors.length === 0
  let elapsed = 0, longestPoll = 0, minute = 0
  if (playing) {
    try {
      while (elapsed < duration) {
        const now = performance.now() - barrier
        longestPoll = Math.max(longestPoll, now - elapsed)
        elapsed = now
        const clock = Math.min(600, elapsed * 600 / duration)
        for (const player of players) player.advance(clock)
        if (!local && Math.floor(clock / 60) > minute) {
          minute++
          console.log({ minute, laps: players.reduce((n, seat) => n + seat.player.facts.laps, 0),
            requests: monitor.samples.length, failures: monitor.samples.filter(s => s.failure).length })
        }
        if (elapsed < duration) await wait(Math.min(local ? 10 : 50, duration - elapsed))
      }
    } catch { errors.push('gameplay invariant') }
  }
  const rows = await Promise.all(players.map(player => player.finish()))
  const traffic = monitor.summary()
  if (traffic.distinctDeviceCookies !== seats) errors.push('device count')
  if (traffic.apiRequests > 1000 || monitor.active) errors.push('request bound')
  const ok = playing && !errors.length && rows.every(row => row.ok) && elapsed >= duration && !traffic.failed
  return {
    ok, startUtc, endUtc: new Date().toISOString(), pid: process.pid,
    target: local ? 'loopback fixture' : publicOrigin, release: players[0].version,
    method: local ? 'accelerated local check only' : 'real-time Story rules with independent HTTP sessions',
    limitations: 'Shared client IP. No graphics, browser tabs, wallet, paid generation or on-chain writes.',
    simultaneousPlayers: playing ? players.length : 0, requiredPlaySeconds: duration / 1000,
    setupSeconds: +((barrier - started) / 1000).toFixed(3), concurrentPlaySeconds: +(elapsed / 1000).toFixed(3),
    totalSeconds: +((performance.now() - started) / 1000).toFixed(3), longestSchedulerGapMs: +longestPoll.toFixed(1),
    clientPeakRssBytes: process.resourceUsage().maxRSS * 1024, laps: rows.reduce((n, player) => n + player.laps, 0),
    actions: rows.reduce((n, player) => n + player.actions, 0), errors, traffic, players: rows,
  }
}

export function fixtureCheck(port: number) {
  check(Number.isInteger(port) && port > 0 && port <= 65535, 'loopback fixture required')
  return measure(port)
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const origin = target(process.argv.slice(2))
  console.log({ pid: process.pid, origin, players: 20, durationSeconds: 600 })
  const result = await measure(null)
  const directory = 'work/live/load'
  await mkdir(directory, { recursive: true })
  const report = directory + '/players.json'
  await writeFile(report, JSON.stringify(result, null, 2) + '\n')
  const { requests, apiRequests, failed, transferredBodyBytes, p50ms, p95ms } = result.traffic
  console.log({ report, ok: result.ok, seconds: result.concurrentPlaySeconds, players: result.simultaneousPlayers,
    requests, apiRequests, failed, transferredBodyBytes, p50ms, p95ms, laps: result.laps, errors: result.errors })
  if (!result.ok) process.exitCode = 1
}
