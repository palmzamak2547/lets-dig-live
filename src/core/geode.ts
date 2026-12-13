import { hash } from './dna.ts'
import { BOTTOM, WIDTH, at, floorAt, stratumAt } from './mine.ts'

// The rock's grid address determines both the shell and its contents.
// The geode is removed from the mine when dug, not when it is opened.
export function isGeode(seed:number,x:number,y:number){
  if(y<12 || y>=BOTTOM)return false
  return x===0 && [15,31,53,88,116,148,182,204].includes(y) ||
    hash(seed ^ Math.imul(at(x,y),198491317))%61===17
}
export function contents(seed:number,cell:number){
  const row=Math.floor(cell/WIDTH)
  const zone=stratumAt(row)
  // Keep Last Light out of geodes. Only a deep vein can supply it.
  const count=zone===2?3:4
  const key=hash(seed^Math.imul(3422971,cell)^0x4f1bbcdc)
  const ore=zone*4+key%count
  return {cell,zone,key,ore,floor:floorAt(row),amount:2+(key>>>19)%3,count}
}
export type Geode = ReturnType<typeof contents>
export type Opened = Geode & {bonus:boolean}
