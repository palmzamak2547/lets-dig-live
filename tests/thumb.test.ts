import assert from 'node:assert/strict'
import test from 'node:test'
import { thumbPoint } from '../src/input/thumb.ts'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { entry, lastPage, journalKey } from '../src/ui/journal.ts'

test('the visible thumb cap and four arrow centers use the same viewport geometry',()=>{
  for(const width of [117,120,132.328,168,201])for(const left of [11.25,190,418.3]){
    const box={width,height:width,top:488.3,left}
    const at=(x:number,y:number)=>thumbPoint(box,box.left+width*(.5+x/3),box.top+width*(.5+y/3))
    for(const [x,y,dir] of [[0,1,'ArrowDown'],[0,-1,'ArrowUp'],[-1,0,'ArrowLeft'],[1,0,'ArrowRight']] as const){
      const r=at(x,y)
      assert.equal(r.direction,dir)
      assert.ok(Math.abs(r.x-x)<1e-7&&Math.abs(r.y-y)<1e-7)
      assert.ok(at(x*.48,y*.48).center)
      assert.equal(at(x*.53,y*.53).direction,dir)
      assert.ok(Math.abs(Math.hypot(at(x*1.4,y*1.4).x,at(x*1.4,y*1.4).y)-1)<1e-7)
      assert.deepEqual(at(x*3,y*3),{direction:'',center:false,x:0,y:0})
    }
  }
})
test('minor jitter keeps the selected axis but not a deliberate turn or release',()=>{
  const box={left:0,top:0,width:150,height:150}
  assert.equal(thumbPoint(box,113,115,'ArrowRight').direction,'ArrowRight')
  assert.equal(thumbPoint(box,113,115,'ArrowUp').direction,'ArrowDown')
  assert.equal(thumbPoint(box,113,127,'ArrowRight').direction,'ArrowDown')
  assert.equal(thumbPoint(box,77,75,'ArrowRight').direction,'')
  assert.equal(thumbPoint({...box,width:0},77,75).direction,'')
})
test('a quick turn immediately aims the next hit without allowing an extra step',()=>{
  const g=new DigGame(fresh(123))
  g.phaseTo('camp')
  g.dive()
  g.tick(1)
  for(let i=0;i<4&&g.y===0;i++){g.tick(.32);g.dig(0,1)}
  assert.ok(g.y>0)
  const {x,y,air}=g
  g.dig(-1,0)
  assert.deepEqual(g.dir,{x:-1,y:0})
  assert.deepEqual([g.x,g.y,g.air],[x,y,air])
})
test('the journal follows the current save and never reveals the destination early',()=>{
  const p=fresh(123)
  assert.equal(lastPage(p),0)
  assert.match(entry(p,'th').text,/สามที.*สองที/)
  assert.match(entry(p,'en').text,/three times.*twice/)
  assert.doesNotMatch(JSON.stringify(entry(p,'en')),/dinner/)
  assert.match(entry(p,'th',5).end,/แม่เคาะตอบสองที/)
  for(const [page,floor] of [[2,6],[3,20],[4,36]]){
    for(const lang of ['th','en'] as const)assert.ok(entry(p,lang,page).lead.includes(String(floor)))
  }
  p.dives=1
  assert.equal(lastPage(p),1)
  p.picks.push({dna:{version:1,grade:1,form:0,alloy:[16,0,0,0],seed:123},reroll:1})
  assert.equal(lastPage(p),2)
  for(const n of [1,2,3]){
    p.seals=n
    assert.equal(lastPage(p),2+n)
  }
  for(const lang of ['th','en'] as const){
    assert.equal(new Set(Array.from({length:6},(_,i)=>entry(p,lang,i).title)).size,6)
    assert.ok(journalKey(p,lang,false).includes(entry(p,lang).title))
  }
  assert.equal(lastPage(fresh(123)),0)
})
