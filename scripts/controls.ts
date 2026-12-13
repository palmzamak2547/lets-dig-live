import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { buses, settingsKey } from '../src/ui/settings.ts'

const root='work/verification/controls'
const realIdle=process.argv.includes('--idle')
const capture=process.argv.includes('--capture')
const issues:string[]=[],calls:Record<string,number>={}
process.env.LETSDIG_OFFLINE='1'
const {startServer}=await import('../server/app.ts')
await mkdir(root,{recursive:true})
const app=await startServer({port:0,stage:true})
const browser=await chromium.launch({channel:'chrome',headless:true}).catch(async e=>{await app.close();throw e})
const p=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'})
const shot=async(label:string)=>{if(capture)await p.screenshot({path:root+'/'+label+'.png'})}
p.on('pageerror',e=>issues.push('Exception '+e.name))
p.on('console',m=>{if(['warning','error','assert'].includes(m.type()))issues.push(m.type()+' '+m.text().slice(0,100))})
p.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+new URL(r.url()).pathname)})
await p.route('**/*',route=>{
  const u=new URL(route.request().url())
  if(u.protocol.startsWith('http')&&u.origin!==app.origin){issues.push('External request');return route.abort()}
  if(u.pathname.startsWith('/api/'))calls[u.pathname]=(calls[u.pathname]??0)+1
  if(/^\/api\/(audio\/(birth|echo)|agent\/|chain\/(etch|record))/.test(u.pathname)){
    issues.push('Unexpected request '+u.pathname)
    return route.abort()
  }
  return route.continue()
})
p.setDefaultTimeout(10000)
const press=(key:string)=>p.keyboard.press(key)
const click=(key:string)=>p.locator('[data-do="'+key+'"]').click()
const state=()=>p.evaluate(()=>window.__dig.view())
const prefs=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)??'{}'),settingsKey)
const hud=p.locator('#hud')
try{
  await p.goto(app.origin+'/?qa=1')
  await p.locator('.cold-prompt').waitFor()
  assert.equal((await state()).lang,'th')
  await press('1')
  await press('l')
  await press('m')
  await press('/')
  assert.ok((await state()).paused)
  assert.equal((await state()).lang,'en')
  assert.ok((await prefs()).muted)
  assert.equal((await prefs()).motion,false)
  assert.equal((await prefs()).shake,false)
  const start=(await state()).time
  for(const bus of buses) {
    const range=p.locator('input[data-var="'+bus+'"]')
    await range.press('Home')
    assert.equal((await prefs()).levels[bus],0)
    await range.press('End')
    assert.equal((await prefs()).levels[bus],1)
  }
  await p.locator('input[data-var=latency]').press('ArrowRight')
  assert.ok((await state()).latency>0)
  await p.locator('select[data-var=quality]').selectOption('low')
  await click('toggle-flash')
  assert.equal((await prefs()).flash,false)
  await click('toggle-captions')
  assert.equal((await prefs()).captions,true)
  await shot('01-options')
  assert.equal((await state()).time,start)
  await click('toggle-stage')
  await click('toggle-captions')
  assert.equal((await prefs()).captions,false)
  assert.equal((await state()).stage,false)
  await click('resume')
  await press('Space')
  await p.waitForFunction(()=>window.__dig.view().phase==='mine')
  await p.waitForTimeout(785)
  assert.ok(await p.locator('#speech').isHidden())
  assert.equal((await state()).world.quality,'low')
  await p.mouse.click(234,416,{button:'right'})
  await p.locator('[data-do=ping]:disabled').waitFor()
  await p.waitForTimeout(743)
  await shot('02-mute')
  await click('climb')
  await p.locator('#hud[data-phase=camp]').waitFor()
  await press('/')
  await click('toggle-stage')
  await click('resume')
  assert.ok((await state()).stage)
  await press('5')
  await p.locator('#urgent').waitFor()
  await shot('03-air')
  await p.waitForFunction(()=>window.__dig.view().air<window.__dig.view().reserve)
  await shot('04-short')
  assert.ok(await p.locator('#urgent kbd').isHidden())
  await press('0')
  await p.locator('.cold-prompt').waitFor()
  assert.equal((await state()).history.length,0)
  const stored=await prefs()
  assert.ok(stored.captions && stored.stage && stored.lang==='en' && !stored.motion && !stored.flash)
  console.log('Controls, seven faders, switches, silent sonar, ascent threshold and stage reset OK.')
  if(realIdle) {
    await p.goto(app.origin+'/')
    await p.locator('.cold-prompt').waitFor()
    const saved=await p.evaluate(()=>localStorage.getItem('letsdig.stage.v1'))
    await p.locator('#hud.attract').waitFor({timeout:82000})
    const scenes:string[]=[]
    for(const phase of ['camp','mine','forge','quench','birth','mine','vista']){
      await p.locator('#hud.attract[data-phase='+phase+']').waitFor({timeout:15500})
      scenes.push(phase)
    }
    await shot('05-idle')
    assert.equal(await p.evaluate(()=>localStorage.getItem('letsdig.stage.v1')),saved)
    await press('Space')
    assert.equal(await hud.getAttribute('data-phase'),'cold')
    assert.ok(!await hud.evaluate(n=>n.classList.contains('attract')))
    console.log('Real 75-second timer, '+scenes.join(' → ')+', wake and save isolation OK.')
  }
  await p.goto(app.origin+'/review/index.html')
  const lines=p.locator('#rows textarea')
  await lines.first().waitFor()
  const n=await lines.count()
  assert.ok(n>=52 && n%2===0)
  assert.equal(await p.locator('#rows textarea[lang=th]').count(),n/2)
  await p.locator('#locale').click()
  await p.locator('#rows button[data-track$=".baked"]').first().click()
  await p.locator('#toggle:enabled').waitFor()
  const first=p.locator('#rows textarea[lang=th]').first()
  await first.fill('<invalid>')
  assert.ok(await p.locator('#command').isDisabled())
  const note='ฟังให้ดี แล้วขุดให้ลึก'
  await first.fill(note)
  await p.locator('[data-show=changed]').click()
  await p.locator('#command').click()
  const prefix='npm run bake -- --edits '
  const command=await p.locator('#shell').inputValue()
  assert.ok(command.startsWith(prefix))
  assert.ok(Buffer.from(command.slice(prefix.length),'base64url').toString().includes(note))
  await shot('06-review')
  console.log(n+' bilingual fields, bundled playback, unsafe edit rejection and command round trip OK. No edits executed.')
  for(const file of ['THIRD-PARTY-NOTICES.txt','fonts/CHAKRA-LICENSE.txt','fonts/IBM-PLEX-LICENSE.txt']){
    const r=await p.request.get(app.origin+'/'+file)
    assert.ok(r.ok() && (await r.text()).includes('Copyright'))
  }
  assert.deepEqual(issues,[])
  console.log('Production notices served. Clean console. No generation or etch requests.')
}finally{
  await writeFile(root+'/report.json',JSON.stringify({realIdle,calls,issues},null,2))
  await browser.close()
  await app.close()
}
