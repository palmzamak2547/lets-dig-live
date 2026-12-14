import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { writeFile, mkdir } from 'node:fs/promises'
import { BEAT } from '../src/core/beat.ts'
import { SHADES } from '../src/core/shades.ts'
import { checkpoints } from './descent.ts'
import { digKey } from './prod/deep.ts'

const dir='work/verification/encounters'
await mkdir(dir,{recursive:true})
const {out,result}=checkpoints(2,.68,1)
const indexes=[0,1,...[[1,58],[1,90],[2,148],[2,167]].map(([zone,limit])=>{
  const index=result.log.findLastIndex(d=>d.seals===zone && d.y<=limit)
  assert.ok(index>=0)
  return index+1
})]
process.env.LETSDIG_OFFLINE='1'
const {startServer}=await import('../server/app.ts')
const app=await startServer({port:0,stage:true})
const browser=await chromium.launch({channel:'chrome'}).catch(async e=>{await app.close();throw e})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const issues:string[]=[],trace:object[]=[]
page.on('pageerror',e=>issues.push(e.message.slice(0,125)))
page.on('console',m=>{if(['warning','error','assert'].includes(m.type()))issues.push(m.type()+' '+m.text().slice(0,125))})
page.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+new URL(r.url()).pathname)})
await page.route('**/*',route=>{
  const u=new URL(route.request().url())
  if(u.protocol.startsWith('http')&&u.origin!==app.origin || /^\/api\/(agent|audio\/(birth|echo)|chain\/(record|etch))/.test(u.pathname)){
    issues.push('Unexpected '+u.pathname)
    return route.abort()
  }
  return route.continue()
})
page.setDefaultTimeout(12000)
const key=async(k:string,dt=0)=>{await page.keyboard.press(k);if(dt)await page.waitForTimeout(dt)}
const state=()=>page.evaluate(()=>window.__dig.view())
const capture=async(i:number,tag:string)=>{
  const s=await state()
  const pixel=await page.evaluate(()=>window.__dig.pixels())
  assert.ok(pixel[0]>5)
  trace.push({i,tag,phase:s.phase,y:s.y,m:s.mob,air:s.air,pixel})
  await page.screenshot({path:dir+'/'+i+'-'+tag+'.jpg',quality:94})
}
try{
  await page.goto(app.origin+'/?qa=1&lang=en')
  await page.locator('.cold-prompt').waitFor()
  for(const [i,index] of indexes.entries()){
    await page.evaluate(value=>localStorage.setItem('letsdig.stage.v1',value),JSON.stringify(out[index]))
    await page.reload()
    await page.locator('.cold-prompt').waitFor()
    await key('1')
    await page.waitForFunction(()=>window.__dig.view().phase==='camp')
    await key('Space')
    await page.waitForFunction(()=>window.__dig.view().phase==='mine')
    if(process.argv.includes('--audio'))await page.evaluate(()=>window.__dig.capture())
    for(let n=0;n<208;n++){
      const v=await state()
      if(v.mob?.kind===i)break
      assert.ok(v.air>2 && v.phase==='mine','Failed to reach '+i+' from '+index+' at '+v.y)
      await key(digKey(v.bend),139)
    }
    const s=await state()
    assert.equal(s.mob?.kind,i)
    await key('q',532)
    await capture(i,'stun')
    const foe=SHADES[i],mins=Math.ceil(foe.hp/3)
    assert.equal((await state()).mob?.kind,i)
    const before=Number(await page.locator('#drop').textContent())
    for(let k=0;k<mins+2;k++){
      if(!(await state()).mob)break
      await page.waitForFunction(beat=>{const t=(window.__dig.view().time+.018)/beat;return Math.abs(t-Math.round(t))<.077},BEAT)
      await key('Space',269)
    }
    const end=await state()
    assert.equal(end.mob,null)
    const loot=Number(await page.locator('#drop').textContent())-before
    assert.equal(loot,foe.loot)
    console.log(i,foe.en, 'row',s.y,'defeated',loot,'earned')
    await capture(i,'win')
    if(process.argv.includes('--audio')){
      const mix=await page.evaluate(()=>window.__dig.stop())
      await writeFile(dir+'/mix-'+i+'.webm',Buffer.from(mix,'base64'))
    }
  }
  assert.deepEqual(issues,[])
}catch(error){
  const v=await state().catch(()=>null)
  console.log('Failure',v?.y,v?.mob,v?.air,issues.slice(0,3))
  await page.screenshot({path:dir+'/failure.jpg'})
  throw error
}finally{
  await writeFile(dir+'/report.json',JSON.stringify({issues,trace},null,2))
  await browser.close()
  await app.close()
}
