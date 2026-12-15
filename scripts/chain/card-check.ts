// Run against the public game with a disposable guest. Never connect a wallet.
import assert from 'node:assert/strict'
import {readFile, mkdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {mainKey,mainRecording} from '../../src/chain/main-song.ts'

const origin='https://lets-dig.palmzamak2547.workers.dev'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']})
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1})
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.name))
  const tap=(action:string)=>page.locator('[data-do="'+action+'"]').tap()
  await page.goto(origin+'/?song='+mainKey(mainRecording)+'&lang=th')
  await page.locator('.cold-prompt').waitFor()
  for(let n=0;n<4;n++){
    await page.keyboard.press('Space')
    await page.waitForTimeout(490)
  }
  await page.locator('.main-song[data-proof=verified] .block-keys').waitFor()
  const invite=page.locator('.main-song .block-invite')
  await invite.locator('img').waitFor({state:'attached'})
  assert.equal(await invite.getAttribute('href'),origin+'/?song='+mainKey(mainRecording)+'&lang=th')
  assert.equal(await page.locator('[data-do=duet]').isVisible(),false)
  await tap('melody')
  await page.locator('.block-instrument[data-mode=answer]').waitFor()
  await tap('gemkey-1')
  await tap('gemkey-0')
  await page.locator('.block-instrument[data-mode=retry]').waitFor()
  assert.equal(await page.locator('.block-slots .lit').count(),0)
  for(const key of [2,4,1,3])await tap('gemkey-'+(key-1))
  const cover=page.waitForResponse(r=>/^\/share-th\.[a-f0-9]+\.jpg$/.test(new URL(r.url()).pathname))
  await tap('duet')
  assert.ok((await cover).ok(),'Missing versioned Thai cover')
  const save=page.locator('#duet [data-duet=save]')
  await save.waitFor()
  const [download]=await Promise.all([page.waitForEvent('download'),save.tap()])
  const dir='work/verification'
  await mkdir(dir,{recursive:true})
  const path=dir+'/melody.png'
  await download.saveAs(path)
  const png=await readFile(path)
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,1040])
  assert.equal(await page.locator('#duet').evaluate(d=>d.scrollWidth<=d.clientWidth),true)
  await page.keyboard.press('Escape')
  await page.locator('#duet').waitFor({state:'hidden'})
  await tap('back')
  await tap('dive')
  await page.locator('[data-do=ping]').waitFor()
  assert.match(await page.locator('#beat-help').innerText(),/4/)
  await tap('ping')
  assert.deepEqual(errors,[])
  console.log('Mobile guest saved the card and used the longer scan.',path)
}finally{await browser.close()}
