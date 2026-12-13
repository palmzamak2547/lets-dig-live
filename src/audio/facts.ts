import type { Text } from '../core/lines.ts'

export type EchoFacts = {
  kind: 'haul' | 'memory'
  floor: number
  coins: number
  collapsed: boolean
}

export function echoWords({ kind, floor, coins, collapsed }: EchoFacts): Text {
  if (kind === 'memory') {
    if (collapsed) {
      return {
        th: 'คราวก่อนอากาศหมดที่ชั้น ' + floor + ' เลยนะ คราวนี้เผื่อขากลับด้วยสิครับ',
        en: 'Out of air on floor ' + floor + ' last time. Save a breath for the ride back!'
      }
    }
    return {
      th: 'คราวก่อนถึงชั้น ' + floor + ' คราวนี้จะลงลึกกว่าเดิมไหมครับ',
      en: 'Floor ' + floor + ' last time. Feeling brave enough to go deeper?'
    }
  }
  if (coins === 0) return {
    th: 'ยังไม่มีของมาขายเหรอครับ ไม่เป็นไร เดี๋ยวผมช่วยขุด',
    en: 'Empty pockets? Good thing you’ve got me digging too.'
  }
  if (coins >= 20) return {
    th: 'โอ้โห! ของดีทั้งนั้น ผมให้ ' + coins + ' เหรียญเลยครับ',
    en: 'Oh, that’s a beauty! I’ll give you ' + coins + ' coins for the lot.'
  }
  return {
    th: 'ชุดนี้ได้ ' + coins + ' เหรียญครับ ทีละนิด เดี๋ยวก็พอซื้อถังใหม่',
    en: 'That comes to ' + coins + (coins === 1 ? ' coin.' : ' coins.') + ' Every bit helps.'
  }
}
