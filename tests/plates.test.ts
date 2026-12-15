import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { DigGame, MAX_MIX } from '../src/core/game.ts'
import { stats } from '../src/core/dna.ts'
import { fresh } from '../src/core/profile.ts'
import { birth,camp,shop,forge,type PanelState } from '../src/ui/panels.ts'
import { platePose,pressAt,setPlate } from '../src/ui/press.ts'

test('each moving panel stays inside its resting bounds on approach, rebound and exit from every corner',()=>{
  for(const [w,h] of [[390,540],[390,700],[1366,260],[300,600],[370,760],[320,980],[736,288],[590,710],[216,1000]]){
    for(const x of [-.75,-.2,0,.2,.5])for(const y of [-.5,-.2,0,.2,.5]){
      for(const timeline of [[.54,.055,-.016,.005,0],[0,.09,.81]]){
        for(let i=1;i<timeline.length;i++)for(let frame=0;frame<=32;frame++){
          const start=platePose(x,y,timeline[i-1]),end=platePose(x,y,timeline[i])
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

test('phone sheets keep their CSS centring while fading from a lower corner',t=>{
  for(const [name,value] of [['innerWidth',390],['innerHeight',844]] as const){
    const saved=Object.getOwnPropertyDescriptor(globalThis,name)
    t.after(()=>{if(saved)Object.defineProperty(globalThis,name,saved);else Reflect.deleteProperty(globalThis,name)})
    Object.defineProperty(globalThis,name,{value,configurable:true})
  }
  for(const sheet of ['forge-panel','shop-panel','geode-panel','hall.panel','settings']){
    const effects:Array<{keys:Keyframe[];options:KeyframeAnimationOptions}>=[]
    const panel={
      matches:(select:string)=>select.split(',').includes('.'+sheet),
      animate:(keys:Keyframe[],options:KeyframeAnimationOptions)=>effects.push({keys,options}),
    }
    pressAt(374,790)
    setPlate({querySelector:()=>panel} as unknown as HTMLElement,true)
    const movement=effects.find(e=>e.keys[0].transform)
    const fade=effects.find(e=>e.keys[0].opacity!==undefined)
    assert.ok(movement&&fade,sheet)
    assert.equal(movement.options.composite,'add')
    assert.equal(fade.options.composite,undefined)
    assert.equal(movement.options.duration,151)
    assert.equal(fade.options.duration,movement.options.duration)
    assert.deepEqual(movement.keys.map(k=>k.offset),fade.keys.map(k=>k.offset))
    assert.ok(movement.keys.every(k=>!k.translate&&!k.scale&&!k.rotate&&String(k.transform).includes('%')))
    assert.equal(fade.keys.at(-1)?.opacity,1)
  }
})

function counter(l:string){
  const g=new DigGame(fresh(9281),true)
  g.jump(6)
  return {g,prefs:{lang:l}} as PanelState
}

test('earning the melody bonus leaves the first dive objective visible in both languages',()=>{
  for(const lang of ['th','en']){
    const data=counter(lang)
    data.net={state:{}} as PanelState['net']
    data.g.p.met=false
    data.g.nextPingBonus=4
    const intro=camp(data)
    assert.match(intro,lang==='en'?/Bring back 3 pieces of ore/:/ขุดแร่ 3 ชิ้นแล้วกลับค่าย/)
    assert.equal(data.g.nextPingBonus,4)
    data.g.p.met=true
    assert.match(camp(data),lang==='en'?/First Ping range \+4 tiles/:/ระยะสแกนครั้งแรก \+4 ช่อง/)
    data.g.nextPingBonus=1
    assert.match(camp(data),lang==='en'?/\+1 tile<\//:/\+1 ช่อง/)
  }
})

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

test('the forge footer and finished pick dock offer a labelled return to camp without spending ore or losing the pick',()=>{
  for(const lang of ['th','en']){
    const data=counter(lang),g=data.g
    data.net={state:{status:'disabled'},getEtch:()=>undefined,getDiscovery:()=>undefined} as unknown as PanelState['net']
    const label='aria-label="'+(lang==='th'?'กลับค่าย':'Back to camp')+'"'
    g.forge()
    g.p.tuned=true
    const stock=g.p.stock.slice()
    const footer=forge(data).split('<div class="panel-foot">')[1]
    assert.ok(footer.includes(label))
    assert.match(footer,/data-do="back".*data-do="quick".*data-do="hum".*data-do="fire"/)
    g.back()
    assert.equal(g.phase,'camp')
    assert.deepEqual(g.p.stock,stock)
    g.jump(8)
    g.birth()
    const pick=g.pick
    const dock=birth(data).split('<nav class="dock">')[1]
    assert.ok(dock.includes(label))
    assert.match(dock,/data-do="back".*data-do="rename".*data-do="dive".*data-do="hall"/)
    g.back()
    assert.equal(g.phase,'camp')
    assert.equal(g.pick,pick)
  }
})

test('one-piece forecasts match actual grade I mixes across all ores and tools, including costs and lost harmony',()=>{
  const data=counter('en'),g=data.g
  g.p.stock.fill(8)
  g.forge()
  g.mix.fill(0)
  g.mix.fill(1,0,3)
  const signed=(n:number)=>(n>0?'+':'−')+Math.abs(n)
  for(let form=0;form<3;form++){
    g.selectForm(form)
    const base=stats(g.dna(1))
    for(let page=0;page<3;page++){
      g.orePage=page
      const snapshot=JSON.stringify([g.mix,g.p,g.forgeNonce])
      const html=forge(data)
      assert.equal(JSON.stringify([g.mix,g.p,g.forgeNonce]),snapshot)
      assert.match(html,/grade I/)
      assert.equal(html.match(/class="ore-forecast"/g)?.length,4)
      for(let i=4*page;i<4*page+4;i++){
        const markup=html.split('id="forecast-'+i+'">')[1].split('</div>')[0]
        const row=markup.replace(/<[^>]+>/g,'')
        g.adjust(i,1)
        const next=stats(g.dna(1))
        assert.equal(next.gift,base.gift)
        const power=Math.round((next.power-base.power)*100)/100
        const air=Number((Number(next.strikeAir.toFixed(2))-Number(base.strikeAir.toFixed(2))).toFixed(2))
        const beat=Math.round(next.window*1000)-Math.round(base.window*1000)
        if(power)assert.ok(row.includes('Power '+signed(power)),row)
        if(air){
          assert.ok(row.includes('Air use '+signed(air)),row)
          assert.ok(markup.includes('data-benefit="'+(air<0)+'">Air use'),row)
        }
        if(beat)assert.ok(row.includes('Beat '+signed(beat)+' ms'),row)
        if(next.bonus>base.bonus)assert.ok(row.includes('Bonus ore ↑'+Math.round(next.bonus*1000)/10+'%'),row)
        g.adjust(i,-1)
      }
    }
  }
})

test('an empty or full mix explains individual ore strengths while a pure alloy flags unchanged stats',()=>{
  const data=counter('th'),g=data.g
  g.forge()
  g.orePage=0
  g.mix.fill(0)
  assert.match(forge(data),/ตีตรงจังหวะง่ายขึ้น/)
  g.mix[0]=1
  assert.match(forge(data),/ค่าเดิมทุกด้าน/)
  assert.match(forge(data),/แร่เพิ่ม <b>↓/)
  g.mix[0]=MAX_MIX
  assert.match(forge(data),/เอาแร่ออกก่อนเพิ่มชิ้นใหม่/)
  assert.match(forge(data),/ใช้อากาศน้อยลง/)
  assert.doesNotMatch(forge(data),/data-benefit=/)
})
