import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'

process.env.LETSDIG_OFFLINE='1'
const {startServer}=await import('../server/app.ts')
const app=await startServer({stage:true,port:0})
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']}).catch(async e=>{await app.close();throw e})
try{
  const p=await browser.newPage({viewport:{width:1472,height:828}})
  const issues:string[]=[]
  p.on('pageerror',e=>issues.push(e.message.slice(0,90)))
  p.on('console',e=>{if(['error','warning'].includes(e.type()))issues.push(e.text().slice(0,90))})
  await p.goto(app.origin+'/?stage=1&qa=1&lang=en')
  await p.waitForFunction(()=>!!window.__dig)
  const key=(k:string)=>p.keyboard.press(k)
  const view=()=>p.evaluate(()=>window.__dig.view())
  const focus=()=>p.evaluate(()=>document.activeElement?.getAttribute('data-do'))
  await key('6')
  await p.locator('[data-do="sell-0"]').focus()
  const start=await view()
  assert.ok(start.stock[0]>=3)
  await key('Enter')
  assert.equal((await view()).stock[0],start.stock[0]-1)
  assert.equal(await focus(),'sell-0','the same sale control must retain keyboard focus')
  await key('Enter')
  await p.waitForTimeout(269)
  const paid=await view()
  assert.equal(paid.stock[0],start.stock[0]-2)
  assert.equal(Number(await p.locator('[data-value="stock0"]').textContent()),paid.stock[0])
  assert.equal(Number(await p.locator('[data-value="coins"]').textContent()),paid.coins)
  await key('7')
  await p.locator('.icon-btn[data-do="add-0"]').focus()
  const mix=(await view()).mix[0]
  await key('Enter')
  await key('Enter')
  assert.equal((await view()).mix[0],mix+2)
  assert.equal(await focus(),'add-0')
  await key('l')
  assert.equal((await view()).lang,'th')
  assert.equal(await focus(),'add-0')
  assert.deepEqual(issues,[])
  console.log('Counter and crucible kept the selected key across rapid repeated actions, count-up and language switch.')
}finally{await browser.close();await app.close()}
