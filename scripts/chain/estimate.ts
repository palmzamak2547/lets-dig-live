import { formatEther, formatGwei } from 'viem'

// Measured on the Paris fixture. Keep in sync with docs/CHAIN.md when the bytecode changes.
const sample = {
  Probe: 78_931,
  Hall: 4_180_738,
  'Hidden smoke': 249_857,
  'Public v2 etch': 278_360,
  'World First': 114_371,
  'Safe best with Last Light': 184_147,
  'Signed wallet release': 111_109,
}

export function estimate(priceWei: bigint) {
  const row = (action: string, gas: number) => ({ action, gas, tKUB: formatEther(BigInt(gas) * priceWei) })
  const typical = Object.entries(sample).map(([name, gas]) => row(name, gas))
  const total = row('Sample total', typical.reduce((sum, entry) => sum + entry.gas, 0))
  const variants = [
    row('Regular marker', 80_823), row('Lost with partial allocation', 81_981), row('Legacy best', 89_787),
  ]
  return { gwei: formatGwei(priceWei), typical, total, variants }
}
