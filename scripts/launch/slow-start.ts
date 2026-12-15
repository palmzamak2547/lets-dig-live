import assert from 'node:assert/strict'
import type { Browser } from 'playwright-core'

// Keep the real font data, but delay its delivery to the boot sequence.
// The two languages exercise opposite sides of the real startup deadline.
export async function slowStart(browser:Browser,origin:string,lang:'th'|'en'){
  const p=await browser.newPage({viewport:{width:360,height:640},isMobile:true,hasTouch:true})
  const late=lang==='en'
  try{
    await p.addInitScript(()=>{
      const loaded=new Promise<void>(done=>window.addEventListener('release-fonts',()=>done(),{once:true}))
      const load=document.fonts.load.bind(document.fonts)
      document.fonts.load=async(...args)=>{
        const fonts=await load(...args)
        await loaded
        return fonts
      }
    })
    await p.goto(origin+'/?lang='+lang)
    await p.locator('.striker').waitFor()
    for(let i=0;i<4;i++){
      await p.touchscreen.tap(180,290)
      await p.waitForTimeout(216)
    }
    await p.waitForFunction(()=>performance.getEntriesByName('gpu-ready').length>0)
    await p.waitForFunction(ms=>performance.now()-performance.getEntriesByName('first-playable')[0].startTime>=ms,late?31_000:23_000,{timeout:35000})
    const film=p.locator('.emergency video')
    if(late)await film.waitFor()
    await p.evaluate(()=>window.dispatchEvent(new Event('release-fonts')))
    await p.waitForFunction(()=>performance.getEntriesByName('hud-ready').length>0)
    if(late){
      assert.equal(await p.evaluate(()=>performance.getEntriesByName('dig-ready').length),0)
      await film.evaluate(async el=>{
        const v=el as HTMLVideoElement
        v.muted=true
        await v.play()
      })
      await p.waitForFunction(()=>Number(document.querySelector('video')?.currentTime)>.25)
      await p.locator('.emergency button').waitFor()
    }else{
      await p.locator('#hud[data-phase="camp"]:not([inert])').waitFor()
      assert.equal(await film.count(),0)
    }
    console.log(late?'Late world kept the fallback film and retry button':'Delayed world kept all four taps')
  }finally{await p.close()}
}
