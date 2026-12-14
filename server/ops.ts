import type { IncomingMessage, ServerResponse } from 'node:http'

type Outcome = 'ok' | 'blocked' | 'fallback' | 'retry' | 'rejected' | 'read-only' | 'error'
type Bucket = { requests: number; errors: number; degraded: number; total: number; samples: number[] }
type Writer = (line: string) => void

const outcomes = new WeakMap<ServerResponse, Outcome>()
export function mark(res: ServerResponse, outcome: Outcome) { outcomes.set(res, outcome) }

const routes = new Map([
  ['/api/session', 'Session'],
  ['/api/chain/hall', 'Hall'], ['/api/chain/relay', 'Relay'], ['/api/audio/echo', 'Echo'],
  ['/api/audio/status', 'Audio status'], ['/api/audio/birth', 'Birth'], ['/api/audio/replay', 'Replay'],
  ['/api/agent/status', 'Agent status'], ['/api/agent/session', 'Agent session'],
  ['/api/local-voice/play', 'Local voice'], ['/healthz', 'Health'], ['/ops/', 'Operations'],
])

function group(url = '') {
  const path = url.split('?')[0]
  return routes.get(path) ?? (path.startsWith('/api/audio/clip/') ? 'Clip' :
    path.startsWith('/api/') ? 'Other API' : 'Static')
}

type Budget = {
  day: string; label: string; used: bigint; cap: bigint; held: bigint; events: number; note: string
}

async function budgets() {
  const audio = async (): Promise<Budget> => {
    const { CreditBook } = await import('./audio/ledger.ts')
    const data = await new CreditBook().summary()
    return {
      day: data.day, label: 'ElevenLabs credits', used: BigInt(data.charged), cap: BigInt(data.cap),
      held: BigInt(data.held), events: data.count, note: data.blocked ? 'New requests disabled' : 'Conservative debits',
    }
  }
  const gas = async (): Promise<Budget> => {
    const [{ deployment }, { dailyCap, usage }] = await Promise.all([import('./chain/deployment.ts'), import('./chain/budget.ts')])
    const hall = deployment()
    const data = hall ? (await import('./chain/kub.ts')).gasSummary(hall.relayer) : usage(undefined, dailyCap(), Date.now())
    const info = data.units + ' gas used' + (data.uncertain ? '. Uncertain fees retained.' : '')
    return {
      day: data.day, label: 'KUB Testnet fees in tKUB', used: data.charged + data.held, cap: data.capWei,
      held: data.held + data.uncertain, events: data.count, note: hall ? info : 'No Hall installed',
    }
  }
  return Promise.all([audio().catch(() => null), gas().catch(() => null)])
}

function budget(data: Budget | null, gas: boolean) {
  if (!data) return '<section><h2>' + (gas ? 'KUB Testnet' : 'ElevenLabs') +
    '</h2><p role="alert">Ledger unavailable. Check the private volume before enabling writes.</p></section>'
  const number = (amount: bigint) => {
    if (!gas) return amount.toString()
    const padded = amount.toString().padStart(19, '0')
    return (padded.slice(0, -18) + '.' + padded.slice(-18)).replace(/\.?0+$/, '')
  }
  const ratio = data.cap ? Number(data.used * 1000n / data.cap) / 10 : 0
  const warning = !data.cap ? 'Daily spending disabled' : ratio >= 100 ? 'Daily limit reached' :
    ratio >= 80 ? 'At least 80% of the daily allowance has been used.' : ''
  return '<section><h2>' + data.label + '</h2><strong>' + number(data.used) + ' of ' + number(data.cap) +
    '</strong><meter min="0" max="100" value="' + Math.min(ratio, 100) + '"></meter>' +
    (warning ? '<p role="alert">' + warning + '</p>' : '') +
    '<small>Day ' + data.day + '<br>Entries ' + data.events + '<br>Held ' + number(data.held) +
    '<br>' + data.note + '</small></section>'
}

