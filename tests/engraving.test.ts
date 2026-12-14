import assert from 'node:assert/strict'
import {test} from 'node:test'
import {nameOf,ORES,type DNA} from '../src/core/dna.ts'
import {pageFor} from '../src/chain/cache.ts'

const ore=(i:number):DNA=>({version:2,form:0,seed:3,grade:3,alloy:ORES.map((_,j)=>i===j?16:0)})
const names=ORES.flatMap((_,i)=>Array.from({length:32},(_,k)=>nameOf(ore(i),k)))
test('the two repeated nouns read naturally across all 384 Thai names',()=>{
  assert.equal(names.find(n=>n.en==='Rainfall')?.th,'ม่านพิรุณ')
  assert.equal(names.find(n=>n.en==='Lightweaver')?.th,'ผู้ทอแสง')
  assert.equal(new Set(names.map(n=>n.th)).size,384)
  assert.equal(new Set(names.map(n=>n.en)).size,384)
})
test('the Hall keeps the exact historic engraving while validating the whole pair',()=>{
  const owner='0x1111111111111111111111111111111111111111'
  function page(i:number,en:string,th:string){
    return pageFor(owner,{picks:[{name:{th,en},tokenId:12,owner,dna:ore(i),block:288,url:''}],dives:[],cached:true,block:299,
      page:0,pages:1,totalPicks:1,totalDives:0,totalFirsts:0,totalMarkers:0,firsts:[],markers:[],readAt:42})
  }
  for(const [i,en,old,fresh] of [[6,'Rainfall','สายฝนแห่งสายฝน','ม่านพิรุณ'],[11,'Lightweaver','ผู้ทอแสงแห่งแสง','ผู้ทอแสง']] as const){
    assert.equal(page(i,en,old)?.picks[0].name.th,old)
    assert.equal(page(i,en,fresh)?.picks[0].name.th,fresh)
    assert.equal(page(i,en,old+'x'),undefined)
    assert.equal(page(1,en,old),undefined)
    assert.equal(page(i,'Dewwake',fresh),undefined)
  }
})
