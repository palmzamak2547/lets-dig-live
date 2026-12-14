import type { Lang, LineId } from '../core/lines.ts'
import { BRASS_FLOORS, CHIME_FLOORS, FLOORS } from '../core/mine.ts'
import { chamberAt, type Scene } from './score.ts'

export const firstHits = ['anvil', 'hammer', 'beat']
export const voiceId = (line:LineId, lang:Lang) => 'voice.' + line + '.' + lang
const speech = (lang:Lang, ...ids:LineId[]) => ids.map(id => voiceId(id,lang))

/** The strike, title, conversation and first descent share a small working set.
 * Both opening exchanges are hot since these can change at the language button. */
export function opening(lang:Lang) {
  return [
    ...firstHits, 'crackle', 'rock', 'bass', 'ui', 'tick', 'break', 'whoosh',
    'shimmer', 'birth', 'vista', ...speech(lang,'open','who','meet'),
    'foundry','surfaceBed','ping','ore0','ore1','ore2','ore3','cave','mineBed',
    'hurt','breath','static','low','coin',
    ...speech(lang,'ping','strike','perfect','monster','hurt','low','forgeReady','hard','bank','lost'),
    ...speech(lang==='en'?'th':'en','open','who','meet'),
  ]
}

const districts = [
  ['mineBed','cave','ore0','ore1','ore2','ore3'],
  ['brassBed','brassCave','ore4','ore5','ore6','ore7','brassBreak','quench'],
  ['hushBed','hushCave','ore8','ore9','ore10','ore11','hushBreak'],
]
const doors = [
  ['bossBed','break','vista'],
  ['brassBossBed','brassBreak','brassVista'],
  ['hushBossBed','hushBreak','hushVista'],
]

/** Prefetch by reachable scene rather than downloading the other language or
 * the entire score on an idle timer. Anything else can be promoted by ID. */
export function upcoming(scene:Scene, depth:number, lang:Lang) {
  switch(scene) {
    case 'cold': return opening(lang)
    case 'forge': return ['forgeBed','quench','brassBreak', ...speech(lang,'alloy','fire','answer','awaken','etched')]
    case 'shop': return ['forgeBed',...speech(lang,'shop','rich','poor','tank','helper','emptyStall','alloy')]
    case 'surface': return [
      ...speech(lang,'open','who','meet','shop','alloy','again','backSafe','backLost','backBrass','backHush'),
      ...districts[1].slice(2),...districts[2].slice(2),
    ]
    case 'hall':
    case 'birth': return [...districts[1].slice(2),...districts[2].slice(2),...speech(lang,'etched','again')]
    case 'boss':
    case 'mine':
    case 'vista': {
      const zone = chamberAt(depth)
      const plan = [
        ...districts[zone],...speech(lang,'who','meet','ping','strike','perfect','monster','hurt','low','forgeReady','bank','lost','hard'),
      ]
      if(scene!=='mine'||depth >= [CHIME_FLOORS-3, BRASS_FLOORS-4, FLOORS-5][zone]) {
        plan.push(...doors[zone],...speech(lang,'boss',(['vista','below','last'] as const)[zone]))
        if(zone<2)plan.push(...districts[zone+1],voiceId(zone===0?'brass':'hush',lang))
      }
      return plan
    }
  }
}
