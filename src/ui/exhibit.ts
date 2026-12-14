import { wordList } from '../core/words.ts'
import { packDNA } from '../chain/codec.ts'
import type { HallPage } from '../chain/protocol.ts'
import { nameOf, ORES, type DNA } from '../core/dna.ts'
import type { Text } from '../core/lines.ts'
import type { Pick } from '../core/profile.ts'

export type Exhibit = {
  dna: DNA
  name: Text
  source: 'device'|'pick'|'first'
  number?: number
  row?: number
}

/** Selection stays attached to a recipe when a newly mined block reorders
 * the Hall. A local tool is a separate listening station, never a Hall row. */
export function instrument(archive:boolean, local?:Pick, page?:HallPage, selected?:string):Exhibit|undefined {
  const items=archive?page?.firsts:page?.picks
  if(!items?.length){
    if(!archive && local && !page?.totalPicks)
      return {dna:local.dna,name:nameOf(local.dna,local.reroll),source:'device'}
    return
  }
  const row=selected?Math.max(0,items.findIndex(p=>packDNA(p.dna)===selected)):0
  const item=items[row]
  const token=!archive&&page?.picks[row]
  if(token)return {source:'pick',name:token.name,dna:token.dna,number:token.tokenId,row}
  const notes=ORES.flatMap((o,i)=>item.dna.alloy[i]?[o.note]:[])
  return {source:'first',name:{en:wordList(notes,'en'),th:wordList(notes,'th')},number:item.block,dna:item.dna,row}
}
