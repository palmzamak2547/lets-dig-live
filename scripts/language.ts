import assert from 'node:assert/strict'
import { player } from './player.ts'
import { localTestChain } from '../tests/chain/harness.ts'
import { checkpoints } from './descent.ts'
process.env.LETSDIG_OFFLINE='1'
const {out}=checkpoints(2,.68,1)
const asset=out[out.findIndex(o=>o.seals===3)-1]
const local=await localTestChain()
const p=await player('language',{touch:true,stage:true,width:390,height:844,chain:local.chainApi}).catch(async e=>{await local.close();throw e})
let ok=false,count=0,seed=2395
const {page,open,state,click,key,phase,wait}=p
const issues:string[]=[]
page.on('popup',()=>issues.push('popup'))
page.on('download',()=>issues.push('download'))
const test=(v:boolean,name:string)=>{if(!v)issues.push(name)}
async function flips(n:number,selector=''){
  for(let i=0;i<n;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    await wait((seed>>>23)%142)
    const before=await state()
    if(selector)await page.locator(selector).tap()
    else await key('l')
    await page.evaluate(()=>new Promise(requestAnimationFrame))
    const next=await state()
    test(before.lang!==next.lang,'unchanged '+before.phase+' '+count)
    test(next.lang===await page.locator('html').getAttribute('lang'),'stale document '+count)
    test(before.paused===next.paused,'lost pause')
    const check=await page.evaluate(()=>{
      const {lang,paused}=window.__dig.view()
      const root=document.querySelector('#photo[open],#wallet-dialog[open]')??document.getElementById(paused?'options':'bar')
      const tool=root?.querySelector('button[data-do=language],button[data-photo=language],button[data-wallet=language]')
      const text=tool?.textContent?.trim()
      const bad=Array.from(document.querySelectorAll<HTMLElement>('.panel h1,#photo h1,#wallet-title,#options .cap .btn,.geode-notes button,.wallet-tool,.geode-award,#speech b')).filter(el=>{
        const r=el.getBoundingClientRect()
        return r.width>0&&r.height>0&&getComputedStyle(el).visibility==='visible'&&
          (r.left< -1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+3)
      }).map(el=>el.tagName+'.'+el.className)
      if(text&&text!==(lang==='th'?'EN':'ไทย'))bad.push('language text')
      // Changing the cabinet language must leave the game dimmed behind it.
      if(paused&&document.getElementById('panel')!.getAnimations().some(a=>
        a.effect instanceof KeyframeEffect&&a.effect.getKeyframes().some(f=>f.opacity!==undefined)
      ))bad.push('language flash behind pause')
      return bad
    })
    if(check.length)issues.push(next.phase+' '+next.lang+' '+check.join(','))
    count++
  }
}
try{
  await open('th',asset)
  await key('1')
  await phase('camp')
  await page.waitForFunction(()=>window.__dig.view().audio.spoken?.language==='th')
  const spoken=(await state()).audio.spoken!
  await flips(1)
  const ongoing=(await state()).audio.spoken
  test(ongoing?.language==='th'&&ongoing.start===spoken.start,'restarted a speaking line')
  await page.waitForFunction(()=>!window.__dig.view().audio.spoken)
  await click('shop')
  await page.waitForFunction(()=>window.__dig.view().audio.spoken?.language==='en')
  await flips(5)
  await click('back')
  await click('stones')
  await phase('geode')
  await click('shake')
  await wait(210)
  test(await page.locator('.test-chime.heard svg').count()===1,'no pitch trace')
  await flips(4)
  await click('back')
  await click('radio')
  const draft=page.locator('#radio input')
  await draft.fill('แร่ที่เจอเมื่อกี้')
  await flips(4,'#bar [data-do=language]')
  test(await draft.inputValue()==='แร่ที่เจอเมื่อกี้','draft lost')
  await page.locator('#radio [data-close]').tap()
  await click('photo')
  await page.locator('#photo[open] [data-photo=save]:enabled').waitFor()
  await flips(4,'[data-photo=language]')
  await page.locator('[data-photo=save]').tap()
  await page.locator('#photo .proof img').waitFor()
  await flips(2,'[data-photo=language]')
  await page.locator('[data-photo=close]').tap()
  await key('2')
  await phase('mine')
  await flips(4)
  // Interrupt a held touch with a different input while the playfield stays mounted.
  const touch=await page.context().newCDPSession(page)
  const pad=page.locator('.thumbpad')
  const box=await pad.boundingBox()
  assert.ok(box&&box.width>0)
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
    {x:box.x+box.width*.5,y:box.y+box.height*.83,id:1}
  ]})
  assert.equal(await pad.getAttribute('data-direction'),'ArrowDown')
  await key('/')
  const paused=await state()
  assert.ok(paused.paused)
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await touch.detach()
  test(!(await pad.getAttribute('data-direction')),'thumb remains down during pause')
  await flips(4,'#options [data-do=language]')
  assert.equal((await state()).time,paused.time)
  await key('/')
  await key('7')
  await phase('forge')
  await flips(6)
  await key('Space')
  await phase('fire')
  await flips(6)
  await key('8')
  await phase('birth')
  await flips(4)
  await click('etch')
  await page.waitForFunction(()=>window.__dig.view().job?.status==='confirmed')
  await click('wallet')
  await wait(205)
  const tab=page.locator('#wallet-dialog')
  const language='[data-wallet=language]'
  const input=tab.locator('input[type=text]')
  const address='0x0102030405060708091011121314151617181920'
  await input.fill(address)
  await flips(2,language)
  test(await input.inputValue()===address,'lost destination')
  await tab.locator('[data-wallet=review]').tap()
  const confirm=tab.locator('[data-wallet=confirm]')
  test(await confirm.isDisabled(),'confirmation enabled too early')
  await flips(2,language)
  test(await confirm.isDisabled(),'confirmation changed during translation')
  await tab.locator('input[type=checkbox]').check()
  await flips(2,language)
  test(await tab.locator('input[type=checkbox]').isChecked(),'checkbox lost')
  test(await tab.locator('.wallet-to').textContent()===address,'recipient changed')
  await tab.locator('[data-wallet=edit]').tap()
  test(await input.inputValue()===address,'edit lost recipient')
  await tab.locator('[data-wallet=cancel]').tap()
  test(await page.locator('a[target=_blank]').count()===0,'opens new window')
  assert.equal(count,50)
  assert.deepEqual(issues,[])
  console.log(count+' seeded language changes during speech, shop, geode, radio, photo, pit, pause, forge, bellows, birth and wallet. No transfer.')
  ok=true
}finally{try{await p.close(ok)}finally{await local.close()}}
