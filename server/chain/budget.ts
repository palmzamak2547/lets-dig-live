/** Daily server limits follow the same Bangkok day as the credit ledger.
 * The on-chain Last Light supply has its own UTC clock. */
export const dayAt = (ms: number) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10)
export function dailyCap(value = process.env.KUB_DAILY_TKUB_CAP) {
  if (!value || !/^(?:0|[1-9]\d{0,10})(?:\.\d{1,18})?$/.test(value)) return 0n
  const [whole, part = ''] = value.split('.')
  return BigInt(whole + part.padEnd(18, '0'))
}

export class ChainFault extends Error {
  constructor(code: string) { super(code) }
}

export type GasDay = { day: string; charged: string; uncertain: string; units: string; count: number }
export type Reservation = { day: string; maxWei: string }
type Ledger = { daily?: GasDay; pending?: Reservation }

const date = (s: string) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s
const wei = (s: string) => typeof s === 'string' && /^(0|[1-9]\d{0,77})$/.test(s)

export function usage(journal: Ledger | undefined, capWei: bigint, ms: number) {
  const day = dayAt(ms)
  const d = journal?.daily
  const p = journal?.pending
  if (d !== undefined && (!d || !date(d.day) || d.day > day || !wei(d.charged) || !wei(d.units) ||
    !wei(d.uncertain) || BigInt(d.uncertain) > BigInt(d.charged) ||
    !Number.isSafeInteger(d.count) || d.count < 0)) throw new ChainFault('journal')
  if (p !== undefined && (!p || !date(p.day) || p.day > day || !wei(p.maxWei) ||
    !BigInt(p.maxWei))) throw new ChainFault('journal')
  const current = d?.day === day ? d : undefined
  const charged = BigInt(current?.charged ?? 0)
  // Pending bytes can still land after midnight. Keep the same hold until a definite receipt.
  const held = BigInt(p?.maxWei ?? 0)
  return {
    day, capWei, charged, held, uncertain: BigInt(current?.uncertain ?? 0),
    units: BigInt(current?.units ?? 0), count: current?.count ?? 0,
  }
}

export function authorize(journal: Ledger, capWei: bigint, maxWei: bigint, ms: number) {
  const current = usage(journal, capWei, ms)
  if (maxWei <= 0n || current.charged + maxWei > capWei) throw new ChainFault('daily-gas')
  return { day: current.day, maxWei: maxWei.toString() }
}

/** One serialized writer replaces the hold with the mined fee, including reverted calls.
 * If another transaction took the nonce, retain the maximum as an uncertain charge. */
export function resolveCharge(journal: Ledger, ms: number, receipt?: { gasUsed: bigint; effectiveGasPrice: bigint }) {
  const current = usage(journal, 0n, ms)
  const units = receipt?.gasUsed ?? 0n
  const debit = receipt ? units * receipt.effectiveGasPrice : current.held
  if (!journal.pending || debit <= 0n || debit > current.held) throw new ChainFault('journal')
  journal.daily = {
    day: current.day, count: current.count + 1, charged: String(current.charged + debit),
    units: String(current.units + units), uncertain: String(current.uncertain + (receipt ? 0n : debit)),
  }
  delete journal.pending
}
