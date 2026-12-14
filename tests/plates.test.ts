import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { shop,forge,type PanelState } from '../src/ui/panels.ts'
import { cabinetPose } from '../src/ui/press.ts'

test('settings stays inside its resting bounds on approach, rebound and exit from every corner',()=>{
  for(const [w,h] of [[300,600],[370,760],[320,980],[736,288],[590,710],[216,1000]]){
    for(const x of [-.75,-.2,0,.2,.5])for(const y of [-.5,-.2,0,.2,.5]){
      for(const timeline of [[.54,.055,-.016,.005,0],[0,.09,.81]]){
        for(let i=1;i<timeline.length;i++)for(let frame=0;frame<=32;frame++){
          const start=cabinetPose(x,y,timeline[i-1]),end=cabinetPose(x,y,timeline[i])
          const mix=(a:number,b:number)=>a+(b-a)*frame/32
          const [tx,ty]=start.translate.split(' ').map((v,j)=>mix(parseFloat(v),parseFloat(end.translate.split(' ')[j]))/100)
          const tilt=Math.abs(mix(parseFloat(start.rotate),parseFloat(end.rotate)))*Math.PI/180
          const size=mix(start.scale,end.scale)
          const c=Math.cos(tilt),s=Math.sin(tilt)
          assert.ok(Math.abs(tx)*w+size*(w*c+h*s)/2<=w/2+.001)
          assert.ok(Math.abs(ty)*h+size*(h*c+w*s)/2<=h/2+.001)
        }
      }
    }
  }
})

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
