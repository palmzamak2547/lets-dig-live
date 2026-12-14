import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { zipSync } from 'fflate'
import { chromium, type Page } from 'playwright-core'
import { setTimeout as wait } from 'node:timers/promises'
import { readScreen,safeError,type Proof } from '../prod/evidence.ts'
import { origin } from './manifest.ts'

// Only the browser's view of the application is impaired. All assets come from
// the public release. No changes to a platform, deployment, ledger or key.
const cases=['unavailable','slow','chain','controller','recording','noscript'] as const
const byName=process.argv.slice(2)
assert.ok(byName.every(x=>cases.some(name=>x===name)),'Unknown case')
const folder='work/live/resilience'
mkdirSync(folder,{recursive:true})
const name=folder+'/public-'+Date.now()
const shots:Record<string,Uint8Array>={}
const rows:Proof[]=[]
const pids=[process.pid]
const clean=Object.fromEntries(Object.entries(process.env).filter(([key,value])=>value!==undefined&&!/KEY|PASSWORD|SECRET|TOKEN|CREDENTIAL|PRIVATE|AUTH|COOKIE/i.test(key))) as Record<string,string>
const server=await chromium.launchServer({host:'127.0.0.1',env:clean,headless:true,executablePath:chromium.executablePath()})
pids.push(server.process().pid!)
const game=await chromium.connect(server.wsEndpoint())
const press=async(page:Page,key:number)=>{
  for(const down of [true,false]){
    await page.evaluate(({key,down})=>{
      const button=navigator.getGamepads()[0]!.buttons[key]
      Object.assign(button,{pressed:down,value:Number(down)})
    },{key,down})
    await page.waitForTimeout(225)
  }
}

