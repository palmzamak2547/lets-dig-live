import test from 'node:test'
import assert from 'node:assert/strict'
import { instrument } from '../src/ui/exhibit.ts'
import { nameOf, ORES, type DNA } from '../src/core/dna.ts'
import { packDNA } from '../src/chain/codec.ts'
import type { HallPage } from '../src/chain/index.ts'
import { hallReplies, HALF } from '../src/audio/score.ts'

const a:DNA={version:1,form:0,seed:9,grade:4,alloy:[7,6,3,0]}
const b:DNA={version:2,form:2,seed:3,grade:3,alloy:[1,1,3,1,0,2,0,0,1,0,6,1]}
const local={dna:a,reroll:17}
const page=():HallPage=>({
  picks:[],dives:[],firsts:[],markers:[],totalPicks:0,totalDives:0,totalFirsts:0,totalMarkers:0,
  page:0,pages:1,cached:false,block:6,readAt:123,
})

test('an equipped pick can be heard offline without creating a Hall entry or discovery',()=>{
  const empty=page()
  for(const state of [undefined,empty]){
    assert.equal(instrument(false,undefined,state),undefined)
    const item=instrument(false,local,state)
    assert.equal(item?.source,'device')
    assert.deepEqual(item?.name,nameOf(a,17))
    assert.equal(item?.row,undefined)
    assert.equal(instrument(true,local,state),undefined)
  }
  assert.deepEqual(empty,page())
  assert.equal(instrument(false,local,{...empty,page:1,totalPicks:2}),undefined)
})

test('Hall selection follows exact DNA across refresh, cache, firsts and pagination',()=>{
  const listed={...page(),totalPicks:2,picks:[a,b].map((dna,i)=>({
    tokenId:12+i,owner:'unit-test',dna,block:5+i,url:'',name:nameOf(dna,7),
  }))}
  const chosen=packDNA(b)
  const item=instrument(false,local,listed,chosen)
  assert.equal(item?.row,1)
  assert.equal(item?.number,13)
  assert.deepEqual(item?.name,nameOf(b,7))
  const cached={...listed,picks:listed.picks.toReversed(),cached:true}
  assert.equal(instrument(false,local,cached,chosen)?.row,0)
  const other={...cached,picks:cached.picks.slice(1)}
  assert.equal(instrument(false,local,other,chosen)?.number,12)
  const archive={...listed,totalFirsts:1,firsts:[{owner:'unit-test',block:4,url:'',dna:a}]}
  assert.equal(instrument(true,local,archive)?.source,'first')
  assert.equal(instrument(true,local,archive)?.number,4)
  assert.equal(instrument(true,local,archive)?.name.th,'C4 · E4 · G4')
})

test('each applied mineral gets one timed reply at the recorded pitch after the strike',()=>{
  for(const dna of [a,b,{...a,alloy:[16,0,0,0]}]){
    const v=hallReplies(dna)
    assert.deepEqual(v.map(n=>n.id),ORES.flatMap((_,i)=>dna.alloy[i]?['ore'+i]:[]))
    assert.ok(v.every((n,i)=>n.rate===1 && n.gain>0 && n.delay===HALF*(3+i*(v.length>4?1:2))))
    assert.ok(v.at(-1)!.delay<=3.01)
  }
  assert.deepEqual(hallReplies({...b,grade:0}),[])
})
