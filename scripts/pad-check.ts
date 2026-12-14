import { confirmForge } from './forge-preview.ts'
import assert from 'node:assert/strict'
import { player } from './player.ts'
import { slots, BEAT } from '../src/core/beat.ts'
import { sum } from '../src/core/dna.ts'

/** Inject a controller at the standard browser boundary. No in-game shortcuts
 * or changes to physics. A hardware and Bluetooth check remains manual. */
type TestPad={axes:number[];buttons:{pressed:boolean;value:number}[];connected:boolean;index:number;mapping:string}
type PadWindow=Window & typeof globalThis & {testPad:TestPad}
const p=await player('controller',{stage:false,width:1280,height:720})
const {page,state,wait,phase,capture}=p
const shot=async(id:string,ms=0)=>assert.deepEqual(await capture(id,ms),[])
const press=async(id:number,after=80,hold=0)=>{
  await page.evaluate(async({id,hold})=>{
    const b=(window as PadWindow).testPad.buttons[id]
    b.pressed=true;b.value=1
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    if(hold)await new Promise(resolve=>setTimeout(resolve,hold))
    b.pressed=false;b.value=0
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  },{id,hold})
  if(after)await wait(after)
}
const axis=async(y:number,ms=0)=>{
  await page.evaluate(y=>{(window as PadWindow).testPad.axes[1]=y},y)
  if(ms)await wait(ms)
}
const focus=async()=>page.evaluate(()=>{
  const item=document.querySelector<HTMLElement>('.pad-focus')
  return item?.dataset.do??item?.dataset.var??item?.dataset.ask
})
const choose=async(name:string)=>{
  const seen=new Set<string|undefined>()
  for(let i=0;i<50;i++){
    const n=await focus()
    if(n===name)return
    if(seen.has(n))break
    seen.add(n)
    await press(5,0)
  }
  throw Error('Unreachable command '+name+' from '+Array.from(seen).join(','))
}
const execute=async(name:string)=>{await choose(name);await press(0)}
let ok=false
try{
  await page.addInitScript(()=>{
    const pad:TestPad={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false})),connected:true,index:0,mapping:'standard'}
    ;(window as PadWindow).testPad=pad
    Object.defineProperty(navigator,'getGamepads',{value(){return [pad,null,null,null]}})
  })
  await p.open('th')
  assert.ok(await page.evaluate(()=>document.hasFocus()&&navigator.getGamepads()[0]?.mapping==='standard'))
  await press(0,60,410)
  assert.equal((await state()).strikes,1)
  if(await page.locator('#pad-audio:visible').count())await page.locator('#pad-audio').click()
  for(let i=0;i<3;i++)await press(0,405)
  await phase('camp')
  assert.equal(await focus(),'dive')
  await shot('01-title',461)
  await press(8)
  assert.equal((await state()).lang,'en')
  await press(9)
  assert.equal((await state()).paused,true)
  await execute('tab-sound')
  await choose('master')
  await press(14)
  assert.equal(await page.locator('[data-var=master]').inputValue(),'95')
  await press(15)
  await shot('02-settings')
  await press(1)
  await phase('camp')
  await press(0)
  await phase('mine')
  await press(2,665)
  await shot('03-ping')
  await axis(.24,368)
  assert.equal((await state()).y,0)
  await axis(.97)
  await page.waitForFunction(()=>window.__dig.view().y>=5)
  await axis(0,215)
  await press(13,362)
  await press(7,257)
  const haul=sum((await state()).bag)
  assert.ok(haul>=3)
  await press(3)
  await phase('camp')
  await wait(352)
  assert.equal((await state()).history[0].assisted,false)
  assert.equal((await state()).history[0].lost,false)
  await press(10)
  assert.equal(await focus(),'memory')
  await press(0)
  assert.ok((await page.locator('#response').innerText()).length>1)
  await execute('air')
  await shot('03-radio')
  await press(1)
  await page.locator('#radio').waitFor({state:'hidden'})
  await execute('shop')
  await phase('shop')
  await shot('04-sale')
  await execute('sell')
  await execute('forge')
  await phase('forge')
  await execute('form-1')
  assert.equal((await state()).form,1)
  await choose('fire')
  await press(2)
  await shot('05-mix')
  await press(0)
  await phase('fire')
  await confirmForge(page,()=>press(0))
  const {heat}=await state()
  for(const beat of slots(heat)){
    await page.waitForFunction(t=>window.__dig.view().time>=t-.026,heat.start+beat*BEAT)
    await press(0,68)
  }
  await phase('birth')
  assert.ok((await state()).grade>=3)
  await press(2)
  await shot('06-pick',621)
  await execute('hall')
  await phase('hall')
  await execute('archive')
  assert.equal(await page.locator('[data-do=archive]').getAttribute('aria-pressed'),'true')
  await press(1)
  await phase('birth')
  await press(1)
  await phase('camp')
  await press(0)
  await phase('mine')
  await axis(.89)
  await page.waitForFunction(()=>window.__dig.view().y>0)
  await page.evaluate(()=>{
    ;(window as PadWindow).testPad.connected=false
    dispatchEvent(new Event('gamepaddisconnected'))
  })
  await wait(379)
  const y=(await state()).y
  await wait(723)
  assert.equal((await state()).y,y)
  await p.key('r')
  await phase('camp')
  assert.equal(await page.locator('.pad-focus').count(),0)
  console.log('Emulated standard gamepad, 1280 × 720 Chrome. Cold, settings, ping, analogue dig, safe climb, sale, precision fire, Hall, disconnect and keyboard recovery.')
  ok=true
}finally{await p.close(ok)}
