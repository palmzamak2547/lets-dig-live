import assert from 'node:assert/strict'
import type { Page } from 'playwright-core'
import type { Proof } from './evidence.ts'

type Buttons={
  act:(id:string,key?:string)=>Promise<void>
  phase:(name:string)=>Promise<void>
  snap:(name:string,ms?:number)=>Promise<void>
}

/** No stage jumps. Read the air gauge and lighted reticle for the first seal,
 * then take a second dive far enough to show recovery after a failed ascent. */
export async function deep(page:Page,phone:boolean,proof:Proof,{act,phase,snap}:Buttons){
  const wait=(ms:number)=>page.waitForTimeout(ms)
  let open=false,seen=false
  for(let dive=1;dive<=6&&!open;dive++){
    await act('dive','Space')
    await phase('mine')
    await wait(425)
    await act('ping','q')
    await wait(385)
    const mark=await page.locator('.mine-keys [data-do="strike"]').boundingBox()
    assert.ok(mark)
    for(let i=0;i<85;i++){
      const gauge=await page.evaluate(()=>({
        at:document.getElementById('hud')?.dataset.phase,
        air:Number(document.getElementById('air-number')?.textContent),
        cost:Number.parseInt(document.getElementById('cost')?.textContent||'',10),
        boss:!!document.querySelector('#bossbar:not([hidden])')
      }))
      if(gauge.at==='vista'){open=true;break}
      if(gauge.at!=='mine')break
      // Leave enough room for a shade hit between polling and the lift.
      if(gauge.air<=gauge.cost+9){
        await act('climb','r')
        break
      }
      if(!seen&&gauge.boss){
        seen=true
        await snap('motherlode')
      }
      await page.waitForFunction(()=>!!document.querySelector('#rhythm.pulse')||
        document.getElementById('hud')?.dataset.phase!=='mine',undefined,{timeout:2600})
      if(phone)await page.touchscreen.tap(mark.x+mark.width*.5,mark.y+mark.height*.5)
      else await page.keyboard.press('Space')
      await wait(312)
    }
    if(open){
      await phase('vista')
      await snap('reveal',1130)
      await act('climb','Space')
    }
    await phase('camp')
    assert.equal(await page.locator('.safe-summary .result.red').count(),0,'Missed the safe return')
    proof.sealDive=dive
    await act('shop','t')
    await phase('shop')
    await act('sell')
    await wait(314)
    const purse=Number(await page.locator('[data-value="coins"]').textContent())
    const price=Number(await page.locator('[data-do="tank"] .coin').textContent())
    if(purse>=price){
      await act('tank','u')
      await wait(260)
    }
    if(open){
      await act('helper','e')
      await snap('echo-upgrade',317)
      assert.ok(await page.locator('.upgrade').last().locator('.set').count(),'Echo upgrade missing')
    }
    await act('back','Escape')
    await phase('camp')
  }
  assert.ok(open&&seen,'Failed to open the first Motherlode')
  await act('dive','Space')
  await phase('mine')
  const mark=await page.locator('.mine-keys [data-do="strike"]').boundingBox()
  assert.ok(mark)
  let warned=false
  for(let i=0;i<180;i++){
    const gauge=await page.evaluate(()=>({
      at:document.getElementById('hud')?.dataset.phase,
      air:Number(document.getElementById('air-number')?.textContent),
      cost:Number.parseInt(document.getElementById('cost')?.textContent||'',10),
      low:!!document.querySelector('#urgent:not([hidden])')
    }))
    if(gauge.at!=='mine')break
    if(gauge.low&&!warned){
      warned=true
      await snap('low')
    }
    if(gauge.air<gauge.cost){
      await act('climb','r')
      break
    }
    if(phone)await page.touchscreen.tap(mark.x+mark.width*.5,mark.y+mark.height*.5)
    else await page.keyboard.press('Space')
    await wait(263)
  }
  await phase('collapse')
  await snap('collapse',482)
  await phase('camp')
  assert.ok(warned&&await page.locator('.safe-summary .result.red').count(),'Missing warning or loss report')
  await snap('recovered',392)
}
