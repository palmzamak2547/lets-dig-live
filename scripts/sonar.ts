import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { player } from './player.ts'
import { DigGame } from '../src/core/game.ts'
import { ORES } from '../src/core/dna.ts'
import { fresh } from '../src/core/profile.ts'

// Pick real seeds by playing the same sweep that will run in the browser.
// Only the profile is set up for this check. No tile, position or sound overrides.
function mine(direction:number,seed:number){
  for(let n=seed;n<seed+500;n++){
    const profile=fresh(n)
    profile.helper=4
    profile.met=true
    const g=new DigGame(structuredClone(profile),true)
    g.jump(3)
    for(let j=0;j<340;j++)g.tick(.01)
    const target=g.bearing
    if(target && Math.sign(target.x)===direction)return {profile,target}
  }
  throw Error('No matching survey')
}
const phone=process.argv.includes('--phone'),en=process.argv.includes('--en')
const landscape=phone&&process.argv.includes('--landscape')
const lang=en?'en':'th'
const label='sonar-'+lang+(phone?landscape?'-landscape':'-phone':'')
const p=await player(label,{width:phone?landscape?640:360:1280,height:phone?landscape?360:640:720,touch:phone})
const {open,key,page,startAudio,stopAudio,capture,dir}=p
const answers:object[]=[]
const samples=[1,-1,0,1,-1,0]
for(let n=samples.length-1;n>0;n--){
  const i=randomInt(n+1)
  const tmp=samples[n];samples[n]=samples[i];samples[i]=tmp
}
let ok=false
try{
  for(const [i,direction] of samples.entries()){
    const {profile,target}=mine(direction,101+i*1024)
    if(!i)await open(lang,profile)
    else {
      await page.evaluate(profile=>localStorage.setItem('letsdig.stage.v1',JSON.stringify(profile)),profile)
      await page.reload()
      await page.locator('.cold-prompt').waitFor()
    }
    await key('1')
    await page.waitForFunction(()=>window.__dig.clock()>.47)
    await startAudio()
    await key('3',4070)
    const id=String(i+1).padStart(2,'0')
    await stopAudio(id)
    const lesson=page.locator('#lesson')
    assert.ok(await lesson.isVisible(),id+' hidden direction')
    const hint=await lesson.innerText()
    const arrow=direction<0?'←':direction>0?'→':''
    const ore=ORES[target.i]
    assert.ok(hint.includes(ore[lang]) && hint.includes(ore.note) && hint.includes('↓'+target.y))
    if(arrow)assert.ok(hint.includes(arrow+Math.abs(target.x)))
    else assert.doesNotMatch(hint,/[←→]/)
    assert.ok(await lesson.evaluate(el=>{
      const box=el.getBoundingClientRect()
      return box.left>=0 && box.right<=innerWidth && box.top>=0 && box.bottom<=innerHeight && el.scrollWidth<=el.clientWidth+2
    }),id+' clipped direction')
    answers.push({id,seed:profile.seed,side:['left','centre','right'][direction+1],x:target.x,y:target.y,hint})
    assert.deepEqual(await capture(id),[])
  }
  await writeFile(dir+'/answers.json',JSON.stringify(answers,null,2))
  console.log('Six shuffled game mixes in '+dir+'. Listen to the last note before checking answers.json.')
  ok=true
}finally {await p.close(ok)}
