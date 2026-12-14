import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { at } from '../src/core/mine.ts'
import { actions, available, explicitSale, parse, respond, summary } from '../src/echo/tools.ts'
import { type OpenOptions, type Port, VoiceLink } from '../src/echo/voice.ts'

function setup(id=2){
  const g=new DigGame(fresh(56),true)
  g.jump(id)
  return g
}
test('Live and text tools only work after meeting Echo and outside tours, menus and the Hall',()=>{
  const g=setup(1)
  assert.equal(available(g),false)
  g.dive()
  assert.ok(available(g))
  g.attract=true
  const t=g.lastPing
  respond(g,'ping')
  assert.equal(t,g.lastPing)
  g.attract=false
  g.paused=true
  assert.equal(available(g),false)
  g.paused=false
  g.jump(1)
  g.hall()
  assert.equal(available(g),false)
})
test('Both languages parse mine commands, ignore unknown and ambiguous sales and never trade outside the stall',()=>{
  for(const [q,id] of Object.entries({'ขอปิงหน่อย':'ping','How much oxygen?':'air','แร่หายากอยู่ไหน':'mark',
    'ชี้โอปอลราตรี':'mark','moonpearl':'mark','last dive':'memory','รอบก่อน':'memory','what chord?':'alloy','ตีเหล็ก':'alloy'}))
    assert.equal(parse(q),id)
  for(const s of ['please sell my surplus!','sell spare ore','ขายส่วนเกิน','ช่วยขายแร่ที่เหลือหน่อยครับ']){
    assert.ok(explicitSale(s))
    assert.equal(parse(s),'sell')
  }
  for(const s of ['Sell','sell surplus?','sell all','Sell surplus and etch','do not sell surplus','How to sell surplus','ไม่ต้องขายส่วนเกิน','ขายส่วนเกินไหม','<b>sell surplus</b>','sell surplus'+'!'.repeat(220)]){
    assert.equal(parse(s),undefined)
  }
  const g=setup(6),before=g.p.coins
  respond(g,'sell','',false)
  assert.equal(g.p.coins,before)
  respond(g,'sell','',true)
  assert.ok(g.p.coins>before)
  assert.ok(g.p.stock.every((n,i)=>n>=g.p.flawless[i]))
  g.back()
  const after=JSON.stringify(g.p)
  respond(g,'sell','',true)
  assert.equal(JSON.stringify(g.p),after)
})
test('Mark follows an actual delayed sonar response, keeps cooldown and excludes a silenced vein',()=>{
  const g=setup()
  const hit=respond(g,'mark','nearest').signal!
  assert.ok(hit && hit.at>g.time)
  assert.equal(g.get(hit.x,hit.y),hit.i)
  const sent=g.lastPing
  g.tick(.1)
  respond(g,'ping')
  assert.equal(g.lastPing,sent)
  assert.ok(g.flash[at(hit.x,hit.y)]<hit.at)
  g.tick(hit.at-g.time+.01)
  assert.ok(g.flash[at(hit.x,hit.y)]>=hit.at)
  g.mob={kind:0,x:hit.x,y:hit.y,stun:50,hp:1,born:0,touch:0}
  const hidden=respond(g,'mark','nearest').signal
  assert.ok(!hidden || hidden.x!==hit.x || hidden.y!==hit.y)
  const a=respond(g,'air')
  assert.ok(a.message.en.includes(String(Math.ceil(g.air))))
  g.air=.1
  assert.match(respond(g,'air').message.en,/Ascend now/)
  const f=setup(7)
  const explanation=respond(f,'alloy')
  assert.deepEqual(explanation.chord,f.dna(1).alloy)
  assert.match(explanation.message.en,/C4/)
})
test('Memory and bounded agent context come from real saved history, excluding identifiers and the map',()=>{
  const g=setup(5)
  assert.match(respond(g,'memory').message.en,/first trip/)
  for(let i=0;i<4;i++){g.jump(5);g.air=.01;g.tick(.1);g.tick(2.3)}
  const memory=respond(g,'memory')
  assert.match(memory.message.en,/ran dry/)
  const info=JSON.parse(summary(g))
  assert.equal(info.recent.length,3)
  assert.ok(info.recent[0].lost)
  assert.doesNotMatch(Object.keys(info).join(' '),/seed|guest|address|key|cleared|token/i)
})
function harness(){
  const g=setup(6)
  let clock=100,connections=0,ended=0,cb:OpenOptions
  const holds:boolean[]=[],calls:string[]=[],results:boolean[]=[]
  const session:Port={hold:down=>{holds.push(down)},update:s=>calls.push(s),end:async()=>{ended++}}
  const link=new VoiceLink({
    clock:()=>clock,phase:()=>g.phase,state:()=>available(g)?summary(g):undefined,
    connect:async o=>{connections++;cb=o;o.reserve(60);return session},
    speak:()=>{},status:()=>{},tool:(id,req,yes)=>{results.push(yes);return respond(g,id,req,yes).message.en}
  })
  return {g,link,holds,results,calls,step:(ms:number)=>{clock+=ms;link.tick()},get options(){return cb!},
    get connections(){return connections},get ended(){return ended}}
}
test('Push to talk starts muted, has one reservation, throttles updates, closes on timeout and disarms stale tools',async()=>{
  const m=harness()
  await Promise.all([m.link.start('th'),m.link.start('th')])
  assert.equal(m.connections,1)
  assert.deepEqual(Object.keys(m.options.tools),actions.map(k=>'echo_'+k))
  assert.deepEqual(m.holds,[false])
  m.link.hold(true);m.link.hold(true);m.link.hold(false)
  assert.deepEqual(m.holds,[false,true,false])
  m.g.p.coins+=5
  m.step(900)
  assert.equal(m.calls.length,0)
  m.step(400)
  assert.equal(m.calls.length,1)
  m.step(60000)
  assert.ok(!m.link.started && m.options.signal.aborted)
  assert.equal(m.ended,1)
  assert.equal(m.options.tools.echo_sell(),'Session closed.')
  m.options.fail()
  assert.equal(m.ended,1)
})
test('Only a recent explicit player turn at the counter can authorize one voice sale',async()=>{
  const m=harness()
  await m.link.start('en')
  const {tools,heard}=m.options
  heard('user','sell surplus',0);tools.echo_sell()
  m.link.hold(true);heard('agent','sell surplus',1);tools.echo_sell()
  m.link.hold(false);heard('user','Do not sell surplus',2);tools.echo_sell()
  m.link.hold(true);heard('user','sell surplus',3);m.step(7000);tools.echo_sell()
  m.link.hold(false);m.link.hold(true);heard('user','ขายส่วนเกิน',4);tools.echo_sell()
  heard('user','ขายส่วนเกิน',4);tools.echo_sell()
  assert.deepEqual(m.results,[false,false,false,false,true,false])
  assert.ok(m.g.p.coins>0)
  m.link.stop()
  await m.link.start('th')
  assert.equal(tools.echo_ping(),'Session closed.')
  m.options.fail()
  assert.ok(!m.link.started && m.link.error)
})
test('A delayed connection after panel close cannot transmit audio or act on a new game',async()=>{
  const m=harness()
  const starting=m.link.start('en')
  m.link.stop()
  await starting
  assert.equal(m.ended,1)
  assert.equal(m.holds.length,0)
  assert.equal(m.options.tools.echo_mark(),'Session closed.')
  m.g.attract=true
  await m.link.start('th')
  assert.equal(m.connections,1)
})