try{
  for(const mode of cases){
    if(byName.length&&!byName.includes(mode))continue
    const touch=mode!=='controller'
    const [width,height]=!touch?[1366,768]:mode==='recording'?[320,640]:[390,844]
    const lang=mode==='slow'||mode==='noscript'||mode==='controller'?'en':'th'
    const row:Proof={name:mode,width,height,locale:lang,version:game.version(),touch,requests:0,apiRequests:0,
      reloadRequests:0,steps:[],errors:[],warnings:[]}
    rows.push(row)
    const context=await game.newContext({viewport:{width,height},locale:lang,hasTouch:touch,isMobile:touch,
      javaScriptEnabled:mode!=='noscript',serviceWorkers:'block'})
    const page=await context.newPage()
    await page.bringToFront()
    const started=Date.now()
    const capture=async(label:string)=>{
      await page.waitForTimeout(340)
      await readScreen(page,label,row)
      shots[mode+'/'+label+'.jpg']=await page.screenshot({type:'jpeg',quality:83,scale:'css'})
    }
    const phase=(value:string)=>{
      row.at='enter '+value
      return page.locator('#hud:not([inert])[data-phase="'+value+'"]').waitFor({timeout:35000})
    }
    const action=(doWhat:string)=>page.locator('[data-do="'+doWhat+'"]:visible').first().tap()
    let blocked=0
    try{
      page.on('pageerror',error=>row.errors.push(safeError(error)))
      page.on('request',request=>{
        if(!/^https?:/.test(request.url()))return
        row.requests++
        if(new URL(request.url()).origin!==origin)row.errors.push('Unexpected origin')
      })
      page.on('response',r=>{if(r.status()>=400)row.errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname)})
      if(mode==='recording')await page.addInitScript({content:"const real=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...p){return k==='webgl2'?null:real.call(this,k,...p)}"})
      if(mode==='controller')await page.addInitScript({content:"const standard={id:'QA',connected:true,index:0,mapping:'standard',buttons:Array.from({length:16},()=>({pressed:false,value:0})),axes:[0,0,0,0]};Object.defineProperty(navigator,'getGamepads',{value:()=>[standard]})"})
      await page.route('**/api/**',async route=>{
        const req=route.request()
        const path=new URL(req.url()).pathname
        row.apiRequests++
        if(req.method()==='POST'&&!['/api/session','/api/audio/replay'].includes(path)){
          row.errors.push('Unexpected POST')
          return route.abort()
        }
        if(mode==='unavailable'||mode==='slow'){
          blocked++
          if(mode==='slow')await wait(9200)
          await route.abort('timedout').catch(()=>{})
          return
        }
        if(mode==='chain'&&path==='/api/chain/hall'){
          blocked++
          return route.fulfill({json:{status:'offline',reason:'network'}})
        }
        return route.continue()
      })
      await page.goto(origin+(lang==='th'?'/':'/en'),{waitUntil:'domcontentloaded'})
      row.release=await page.locator('html').getAttribute('data-version')
      if(mode==='recording'){
        const clip=page.locator('.emergency video')
        await clip.waitFor()
        row.seconds=await clip.evaluate(async el=>{
          const v=el as HTMLVideoElement
          v.muted=true
          await v.play()
          return v.duration
        })
        assert.ok(Number(row.seconds)>55)
        await page.waitForFunction(()=>Number(document.querySelector('video')?.currentTime)>.35)
        await capture('play')
        await page.setViewportSize({width:640,height:360})
        await page.locator('.emergency button').scrollIntoViewIfNeeded()
        await capture('landscape')
        assert.equal(row.apiRequests,0)
      }else if(mode==='noscript'){
        const link=page.locator('#opening-help a')
        await link.waitFor()
        assert.match(await link.innerText(),/Watch a recorded lap/)
        assert.match((await link.getAttribute('href'))??'',/^\/lap\.[a-f0-9]{16}\.mp4$/)
        shots[mode+'/link.jpg']=await page.screenshot({type:'jpeg',quality:85})
        row.steps.push('link')
        assert.equal(row.apiRequests,0)
      }else{
        await page.locator('.striker[data-hits="0"]').waitFor()
        if(!touch)assert.ok(await page.evaluate(()=>document.hasFocus()&&navigator.getGamepads()[0]?.mapping==='standard'))
        for(let i=0;i<4;i++){
          if(!touch){
            row.at='strike '+(i+1)
            await press(page,0)
            if(i<3)await page.locator('.striker[data-hits="'+(i+1)+'"]').waitFor({timeout:11000})
            if(!i&&await page.locator('#pad-audio:visible').count())await page.locator('#pad-audio').click()
          }
          else {await page.touchscreen.tap(width/2,height/2);await page.waitForTimeout(310)}
        }
        await phase('camp')
        row.renderer=await page.evaluate(()=>{
          const gl=document.querySelector<HTMLCanvasElement>('#scene')?.getContext('webgl2')
          const details=gl?.getExtension('WEBGL_debug_renderer_info')
          return gl?.getParameter(details?details.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
        })
        if(!touch){
          assert.equal(await page.locator('html').getAttribute('data-input'),'pad')
          await capture('ready')
          await press(page,0)
          await phase('mine')
          await press(page,2)
          await press(page,7)
          await press(page,9)
          await page.locator('#options .settings').waitFor()
          await capture('settings')
          await press(page,1)
          await page.locator('#options .settings').waitFor({state:'detached'})
        }else{
          await action('hall')
          await phase('hall')
          await page.locator('.hall .eyebrow').filter({hasText:/offline|ออฟไลน์/i}).waitFor({timeout:20500})
          if(mode==='chain'){
            // A completed offline Hall read replaces the temporary empty list with
            // the labelled recording. Play it before leaving, without a receipt.
            await page.locator('.block-source').getByText('ตัวอย่างที่บันทึกไว้').waitFor()
            assert.equal(await page.locator('.block-read').getAttribute('href'),'https://testnet.kubscan.com/block/37393428')
            await action('melody')
            await page.locator('.block-instrument[data-mode="answer"]').waitFor()
            for(const key of [3,4,1,2])await action('gemkey-'+(key-1))
            await page.locator('.block-instrument[data-mode="won"]').waitFor()
            assert.equal(await page.locator('.hall .network.online,.hall [data-do="wallet"]').count(),0)
          }else{
            await page.getByText(/You can still dig offline|ยังขุดต่อได้แม้ออฟไลน์|Recorded example|ตัวอย่างที่บันทึกไว้/).first().waitFor({timeout:20500})
          }
          await capture('offline')
          assert.ok(blocked>0)
          await action('back')
          await phase('camp')
          await action('dive')
          await phase('mine')
        }
        for(let i=0;i<5;i++){
          if(touch){await action('strike');await page.waitForTimeout(440)}
          else await press(page,7)
        }
        await capture('digging')
        if(touch)await action('climb')
        else await press(page,3)
        await phase('camp')
        await page.locator('.safe-summary .result:not(.red)').waitFor()
        await capture('banked')
        row.interrupted=blocked
      }
      assert.equal(row.errors.length,0)
      row.at='passed'
    }catch(e){
      row.errors.push(safeError(e))
      await page.screenshot({type:'jpeg',quality:83,timeout:6000}).then(data=>{shots[mode+'/failure.jpg']=data}).catch(()=>{})
      process.exitCode=1
    }finally{
      row.elapsedMs=Date.now()-started
      console.log(row.name,row.at??'failed',row.elapsedMs,'ms',row.steps,row.errors)
      await context.close()
    }
  }
}finally{
  await game.close().catch(()=>{})
  await server.close().catch(()=>server.kill())
  writeFileSync(name+'.json',JSON.stringify({pids,origin,rows},null,2))
  writeFileSync(name+'.zip',zipSync(shots,{level:0}))
  console.log('Checks',rows.length,'archive',name)
}
