import test from 'node:test'
import assert from 'node:assert/strict'
import { ChainClient } from '../src/chain/index.ts'
import { mainRecording } from '../src/chain/main-song.ts'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { BEAT } from '../src/core/beat.ts'
import { at, newShaft, blockSeed, ROCK, SEAL, EMPTY, RIDGE } from '../src/core/mine.ts'
import { capture, resume } from '../src/storage/run.ts'

const {block,hash}=mainRecording
const source={block,hash}
function start(grade=0){
  const p=fresh(42)
  if(grade){
    p.picks.push({dna:{version:1,form:0,grade,seed:1,alloy:[16,0,0,0]},reroll:0})
    p.equipped=0
  }
  const g=new DigGame(p)
  g.phaseTo('camp')
  g.nextBlock=source
  g.dive()
  return g
}
test('the first block pays only at zero HP and ordinary forged cuts take half as many swings',()=>{
  for(const [grade,timed,hits] of [[0,0,4],[0,1,3],[1,0,2],[1,1,1]]){
    const g=start(grade)
    for(let i=0;i<hits;i++){
      assert.equal(g.targetHealth!.max,4)
      if(!timed&&!grade)assert.equal(g.targetHealth!.remaining,4-i)
      assert.equal(g.y,0)
      assert.equal(g.bag[0],0)
      g.time=(i+(timed?0:.5))*BEAT
      g.dig(0,1)
    }
    assert.equal(g.y,1)
    assert.ok(g.bag[0]>0)
    assert.equal(g.targetHealth!.remaining,4)
  }
})
test('aim and recovery preserve each vein separately, even when a new block arrives',()=>{
  const g=start()
  g.grid[at(0,1)]=EMPTY
  g.y=g.deepest=1
  g.time=BEAT/2
  g.dig(0,1)
  g.time+=BEAT
  const before=g.targetHealth
  g.dig(1,0)
  g.dir={x:0,y:1}
  assert.deepEqual(g.targetHealth,before)
  const saved=capture(g)
  const restored=new DigGame(structuredClone(g.p))
  restored.nextBlock={block:block+1,hash:mainRecording.digest}
  resume(restored,saved)
  assert.deepEqual(restored.shaft?.source,source)
  assert.deepEqual(restored.grid,g.grid)
  assert.deepEqual(restored.targetHealth,before)
  for(const tile of [EMPTY,RIDGE,SEAL,ROCK]){
    restored.grid[at(0,2)]=tile
    assert.equal(!!restored.targetHealth,tile===ROCK)
  }
  saved.shaft!.source!.hash='0x0'
  assert.throws(()=>resume(new DigGame(g.p),saved))
})
test('the same KUB hash and turn replay across profiles. A changed hash or turn remixes veins',()=>{
  const a=newShaft(fresh(4),0,0,source)
  assert.deepEqual(a,newShaft(fresh(9),0,0,source))
  assert.notDeepEqual(a,newShaft(fresh(4),1,0,source))
  for(const i of [2,65]){
    const changed={block,hash:hash.slice(0,i)+(hash[i]==='2'?'1':'2')+hash.slice(i+1)}
    assert.notEqual(blockSeed(source),blockSeed(changed))
    const b=newShaft(fresh(4),0,0,changed)
    assert.ok(a.some((id,j)=>id>=0&&id!==b[j]&&b[j]>=0))
  }
})
test('survey rejects changed digests, offline replies and wrong networks without interrupting the Hall',async()=>{
  for(const raw of [mainRecording,{...mainRecording,hash:mainRecording.digest},{...mainRecording,network:25925},null]){
    const client=new ChainClient(()=>assert.fail('survey must be silent'),undefined,async url=>{
      assert.equal(url,'/api/chain/mainnet?song=mainnet')
      if(!raw)throw Error('offline')
      return Response.json(raw)
    })
    assert.deepEqual(await client.oreBlock(),raw===mainRecording?source:undefined)
    assert.equal(client.state.main,undefined)
  }
})
