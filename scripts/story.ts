import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { BEAT, slots } from '../src/core/beat.ts'
import { ECHO_COST, MIN_MIX, TANK_COST } from '../src/core/game.ts'
import { CHIME_END as BOTTOM, CHIME_FLOORS as FLOORS } from '../src/core/mine.ts'
import { sum } from '../src/core/dna.ts'
import { packDNA } from '../src/chain/codec.ts'

// No hotkeys or scripted profile, real buttons and a fresh origin. --mute runs on captions alone.
process.env.LETSDIG_OFFLINE='1'
const [{startServer},{localTestChain}]=await Promise.all([import('../server/app.ts'),import('../tests/chain/harness.ts')])
const lang=process.argv.includes('--en')?'en':'th'
const muted=process.argv.includes('--mute')
const saveFrames=process.argv.includes('--capture')
const dir='work/verification/story-'+lang+(muted?'-silent':'')
await mkdir(dir,{recursive:true})
const chain=await localTestChain()
const app=await startServer({port:0,stage:false,chain:chain.chainApi}).catch(async e=>{await chain.close();throw e})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']}).catch(async e=>{await app.close();await chain.close();throw e})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors:string[]=[]
  const history:object[]=[]
  const reminders:object[]=[]
  page.setDefaultTimeout(11000)
  page.on('console',m=>{if(['warning','error','assert'].includes(m.type()))errors.push(m.type()+' '+m.text().slice(0,140))})
  page.on('pageerror',e=>errors.push(e.message.slice(0,150)))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
  page.on('request',r=>{
    const u=new URL(r.url())
    if((u.protocol.startsWith('http')&&u.origin!==app.origin)||['/api/audio/birth','/api/audio/echo'].includes(u.pathname))errors.push('Unexpected '+u.origin+u.pathname)
  })
  const view=()=>page.evaluate(()=>window.__dig.view())
  const phase=(stage:string)=>page.waitForFunction(name=>window.__dig.view().phase===name,stage)
  const press=async(key:string,ms=0)=>{await page.keyboard.press(key);if(ms)await page.waitForTimeout(ms)}
  const shot=async(label:string,ms=0)=>{
    if(ms)await page.waitForTimeout(ms)
    const v=await view()
    assert.equal(v.stage,false)
    const text=await page.locator('#speech').textContent()
    reminders.push({label,clock:+v.time.toFixed(2),phase:v.phase,y:v.y,caption:text})
    if(!saveFrames)return
    const pixels=await page.evaluate(()=>window.__dig.pixels())
    assert.ok(pixels[0]>5)
    await page.screenshot({path:dir+'/'+label+'.png'})
  }
  const enter=async()=>{
    await page.goto(app.origin+'/?qa=1'+(lang==='en'?'&lang=en':''))
    await page.locator('.cold-prompt').waitFor()
    await page.waitForFunction(()=>window.__dig.view().network.status==='online'&&window.__dig.view().audio.loaded>=108)
    const v=await view()
    assert.equal(v.lang,lang)
    assert.equal(v.stage,false)
    for(let i=0;i<4;i++)await press('Space',606)
    await phase('camp')
    return v
  }
  const beat=async(key:string,target?:number)=>{
    await page.waitForFunction(({at,b})=>{
      const v=window.__dig.view()
      const t=v.time+.016
      return at===null?Math.abs(t/b-Math.round(t/b))<.068:t>=at-.018
    },{at:target??null,b:BEAT})
    await press(key,284)
  }
  const first=await enter()
  assert.equal(first.history.length,0)
  assert.equal(first.dna,'')
  if(muted)await press('m')
  console.log('Chrome',browser.version(),first.world.renderer,lang,muted?'muted':'with speech')
  if(saveFrames&&!muted)await page.evaluate(()=>window.__dig.capture())
  await shot('01-arrive',1883)
  const start=(await view()).time
  let birth=0,forged='',reroll='',cleared=false
  for(let i=1;i<=7;i++){
    await press('Space')
    await phase('mine')
    await page.waitForTimeout(i===1?4960:2495)
    await press('q')
    if(i===1)await shot('02-first-ping',773)
    await page.waitForTimeout(831)
    let boss=false
    for(let j=0;j<100;j++){
      const v=await view()
      if(v.phase!=='mine')break
      if(v.air<v.reserve+3.2||(!v.dna&&v.y>=6&&sum(v.bag)>=MIN_MIX)){
        await press('r')
        break
      }
      if(v.mob && v.mob.stun<=v.time && await page.locator('[data-do="ping"]').isEnabled()){
        await press('q',161)
      }
      if(v.y>=BOTTOM-1&&!boss){
        await shot('03-boss-'+i,880)
        boss=true
      }
      await beat('s')
    }
    const landed=await view()
    if(landed.phase==='vista'){
      await shot('04-reveal',3350)
    }
    await phase('camp')
    const returned=await view()
    const h=returned.history[0]
    assert.ok(h && h.assisted===false)
    history.push(h)
    console.log('Dive',i,JSON.stringify(h),'vault',returned.stock.join('/'),'coins',returned.coins)
    await page.waitForTimeout(2032)
    await press('t',1969)
    await phase('shop')
    await press('Space',2387)
    let v=await view()
    if(v.coins>=TANK_COST&&!v.tank)await press('u',1632)
    v=await view()
    if(v.stock[3]>=ECHO_COST&&!v.helper)await press('e',1655)
    if(!v.dna&&sum(v.stock)>=MIN_MIX){
      await press('f')
      await phase('forge')
      await shot('05-recipe',2289)
      await press('Space')
      await phase('fire')
      const {heat}=await view()
      for(const n of slots(heat))await beat('Space',heat.start+n*BEAT)
      await phase('birth')
      v=await view()
      birth=v.firstForge-start
      assert.ok(birth>0&&birth<60,'First birth '+birth)
      assert.ok(v.grade>=3,'Scored grade '+v.grade)
      forged=v.dna
      await shot('06-first-pick',2443)
      await press('n')
      reroll=(await view()).name!.en
      // The next Hall request loses network during submission, before any signed write.
      chain.setOffline(true)
      await press('e')
      await page.waitForFunction(()=>window.__dig.view().job?.status==='retry')
      assert.equal((await chain.hall.read(0)).hall?.totalPicks,0)
      assert.equal(await page.locator('.qr').count(),0)
      await shot('07-disconnected',219)
      console.log('Earned first pick',birth.toFixed(2),'s · grade',v.grade,'· network unavailable and request queued')
      chain.setOffline(false)
      await press('h')
      await phase('hall')
      await page.waitForFunction(()=>window.__dig.view().job?.status==='confirmed')
      await press('Escape')
      await phase('birth')
    }
    await press('Escape')
    await phase('camp')
    if(returned.opened) {
      assert.ok(!h.lost,'Safely bank the Motherlode')
      cleared=true
      break
    }
  }
  assert.ok(cleared)
  const best=await view()
  assert.equal(best.tank,1)
  assert.equal(best.helper,1)
  assert.equal(best.network.lastDive?.floor,FLOORS)
  assert.equal(best.network.pending,0)
  await press('h')
  await phase('hall')
  await page.locator('[data-do="play-0"]').click()
  await shot('08-local-hall',589)
  const result=(await chain.hall.read(0)).hall!
  assert.equal(result.totalPicks,1)
  assert.equal(result.totalDives,1)
  assert.equal(result.dives[0].floor,FLOORS)
  assert.equal(result.picks[0].name.en,reroll)
  assert.equal(packDNA(result.picks[0].dna),forged)
  const seconds=(await view()).time-start
  if(saveFrames&&!muted){
    const base64=await page.evaluate(()=>window.__dig.stop())
    await writeFile(dir+'/master.webm',Buffer.from(base64,'base64'))
  }
  const reloaded=await enter()
  assert.equal(reloaded.network.address,best.network.address)
  assert.equal(reloaded.dna,forged)
  assert.equal(reloaded.name?.en,reroll)
  assert.equal(reloaded.job?.status,'confirmed')
  assert.deepEqual(reloaded.history,best.history)
  assert.equal(reloaded.opened,true)
  assert.equal(reloaded.tank,1)
  assert.equal(reloaded.helper,1)
  assert.deepEqual(errors,[])
  const summary={browser:browser.version(),renderer:first.world.renderer,initMs:first.boot,lang,muted,seconds,birth,history,chain:'isolated Anvil',saved:true,reminders,errors}
  await writeFile(dir+'/run.json',JSON.stringify(summary,null,2))
  console.log('Unassisted lap',seconds.toFixed(2),'s · persisted kit, dive history, guest, local NFT and verified best floor',FLOORS)
}finally{await browser.close();await app.close();await chain.close()}
