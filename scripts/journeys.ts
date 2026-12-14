import { confirmForge } from './forge-preview.ts'
import assert from 'node:assert/strict'
import { mkdir,writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { performance } from 'node:perf_hooks'
import { sum } from '../src/core/dna.ts'

/** Five reproducible input styles. These are mechanical walkthroughs, not
 * comprehension tests with human subjects. Never use bookmarks or read
 * the text to choose an action. A new profile for each walk. */
process.env.LETSDIG_OFFLINE='1'
const dir=process.env.LETSDIG_MEASUREMENTS||'work/verification/journeys'
await mkdir(dir,{recursive:true})
const {startServer}=await import('../server/app.ts')
const app=await startServer({stage:false,port:0})
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--no-first-run']}).catch(async e=>{await app.close();throw e})
const all=['child','judge','silent','line','return']
const wanted=process.argv.slice(2)
assert.ok(wanted.every(v=>all.includes(v)))
const cases=wanted.length?wanted:all
try {
 for(const name of cases){
  const slow=name==='line',quiet=name==='silent',young=name==='child',back=name==='return'
  const touch=young||slow||quiet
  const [width,height]=slow?[360,640]:young?[390,844]:quiet?[844,390]:back?[1280,720]:[1920,1080]
  const locale=young||slow||back?'th-TH':'en-US'
  const page=await browser.newPage({
    viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:slow?1.5:1,locale,
    ...(slow?{userAgent:'Mozilla/5.0 (Linux; Android 11; Android wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/141.0.0.0 Mobile Safari/537.36 Line/15.7.0'}:{}),
    reducedMotion:quiet?'reduce':'no-preference',
  })
  const issues:string[]=[]
  page.on('pageerror',e=>issues.push(e.message.slice(0,120)))
  page.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text().slice(0,105))})
  page.on('response',r=>{if(r.status()>=400)issues.push(String(r.status())+' '+new URL(r.url()).pathname)})
  page.on('popup',()=>issues.push('popup'))
  page.on('download',()=>issues.push('download'))
  page.on('requestfailed',r=>issues.push('network '+new URL(r.url()).pathname))
  const state=()=>page.evaluate(()=>window.__dig.view())
  const delay=(ms:number)=>page.waitForTimeout(ms)
  const phase=async(s:string)=>{await page.waitForFunction(k=>window.__dig.view().phase===k,s,{timeout:12500})}
  const guide=()=>page.locator('#panel [data-guide]').evaluateAll(els=>els.map(e=>e.getAttribute('data-do')))
  const act=async(id:string,key:string,ms=0)=>{
    if(touch)await page.locator('#panel [data-do="'+id+'"]').tap({timeout:5000})
    else await page.keyboard.press(key)
    if(ms)await delay(ms)
  }
  const frame=async()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  const started=performance.now()
  try{
    if(slow){
      const c=await page.context().newCDPSession(page)
      await c.send('Emulation.setCPUThrottlingRate',{rate:4})
      await c.send('Emulation.setHardwareConcurrencyOverride',{hardwareConcurrency:4})
      await page.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{value:3}))
    }
    if(quiet)await page.addInitScript(()=>localStorage.setItem('letsdig.prefs.v1',JSON.stringify({muted:true,manual:{muted:true}})))
    await page.goto(app.origin+'/?qa=1')
    await page.waitForFunction(()=>!!window.__dig)
    await page.locator('.cold-prompt').waitFor()
    const initial=await state()
    assert.equal(initial.lang,locale.slice(0,2))
    assert.ok(!initial.stage&&!initial.dna&&!initial.history.length)
    const mode=touch?'touch':'keys'
    assert.equal(await page.locator('html').getAttribute('data-input'),mode)
    const ready=performance.now()
    for(let i=1;i<=4;i++){
      await act('strike','Space',young?355:182)
      assert.equal((await state()).strikes,i,name+' cold strike '+i)
    }
    await phase('camp')
    assert.equal((await state()).audio.state,'running')
    if(quiet)assert.equal((await state()).audio.muted,true)
    await act('dive','Space')
    await phase('mine')
    await frame()
    assert.deepEqual(await guide(),[],name+' offered a hint before hesitation')
    if(young||quiet){
      await page.waitForSelector('[data-do=ping][data-guide]',{timeout:3900})
      assert.deepEqual(await guide(),['ping'])
    }
    await act('ping','q',200)
    assert.deepEqual(await guide(),[],'A successful ping must dismiss the prompt')
    if(young||quiet){
      await page.waitForSelector('[data-do=strike][data-guide]',{timeout:4200})
      assert.deepEqual(await guide(),['strike'])
    }
    for(let i=0;i<2;i++)await act('strike','Space',young?563:336)
    if(back){
      const at=await state()
      assert.ok(at.y>=1&&sum(at.bag)>=1)
      await delay(401)
      await page.addInitScript(()=>{
        const now=Date.now.bind(Date)
        Date.now=()=>now()+86405000
      })
      await page.reload()
      await page.waitForSelector('.resume-box')
      const copy=await page.locator('.resume-box').innerText()
      assert.match(copy,/1 วัน/)
      const preserved=await state()
      assert.equal(preserved.seed,at.seed)
      assert.deepEqual(preserved.bag,at.bag)
      assert.equal(preserved.y,at.y)
      await page.keyboard.press('Enter')
      await page.locator('.resume-box').waitFor({state:'detached'})
    }
    let ore=0
    for(let i=0;i<16;i++){
      const now=await state()
      ore=sum(now.bag)
      if(ore>=3&&now.y>=4&&!now.mob)break
      await act('strike','Space',young?493:341)
    }
    assert.ok(ore>=3,name+' could not mine ore')
    if(young||quiet){
      await page.waitForSelector('[data-do=climb][data-guide]',{timeout:4400})
      assert.deepEqual(await guide(),['climb'])
    }
    await act('climb','r')
    await phase('camp')
    const stocked=await state()
    assert.ok(sum(stocked.stock)>=3&&!stocked.history[0].lost&&!stocked.history[0].assisted)
    assert.ok(await page.locator('[data-do=forge].gold').isVisible())
    await act('forge','f',306)
    await phase('forge')
    assert.ok(sum((await state()).mix)>=3)
    await act('fire','Space')
    await phase('fire')
    await confirmForge(page,()=>act('strike','Space'))
    // Trigger only when a visible stud is lit. No timing data from the simulation.
    let strokes=0
    const tip=page.locator('#hammer-track:not(.listening) [data-i].now')
    const strike=page.locator('.dock [data-do="strike"]')
    const start=performance.now()
    while(performance.now()-start<15700){
      if(!await strike.isVisible())break
      if(await tip.count()){
        if(touch){
          const rect=await strike.boundingBox()
          if(rect)await page.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2)
        }else await page.keyboard.press('Space')
        strokes++
        await delay(256)
      }else await delay(slow?43:29)
    }
    await phase('birth')
    const born=await state()
    const elapsed=Math.round((performance.now()-started)/10)/100
    assert.ok(born.dna&&born.grade>=1&&strokes>0&&born.firstForge>0&&born.firstForge<60)
    if(name==='judge')assert.ok(elapsed<90)
    if(quiet)assert.equal(born.audio.muted,true)
    assert.deepEqual(born.audio.issues,[])
    assert.deepEqual(issues,[])
    const result={name,device:[width,height],mode,throttle:slow?4:1,locale,elapsed,loaded:Math.round(ready-started),game:+born.firstForge.toFixed(2),ore,strokes,grade:born.grade,issues}
    await writeFile(dir+'/'+name+'.json',JSON.stringify(result,null,2))
    console.log(JSON.stringify(result))
  }catch(e){
    await page.screenshot({path:dir+'/'+name+'-failure.jpg',quality:82,scale:'css'}).catch(()=>{})
    const current=await state().catch(()=>null)
    console.log(name,current?.phase,current?.y,current?.strikes,current?.time,issues)
    throw e
  }finally{await page.close()}
 }
}finally{await browser.close();await app.close()}
