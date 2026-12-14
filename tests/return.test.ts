import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { hall,mine,type PanelState } from '../src/ui/panels.ts'
import { respond } from '../src/echo/tools.ts'
import { sum } from '../src/core/dna.ts'

test('memory handles a short return and a collapse with no additional ore',()=>{
  const g=new DigGame(fresh(8556),true)
  g.jump(5)
  const h={lost:false,floor:1,seconds:1,count:1,bonus:0,assisted:false}
  g.p.history.push(h)
  const first=respond(g,'memory').message
  assert.match(first.en,/1 second\b/)
  assert.match(first.en,/1 piece\b/)
  assert.doesNotMatch(first.th+first.en,/\b0\b/)
  h.lost=true
  const failed=respond(g,'memory').message
  assert.doesNotMatch(failed.th+failed.en,/\b0\b/)
  h.bonus=1
  assert.match(respond(g,'memory').message.en,/1 piece\b/)
})

const ui=(g:DigGame)=>({g,wide:false,prefs:{lang:'en'},net:{state:{status:'offline',address:'',pending:0}}} as unknown as PanelState)
function fall(){
  const g=new DigGame(fresh(34889),true)
  g.jump(5)
  g.air=g.reserve*.52
  g.bag.fill(0);g.bag[0]=5;g.shadow=2
  g.climb()
  for(let i=0;i<60 && g.phase==='return';i++)g.tick(1/30)
  assert.equal(g.phase,'collapse')
  return g
}
test('an underfunded ascent explains the missing reserve and exact odd loss, and offers immediate retry',()=>{
  const g=fall()
  const html=mine(ui(g))
  assert.match(html,/enough air for the lift/i)
  assert.match(html,/Lost 4/)
  assert.match(html,/Kept 3/)
  assert.match(html,/data-do="retry"/)
  assert.equal(g.failure,'lift')
})
test('retry settles exactly once before starting the next dive, even with a double press',()=>{
  const g=fall()
  const n=g.p.dives,before=sum(g.p.stock)+g.p.shadows
  const x=g.x,y=g.y
  g.retry()
  g.retry()
  assert.equal(g.p.dives,n+1)
  assert.deepEqual(g.p.marks[0],{x,y,dive:n+1})
  assert.equal(g.p.history[0].lost,true)
  assert.equal(g.p.history[0].count,3)
  assert.equal(sum(g.p.stock)+g.p.shadows,before+3)
  assert.equal(g.phase,'mine')
  assert.equal(g.failure,null)
  assert.equal(g.events.filter(e=>e.type==='bank').length,1)
})
test('an empty pack never claims that half the haul is missing, and a fresh dive forgets the old lift',()=>{
  const g=fall()
  for(let i=0;i<80;i++)g.tick(1/30)
  g.dive(false)
  g.air=.02
  g.dig(0,1)
  assert.equal(g.phase,'collapse')
  assert.equal(g.failure,'strike')
  assert.match(mine(ui(g)),/Nothing lost/)
  assert.doesNotMatch(mine(ui(g)),/half|lift/i)
})
test('a phone in offline mode can audition the latest local tool with the same lit notes as desktop',()=>{
  const g=new DigGame(fresh(23847),true)
  g.jump(8)
  for(let i=0;i<120;i++)g.tick(1/30)
  g.hall()
  const html=hall(ui(g))
  assert.match(html,/class="listening-stand"/)
  assert.match(html,/data-source="device"/)
  assert.match(html,/data-note=/)
  assert.equal(html.match(/data-do="sound-pick"/g)?.length,1)
})