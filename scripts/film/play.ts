import { confirmForge } from '../forge-preview.ts'
import assert from 'node:assert/strict'
import { camera } from './camera.ts'
import { player } from '../player.ts'
import { checkpoints } from '../descent.ts'
import { digKey } from '../prod/deep.ts'
import { BEAT,slots } from '../../src/core/beat.ts'
import { SEALS } from '../../src/core/mine.ts'
import { sum } from '../../src/core/dna.ts'

export async function take(id:'run'|'entry'|'brass'|'hush'){
  const p=await player('trailer-'+id)
  const {page,state,key,phase,click,open,wait}=p
  const entry=id==='entry'
  const zone=id==='run'||entry?0:id==='brass'?1:2
  let cam:Awaited<ReturnType<typeof camera>>|undefined
  let ok=false
  const mark=(name:string)=>cam!.mark(name)
  async function beat(k='Space',target?:number){
    await page.waitForFunction(({b,t})=>{
      const g=window.__dig.view()
      return t===null ? Math.abs((g.time+.022)/b-Math.round((g.time+.022)/b))<.050 : g.time>=t-.025
    },{b:BEAT,t:target??null},{timeout:7500})
    await key(k)
  }
  try{
    await page.addInitScript(()=>localStorage.setItem('letsdig.prefs.v1',JSON.stringify({quality:'ultra'})))
    // The cutaways are Stage play from a genuine previous dive by the
    // balance runner. The warm reset is used only on the opening save.
    const saves=zone?checkpoints(2,.68,1).out:[]
    const profile=saves[saves.findIndex(x=>x.seals===zone+1)-1]
    await open('th',profile)
    assert.equal((await state()).network.contract,undefined)
    await key(zone?'1':'0')
    await page.waitForFunction(()=>window.__dig.clock()>.51)
    assert.equal((await state()).strikes,zone?4:0)
    if(zone)await wait(3400)
    cam=await camera(page,id)
    if(!zone){
      await wait(1160)
      const t=(await state()).time
      for(let i=0;i<4;i++){
        await mark('hit'+(i+1))
        await beat('Space',t+i*BEAT)
        await wait(i===3?0:510)
      }
      await phase('camp')
      await wait(3570)
      await mark('dive')
      await key('Space',entry?5370:2440)
      await phase('mine')
      await mark('sonar')
      await key('q',entry?3320:2230)
      await mark('dig')
      for(let n=0;n<6 && (await state()).y<3;n++){
        await beat('s');await wait(271)
      }
      assert.ok((await state()).mob)
      await mark('shade')
      await wait(entry?2130:1000)
      await page.waitForSelector('[data-do=ping]:enabled')
      await key('q',610)
      for(let n=0;n<4&&(await state()).mob;n++){
        await beat();await wait(338)
      }
      assert.equal((await state()).mob,null)
      await wait(entry?1070:696)
      await mark('low')
      await key('5')
      await page.waitForFunction(()=>window.__dig.view().low)
      await mark('warn')
      await wait(2890)
      await key('r')
      await phase('camp')
      await mark('return')
      const bank=await state()
      assert.equal(bank.history[0].lost,false)
      assert.ok(sum(bank.stock)>=3)
      await wait(entry?2550:1500)
      await mark('trade')
      await key('t',entry?1990:1720)
      await key('Space',2560)
      assert.ok((await state()).coins>0)
      if(entry){await wait(1230);await mark('end');ok=true;return}
      // The shopkeeper can still be finishing a queued sale after the click.
      // Leave space for the next shot to start before the first alloy syllable.
      await wait(1840)
      await mark('forge')
      await key('7',1860)
      await click('add-0')
      await wait(692)
      await click('add-1')
      await page.mouse.move(153,963)
      await wait(2220)
      await mark('fire')
      await key('Space')
      await phase('fire')
      await confirmForge(page)
      const g=await state()
      for(const n of slots(g.heat)){
        await beat('Space',g.heat.start+BEAT*n+g.latency)
      }
      await phase('quench')
      await mark('steam')
      await phase('birth')
      await mark('birth')
      const s=await state()
      assert.equal(s.grade,5)
      console.log(s.name,s.heat.results)
      await wait(3790)
      await click('sound-pick')
      await page.mouse.move(113,925)
      await wait(1620)
      await mark('boss')
      await key('9',1650)
    }else{
      assert.equal((await state()).seals,zone)
      await mark('dive')
      await key('Space')
      await phase('mine')
      let entered=false,cutaway=false
      for(let i=0;i<230;i++){
        const v=await state()
        if(v.phase!=='mine'||v.y>=SEALS[zone]-1)break
        if(v.mob&&v.mob.stun<=v.time&&await p.button('ping').isEnabled())await key('q')
        if(v.y>=SEALS[zone-1]&&!entered){
          entered=true
          await mark('enter')
          await wait(400)
        }
        if(v.y>=SEALS[zone-1]+25&&!cutaway){
          cutaway=true
          await mark('travel')
          await key('q',348)
        }
        if(v.y<SEALS[zone]-16)await key(digKey(v.bend),123)
        else{await beat(digKey(v.bend));await wait(298)}
      }
      assert.ok(entered)
      await mark('boss')
      await wait(1190)
    }
    await mark('fight')
    for(let n=0;n<19&&(await state()).phase==='mine';n++){
      await beat('s')
      await wait(303)
    }
    assert.equal((await state()).phase,'vista')
    await mark('vista')
    await wait(zone===2?6200:5610)
    await mark('end')
    await wait(650)
    ok=true
  }finally{
    try{await cam?.stop(ok)}finally{await p.close(ok)}
  }
}
