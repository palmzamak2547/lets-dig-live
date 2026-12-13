import assert from 'node:assert/strict'
import { dailySeed, profileSlot } from '../src/core/day.ts'
import { fresh } from '../src/core/profile.ts'
import { sum } from '../src/core/dna.ts'
import { player } from './player.ts'

const phone=process.argv.includes('--phone')
const landscape=process.argv.includes('--landscape')
const size=phone?{width:landscape?640:360,height:landscape?360:640,scale:2,touch:true}:{width:1280,height:720}
const p=await player('daily'+(phone?landscape?'-land':'-phone':''),{stage:false,...size})
const {page,open,wait,key,phase,click,capture,state}=p
const first='2026-12-13', next='2026-12-14'
let ok=false
const snap=async(id:string)=>{
  assert.deepEqual(await capture(id,350),[])
  const issues=await page.evaluate(()=>Array.from(document.querySelectorAll<HTMLElement>('#hud .upper button,#hud .network,#hud .depth-badge')).filter(el=>{
    if(document.querySelector('#hud.pause'))return false
    const b=el.getBoundingClientRect()
    if(!b.width)return false
    const block=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)
    return el.matches('button')&&!el.contains(block) || b.left<-.3||b.right>innerWidth+.3||el.scrollWidth>el.clientWidth+2
  }).map(e=>e.outerHTML.slice(0,110)))
  assert.deepEqual(issues,[])
}
const read=(day:string)=>page.evaluate(slot=>JSON.parse(localStorage.getItem(slot)??'null'),profileSlot(false,day))
const begin=async()=>{
  await page.locator('.cold-prompt').waitFor()
  for(let i=0;i<4;i++)await key('Space',380)
  await phase('camp')
}
try{
  // Pin only JavaScript calendar time. requestAnimationFrame, performance
  // time and the real AudioContext continue to run through the rollover.
  await page.clock.setFixedTime(new Date('2026-12-14T06:59:59+07:00'))
  const origin=fresh(76342221)
  origin.coins=67
  origin.stock[0]=4
  origin.met=true
  await open(phone?'th':'en',origin)
  await begin()
  await snap('01-camp')
  await click('daily')
  await snap('02-daily')
  let s=await state()
  assert.equal(s.day,first)
  assert.equal(s.seed,dailySeed(first))
  assert.equal(s.coins,0)
  assert.deepEqual(await read(''),origin)
  await click('dive')
  await phase('mine')
  await key('o')
  await snap('03-mine')
  await wait(1030)
  for(let i=0;i<3;i++)await key('Space',490)
  assert.ok(sum((await state()).bag)>0)
  await page.clock.setFixedTime(new Date('2026-12-14T07:00:00+07:00'))
  assert.equal((await state()).day,first)
  await key('r')
  await phase('camp')
  const past=await read(first)
  assert.equal(past.history[0].assisted,false)
  assert.ok(sum(past.stock)>0)
  await snap('04-late')
  await key('/')
  await snap('05-settings')
  await key('Escape')
  await key('o',550)
  s=await state()
  assert.deepEqual([s.day,s.seed,s.stock,s.coins],['',origin.seed,origin.stock,origin.coins])
  await click('daily')
  await wait(250)
  const today=await read(next)
  assert.equal(today.seed,dailySeed(next))
  assert.deepEqual((await state()).history,[])
  assert.deepEqual(await read(first),past)
  await page.reload()
  await begin()
  assert.equal((await state()).day,next)
  assert.deepEqual(await read(next),today)
  await key('l')
  await snap('06-next')
  await key('/')
  await click('toggle-stage')
  assert.ok((await state()).stage)
  assert.equal((await state()).day,'')
  await key('Escape')
  assert.equal(await page.locator('[data-do=daily]').count(),0)
  await key('o')
  assert.equal((await state()).day,'')
  await key('/')
  await click('toggle-stage')
  await key('Escape')
  assert.equal((await state()).day,next)
  assert.deepEqual(await read(''),origin)
  assert.deepEqual(await read(first),past)
  assert.deepEqual(await read(next),today)
  const url=new URL(page.url())
  url.searchParams.set('daily',first)
  await page.goto(url.href)
  await page.locator('.cold-prompt').waitFor()
  s=await state()
  assert.equal(s.day,first)
  assert.deepEqual(s.stock,past.stock)
  assert.equal(s.history.length,1)
  url.searchParams.set('daily','2026-02-31')
  await page.goto(url.href)
  await page.locator('.cold-prompt').waitFor()
  s=await state()
  assert.equal(s.day,'')
  assert.equal(s.seed,origin.seed)
  ok=true
  console.log('UTC midnight while playing, previous bank, fresh map, restart, Stage isolation, language and Story return passed.')
}finally{await p.close(ok)}
