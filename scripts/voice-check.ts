import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { build } from 'vite'
import { chromium } from 'playwright-core'

const result=await build({
  configFile:false,envDir:false,logLevel:'error',publicDir:false,
  resolve:{alias:{'livekit-client':resolve('tests/voice/local-room.ts')}},
  build:{write:false,target:'es2022',minify:false,
    lib:{entry:'tests/voice/browser.ts',name:'voiceQA',formats:['iife']}}
})
const bundle=(Array.isArray(result)?result[0]:result)
if(!('output' in bundle))throw Error('No test bundle')
const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
try {
  const page=await browser.newPage()
  const issues:string[]=[]
  page.on('pageerror',e=>issues.push(e.name))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.type()+' '+m.text().slice(0,90))})
  const origin='http://127.0.0.1:10487'
  await page.route('**/*',r=>{
    if(r.request().url()===origin+'/')return r.fulfill({contentType:'text/html',body:'<title>Isolated voice test</title>'})
    if(r.request().url()===origin+'/api/agent/session'&&r.request().postDataJSON()?.lang==='th'){
      return r.fulfill({json:{token:'offline-fixture',seconds:60}})
    }
    issues.push('Unplanned request')
    return r.abort()
  })
  await page.goto(origin)
  await page.addScriptTag({content:bundle.output[0].code})
  const data=await page.evaluate('voiceQA.exercise()')
  assert.deepEqual(data,{closed:true,audible:true,muted:true,reply:true,released:true,textOnly:false,
    seconds:60,spoken:['อากาศ'],issues:[],lang:'th',context:true,clientTool:true})
  assert.deepEqual(issues,[])
  console.log('Chrome, ElevenLabs client and in-memory room passed. Synthetic mic silent, held and released, return audio, Thai transcript, tool and context. No live calls.')
}finally{await browser.close()}
