import assert from 'node:assert/strict'
import { player } from './player.ts'
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'
import QRCode from 'qrcode'

process.env.LETSDIG_OFFLINE='1'
const phone=process.argv.includes('--phone')
const poster=process.argv.includes('--poster')
const layout=phone?{width:360,height:640,touch:true,scale:2}:{width:1920,height:1080}
const chain=poster?undefined:await (await import('../tests/chain/harness.ts')).localTestChain()
const p=await player('photo'+(poster?'-poster':'')+(phone?'-phone':''),{...layout,stage:!poster,chain:chain?.chainApi})
  .catch(async e=>{await chain?.close();throw e})
const {page,key,state,click,phase,open,wait,dir}=p
let ok=false
const unexpected:string[]=[]
if(phone)page.on('download',()=>unexpected.push('download'))
page.on('popup',()=>unexpected.push('new window'))
const control=(action:string)=>page.locator('#photo [data-photo='+action+']')
const tap=async(action:string)=>phone?control(action).tap():control(action).click()
async function show(){
  if(phone)await click('photo')
  else await key('i')
  await page.locator('#photo[open] [data-photo=save]:enabled').waitFor()
  assert.equal(await page.evaluate(()=>!!document.querySelector('#photo[open] canvas')),true)
  const clipped=await page.evaluate(()=>Array.from(document.querySelectorAll<HTMLElement>('#photo button,#photo canvas,#photo input')).filter(e=>{
    const r=e.getBoundingClientRect()
    return r.top<0||r.left<0||r.right>innerWidth+1||r.bottom>innerHeight+1||e.scrollWidth>e.clientWidth+2
  }).map(e=>e.tagName+' '+(e.dataset.photo??'')))
  assert.deepEqual(clipped,[])
}
async function save(name:string,url?:string){
  const a=page.locator('#photo a')
  assert.equal(await a.isVisible(),!!url)
  if(url)assert.equal(await a.getAttribute('href'),url)
  const dest=dir+'/'+name+'.png'
  if(phone){
    await tap('save')
    const proof=page.locator('#photo .proof img')
    await proof.waitFor()
    const encoded=await proof.evaluate(async el=>{
      const image=el as HTMLImageElement
      await image.decode()
      const file=await (await fetch(image.src)).blob()
      return await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader()
        reader.onerror=reject
        reader.onload=()=>resolve(String(reader.result))
        reader.readAsDataURL(file)
      })
    })
    assert.match(encoded,/^data:image\/png;base64,/)
    await writeFile(dest,Buffer.from(encoded.split(',')[1],'base64'))
    await tap('edit')
    assert.deepEqual(unexpected,[])
  }else{
    const result=page.waitForEvent('download')
    await tap('save')
    const download=await result
    assert.match(download.suggestedFilename(),/^Lets-Dig-(Card|Photo)-(th|en)-\d+\.png$/)
    await download.saveAs(dest)
  }
  const {data,info}=await sharp(dest).removeAlpha().raw().toBuffer({resolveWithObject:true})
  const {width:w,height:h,channels}=info
  assert.deepEqual([w,h],phone?[1080,1920]:[1920,1080])
  let sum=0,bright=0
  for(let y=h*.28|0;y<h*.72;y+=6)for(let x=w*.19|0;x<w*.81;x+=6){
    const v=(y*w+x)*channels
    const max=Math.max(data[v],data[v+1],data[v+2])
    sum+=max
    if(max>112)bright++
  }
  assert.ok(sum>30_000&&bright>40,'blank scene')
  if(url){
    // Test every cell, its four-module margin and the link against the
    // actual confirmed transaction. Save this fixture to ignored work only.
    const matrix=QRCode.create(url,{errorCorrectionLevel:'M'}).modules
    const cell=Math.floor(256/(matrix.size+8))
    const size=cell*(matrix.size+8),startX=w-70-size,startY=h-70-size
    for(let y=-4;y<matrix.size+4;y++)for(let x=-4;x<matrix.size+4;x++){
      const row=startY+Math.floor((y+4.5)*cell)
      const column=startX+Math.floor((x+4.5)*cell)
      const dark=x>=0&&y>=0&&x<matrix.size&&y<matrix.size&&!!matrix.get(y,x)
      assert.equal(data[(row*w+column)*channels]<128,dark,'module '+x+','+y)
    }
  }
  return data
}
const inspect=async(id:string)=>page.screenshot({path:dir+'/'+id+'.jpg',quality:94,scale:'css'})
try{
  await open(phone?'th':'en')
  if(poster){
    for(let n=0;n<4;n++)await key('Space',652)
    await phase('camp')
    await wait(1000)
    await show()
    await save('camp')
    await key('Escape',280)
    await key('Space')
    await phase('mine')
    await wait(1760)
    await key('q',480)
    await show()
    await save('chime')
    await tap('language')
    await save('chime-th')
  }else{
    await key('3',532)
    await phase('mine')
    await inspect('00-before')
    await show()
    const frozen=await state()
    await key('r')
    await key('q')
    await inspect('01-card')
    const card=await save('cavern')
    await tap('format')
    const clean=await save('clean')
    assert.ok(!card.equals(clean))
    await page.locator('#zoom').focus()
    await key('End')
    const b=await page.locator('#photo canvas').boundingBox()
    assert.ok(b)
    await page.mouse.move(b.x+b.width*.5,b.y+b.height*.5)
    await page.mouse.down()
    await page.mouse.move(b.x+b.width*.7,b.y+b.height*.7,{steps:5})
    await page.mouse.up()
    await inspect('02-zoom')
    assert.ok(!clean.equals(await save('zoom')))
    await tap('reset')
    assert.ok(clean.equals(await save('center')))
    await tap('language')
    await tap('format')
    await wait(380)
    const after=await state()
    assert.equal(frozen.air,after.air)
    assert.equal(frozen.time,after.time)
    assert.notEqual(frozen.lang,after.lang)
    assert.equal(after.audio.state,'suspended')
    await tap('close')
    await wait(300)
    assert.ok((await state()).air<frozen.air)
    assert.equal((await state()).audio.state,'running')
    await key('8')
    await phase('birth')
    await wait(1350)
    await inspect('03-before')
    await show()
    await save('birth')
    await key('Escape',290)
    await key('e')
    await page.waitForFunction(()=>window.__dig.view().job?.status==='confirmed')
    const url=(await state()).job!.receipt!.url
    await show()
    await inspect('04-receipt')
    await save('anvil-local',url)
    await key('i')
    chain!.setOffline(true)
    await page.reload()
    await page.locator('.cold-prompt').waitFor()
    await key('1',330)
    await key('p')
    await phase('birth')
    await wait(1550)
    assert.ok((await state()).job?.receipt?.cached)
    await show()
    await inspect('05-cached')
    await save('anvil-cached',url)
    await tap('close')
    assert.equal(await page.locator('#photo').isVisible(),false)
  }
  ok=true
  assert.deepEqual(unexpected,[])
  console.log(poster?'Fresh Story postcards saved from the production game, disconnected.':
    'Photo, zoom, center, PNG, freeze, resume, original and every QR cell passed including cached reload.')
}finally{try{await p.close(ok)}finally{await chain?.close()}}
