import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { shop,forge,type PanelState } from '../src/ui/panels.ts'

function counter(l:string){
  const g=new DigGame(fresh(9281),true)
  g.jump(6)
  return {g,prefs:{lang:l}} as PanelState
}

test('the purse counts up without temporarily changing fixed sale and upgrade prices',()=>{
  const data=counter('th')
  const markup=shop(data)
  assert.equal(markup.match(/data-value="coins"/g)?.length,1)
  assert.match(markup,/data-value="coins">0</)
  data.g.sell()
  assert.ok(data.g.p.coins>0)
  assert.ok(shop(data).includes('data-value="coins">'+data.g.p.coins+'<'))
})
test('an empty counter and a one-piece alloy show the missing amount and a real route back to the mine',()=>{
  for(const l of ['th','en']){
    const data=counter(l)
    data.g.p.stock.fill(0)
    data.g.p.flawless.fill(0)
    data.g.p.shadows=0
    assert.match(shop(data),/data-do="mineagain"/)
    data.g.p.stock[0]=1
    data.g.forge()
    const f=forge(data)
    assert.ok(f.includes(l==='th'?'ขาดอีก 2 ชิ้น':'Need 2 more'))
    assert.match(f,/data-do="mineagain"/)
    assert.match(f,/data-do="fire"[^>]*disabled/)
  }
})