/** Only fixed labels and numeric summaries enter the bounded event buffer or the optional JSON sink. */
export class Operations {
  private readonly rows = new Map<string, Bucket>()
  private readonly recent: string[] = []
  private readonly started = new Date().toISOString()
  constructor(private readonly sink?: Writer) {}

  watch(req: IncomingMessage, res: ServerResponse) {
    const route = group(req.url)
    const start = performance.now()
    let done = false
    const report = (status: number) => {
      if (done) return
      done = true
      const result = outcomes.get(res) ?? (status >= 500 ? 'error' : status >= 400 ? 'blocked' : 'ok')
      const ms = Math.round((performance.now() - start) * 1000) / 1000
      const row = this.rows.get(route) ?? { requests: 0, errors: 0, degraded: 0, total: 0, samples: [] as number[] }
      row.samples[row.requests % 128] = ms
      row.requests++
      row.total += ms
      const error = status >= 400 || result === 'retry' || result === 'error' || result === 'rejected'
      if (error) row.errors++
      if (result === 'fallback' || result === 'read-only') row.degraded++
      this.rows.set(route, row)
      if (!error && (route === 'Static' || route === 'Health' || route === 'Operations')) return
      const line = JSON.stringify({ time: new Date().toISOString(), route, status, result, ms })
      if (this.recent.length === 12) this.recent.shift()
      this.recent.push(line)
      try { this.sink?.(line) } catch { /* A failed log sink cannot take down the game. */ }
    }
    res.once('finish', () => report(res.statusCode))
    res.once('close', () => report(499))
  }

  async page(read: () => Promise<(Budget | null)[]> = budgets) {
    const [audio, gas] = await read()
    const rows = Array.from(this.rows, ([route, row]) => {
      const sorted = [...row.samples].sort((a, b) => a - b)
      const p95 = sorted[Math.ceil(sorted.length * .95) - 1]
      return '<tr><th>' + route + '</th><td>' + row.requests + '</td><td>' + row.errors + '</td><td>' +
        row.degraded + '</td><td>' + (row.total / row.requests).toFixed(2) + '</td><td>' + p95.toFixed(2) + '</td></tr>'
    }).join('')
    return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Let’s Dig foundry log</title><style>' +
      '*{box-sizing:border-box}body{background:#141719;color:#f5eacf;margin:5vh auto;padding:0 4vw;max-width:1120px;font:16px/1.55 Georgia,serif}' +
      'h1,h2{margin:1em 0 .3em}h1{font-size:clamp(2.2rem,6vw,4.6rem);line-height:1}h2{font-size:1.35em;color:#eac78d}' +
      'article{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:18px;margin-top:2em}' +
      'section{border-block:3px double #bb9257;background:#232528;padding:0 18px 18px}strong{font:700 1.25rem monospace;overflow-wrap:anywhere}' +
      'meter{display:block;width:100%;height:22px;accent-color:#98dbba;margin-block:6px}small{color:#c9bdab}p[role=alert]{color:#ffb378;font-weight:bold}' +
      'div{overflow:auto}table{border-collapse:collapse;width:100%;text-align:right}th:first-child{text-align:left}th,td{padding:.45em;border-bottom:1px solid #655740}' +
      'td,pre{font:14px/1.7 ui-monospace,Consolas,monospace}pre{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#9de3c6}</style>' +
      '<h1>Foundry log</h1><small>Local operator view for Let’s Dig<br><a href="/ops/">Refresh</a></small>' +
      '<article>' + budget(audio, false) + budget(gas, true) + '</article>' +
      '<p>Limits reset at midnight in Bangkok. Reservations include uncertain requests.</p>' +
      '<h2>Requests since restart</h2><small>Started ' + this.started + '<br>Times are in milliseconds. The 95th percentile uses the last 128 samples per route.</small>' +
      '<div><table><tr><th>Route</th><th>Requests</th><th>Errors</th><th>Degraded</th><th>Mean</th><th>p95</th></tr>' +
      rows + '</table></div><h2>Recent events</h2><pre>' + (this.recent.join('\n') || 'No API activity yet.') + '</pre></html>'
  }
}
