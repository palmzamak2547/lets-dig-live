import { CHIME_FLOORS, BRASS_FLOORS } from '../core/mine.ts'
import type { Text, LineId } from '../core/lines.ts'

export type EchoFacts = {
  kind: 'haul' | 'memory'
  floor: number
  coins: number
  collapsed: boolean
}

/** A real sale or previous landing chooses a matching recorded line when
 * there is no timely network response. Never read an invented amount or floor. */
export function recordedRemark({ kind, floor, coins, collapsed }: EchoFacts): LineId {
  if (kind === 'haul') return !coins ? 'emptyStall' : coins >= 20 ? 'rich' : 'poor'
  if (collapsed) return 'lost'
  return floor > BRASS_FLOORS ? 'backHush' : floor > CHIME_FLOORS ? 'backBrass' : 'backSafe'
}

export function echoWords({ kind, floor, coins, collapsed }: EchoFacts): Text {
  if (kind === 'memory') {
    if (collapsed) {
      return {
        th: 'คราวก่อนอากาศหมดที่ชั้น ' + floor + ' คราวนี้กดกลับค่ายก่อนอากาศหมดก็ปลอดภัยครับ',
        en: 'You ran out of air on floor ' + floor + '. Choose Ascend before your air runs out and you’re safe.'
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
