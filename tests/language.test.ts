import assert from 'node:assert/strict'
import test from 'node:test'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { resumePlate } from '../src/ui/returning.ts'
import { applyStored,defaults,switchLanguage } from '../src/ui/settings.ts'

test('every interruption offers the other language separately from continuing or reloading',()=>{
  const g=new DigGame(fresh(42))
  g.phaseTo('fire')
  for(const kind of ['continue','back','conflict','graphics'] as const){
    const en=resumePlate(g,'en',kind,0)
    const th=resumePlate(g,'th',kind,0)
    assert.match(en,/type="button" class="btn language" data-do="language" lang="th" value="ภาษาไทย"/)
    assert.match(th,/type="button" class="btn language" data-do="language" lang="en" value="English"/)
    for(const html of [en,th]){
      assert.equal(html.match(/<button /g)?.length,1)
      assert.match(html,/<button type="button" autofocus/)
    }
    if(kind==='continue'){
      assert.match(en,/I kept the forge hot/)
      assert.match(th,/เฝ้าเตาไว้/)
    }
  }
})

test('language selection survives the handoff and reload, including explicit language links',t=>{
  const url=new URL('https://example.test/en')
  const state={current:1}
  const history={state,replaceState(saved:unknown,_title:string,next:URL){
    assert.equal(saved,state)
    url.href=next.href
  }}
  for(const [name,value] of Object.entries({location:url,history})){
    const previous=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{if(previous)Object.defineProperty(globalThis,name,previous);else Reflect.deleteProperty(globalThis,name)})
  }
  const prefs=defaults(false,'en',true,false)
  switchLanguage(prefs)
  assert.equal(url.href,'https://example.test/en')
  assert.equal(applyStored(defaults(false,'en',true,false),JSON.parse(JSON.stringify(prefs))).lang,'th')
  url.href='https://example.test/?daily=1&lang=th#camp'
  switchLanguage(prefs)
  assert.equal(url.href,'https://example.test/?daily=1&lang=en#camp')
  assert.equal(applyStored(defaults(false,'th',true,false),JSON.parse(JSON.stringify(prefs))).lang,'en')
})
