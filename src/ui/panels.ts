import { strikeControls,strikePrompt } from './seal.ts'
import { instrument, type Exhibit } from './exhibit.ts'
import { skillCosts } from '../core/cores.ts'
import { oreForecast } from './forecast.ts'
import { AURAS, auraOf } from '../core/aura.ts'
import { journalKey } from './journal.ts'
import { photoScene } from './postcard.ts'
import { available } from '../echo/tools.ts'
import type { ChainClient, Confirmation } from '../chain/index.ts'
import { sigil } from '../chain/index.ts'
import { blockLink } from '../chain/protocol.ts'
import { keys, songLink, type BlockSong } from '../chain/song.ts'
import { cardURL } from './song-card.ts'
import { scanBonus, type MainView } from '../chain/main-song.ts'
import { MAX_LEVEL, seamStrength, ROWS, SEALS, stratumAt, capacity, echoPeriod, pingReach, tankRate, voiceFloor } from '../core/mine.ts'
import { FORMS, alloyPercentages, firstWords, nameOf, ORES, stats, sum } from '../core/dna.ts'
import { MAX_MIX, MIN_MIX, SHADE_ID, SHADE_PRICE, SKILL_GAIN, type DigGame } from '../core/game.ts'
import { wordList } from '../core/words.ts'
import { HEROES } from '../core/lines.ts'
import type { Settings } from './settings.ts'
export { settings } from './cabinet.ts'
import { coreNames, cuts, gifts, labels, lodes, region, textFor, traits, type Translate } from './copy.ts'
import { esc,gem,icon,key,logo,type Mark } from './symbols.ts'

export type PanelState={ duet?:import('./duet.ts').Duet; g:DigGame; prefs:Settings; net:ChainClient; wide?:boolean; heard?:string; noOutput?:boolean; update?:boolean; desk?:import('./cabinet.ts').Cabinet; notice?:import('../core/lines.ts').Text }
const btn=(action:string,text:string,hot='',mark?:Mark,style='',disable=false,title='')=>
  '<button data-do="'+action+'" class="btn '+style+'"'+(disable?' disabled':'')+
  (title?' aria-label="'+esc(title)+'" title="'+esc(title)+'"':
    action==='back'||action==='refresh'?' aria-label="'+esc(text)+'"':'')+'>'+
  (mark?icon(mark):'')+(text?'<span>'+text+'</span>':'')+(hot?key(hot):'')+'</button>'
const small=(action:string,mark:Mark,title:string,style='')=>btn(action,'','',mark,'icon-btn '+style,false,title)
const campReturn=(t:Translate)=>btn('back',t('กลับค่าย','Camp'),'','flag','camp-return',false,t('กลับค่าย','Back to camp'))
const coin=(n:number,purse=false)=>'<b class="coin">'+icon('coin')+(purse?'<span data-value="coins">'+n+'</span>':n)+'</b>'
const chapter=(text:string)=>'<div class="chapter"><i></i>'+text+'<i></i></div>'
// Each field keeps its own label, icon or unit when the group wraps.
const fields=(...items:string[])=>'<span class="readings">'+items.filter(Boolean).map(v=>'<span>'+v+'</span>').join(' ')+'</span>'
const amount=(n:number,total:number,t:Translate)=>n+t(' จาก ',' of ')+total
const address=(v?:string)=>v?v.slice(0,6)+'…'+v.slice(-4):'…'
const coreMarks=['shadow','brassCore','hushCore'] as const
const tradeResources=(g:DigGame,l:Settings['lang'])=>'<div class="bank">'+coin(g.p.coins,true)+
  ORES.map((o,i)=>i<4||g.p.stock[i]?'<span title="'+o[l]+'">'+gem(i)+'<b data-value="stock'+i+'">'+g.p.stock[i]+'</b></span>':'').join('')+
  g.storedCores.map((n,i)=>i&&!n?'':'<span class="core" title="'+coreNames[i][l]+'">'+icon(coreMarks[i])+n+'</span>').join('')+'</div>'

const toolIcon:Mark[]=['pick','drill','hammer']
const zoneTabs=(g:DigGame,l:Settings['lang'])=>g.unlocked?'<div class="ore-tabs">'+region.map((z,i)=>{
  if(i>g.unlocked)return ''
  const n=sum((g.phase==='forge'?g.mix:g.p.stock).slice(i*4,i*4+4))+(g.phase==='shop'?g.storedCores[i]:0)
  return '<button data-do="zone-'+i+'" aria-pressed="'+(g.orePage===i)+'">'+z[l]+(n?' <b>'+n+'</b>':'')+'</button>'
}).join('')+'</div>':''
const oreGroup=(page:number,fn:(o:typeof ORES[number],i:number)=>string)=>ORES.map((o,i)=>Math.floor(i/4)===page?fn(o,i):'')
export function top({prefs,g,net,noOutput,update}:PanelState){
  const l=prefs.lang,t=textFor(l)
  if(g.phase==='cold')return strikeControls(prefs,false,false,noOutput)
  const status=net.state.status
  const statusText=status==='online'?t('เชื่อมต่อแล้ว','Online'):status==='checking'?t('กำลังเชื่อมต่อ','Connecting'):
    status==='disabled'?t('ในเครื่อง','Local'):t('ออฟไลน์','Offline')
  const netText='<div class="network '+status+'"><i></i>KUB Testnet <small>'+statusText+'</small></div>'
  const release=update?btn('update',t('อัปเดต','Update'),'','reroll','daily cyan reload',false,
    t('บันทึกแล้วเปิดเกมเวอร์ชันใหม่','Save and reload the new version')):netText
  const daily=prefs.stage?'':btn('daily',prefs.day?t('กลับเนื้อเรื่อง','Story'):t('ประจำวัน','Daily'),'O','calendar','daily'+(prefs.day?' on':''),false,
    prefs.day?t('กลับไปเหมืองเดิม (O)','Back to Story (O)'):t('เข้าเหมืองประจำวัน ใช้เซฟแยก (O)','Enter today’s mine in a separate save (O)'))
  const label= g.phase==='hall'||g.inPit?'':g.phase==='camp'?'<div class="camp-menu">'+release+daily+'</div>':
    '<div class="back-row">'+btn('back',t('กลับ','Back'),'Esc','back','subtle')+(g.phase==='birth'?netText:'')+'</div>'
  return '<div class="upper">'+(g.phase==='fire'||g.phase==='quench'?'':label)+
    '<div class="tools">'+(prefs.stage?'<button data-do="settings" class="stage-flag" title="'+t('ตั้งค่าโหมดเวที','Stage settings')+'"><i></i>STAGE</button>':prefs.day?'<button data-do="settings" class="stage-flag day-flag" title="'+prefs.day+' UTC">'+t('รายวัน','DAILY')+'</button>':'')+
    (photoScene(g)?small('photo','camera',t('ถ่ายรูป (I)','Photo mode (I)')):'')+
    (available(g)?btn('radio',HEROES.echo,'C','echo','contact',false,t('คุยกับเอคโค (C)','Talk to Echo (C)')):'')+
    btn('language',l==='th'?'EN':'ไทย','',undefined,'language',false,t('เปลี่ยนเป็นภาษาอังกฤษ (L)','Switch to Thai (L)'))+
    small('mute',prefs.muted||noOutput?'mute':'sound',noOutput?t('เบราว์เซอร์นี้เล่นเสียงไม่ได้','Audio unavailable in this browser'):t('เปิดหรือปิดเสียง (M)','Mute or unmute (M)'))+
    small('settings','settings',t('ตั้งค่าและวิธีเล่น (Esc)','Settings and controls (Esc)'))+'</div></div>'
}
export function cold({g,prefs}:PanelState) {
  return strikePrompt(prefs,g.strikes)
}
function lightBalance(g:DigGame,t:Translate){
  const bank=g.p.light
  const pending=bank.pending.reduce((n,c)=>n+(c.hall===bank.hall?c.rare:0),0)
  const last=bank.last
  if(!pending && !last && !g.p.stock[11])return ''
  const words=pending?t('รอยืนยัน '+pending+' ชิ้น',pending+' awaiting allocation'):
    last?t('ได้รับ '+last.granted+' จาก '+last.asked+' ชิ้น',last.granted+' of '+last.asked+' granted')+
      (last.granted<last.asked?t(' ที่เหลือเป็นผลึกนิทรา','. The rest became Sleep Quartz.'):''):
    t('ในเครื่อง','Local only')
  return '<div class="daily-grant">'+gem(11)+fields(t('แสงสุดท้าย','Last Light'),words)+'</div>'
}
export function camp({g,prefs,net}:PanelState) {
  const l=prefs.lang,t=textFor(l),p=g.p,first=!p.met,ready=sum(p.stock)>=MIN_MIX
  const latest=p.history[0]
  const goal=!g.pick
    ? ready?t('ตีอีเต้อเล่มแรก','Forge your first pick'):t('เก็บแร่ให้ครบ 3 ชิ้น','Collect 3 pieces of ore')
    : p.seals<SEALS.length
      ? t('เปิดผนึกชั้น ','Break the seal on floor ')+SEALS[p.seals]/ROWS
      : t('เปิดครบทั้ง 3 ผนึกแล้ว','All 3 seals open')
  const goalHint=first?'<small class="first-goal">'+t('ขุดแร่ 3 ชิ้นแล้วกลับค่าย','Bring back 3 pieces of ore')+'</small>':
    g.nextPingBonus?'<small class="first-goal">'+t('ระยะสแกนครั้งแรก +','First Ping range +')+g.nextPingBonus+t(' ช่อง',g.nextPingBonus===1?' tile':' tiles')+'</small>':''
  const stops=g.liftStops,stop=g.destination
  const lift=stops.length>1?'<label class="journal-key chapter-key lift-select">'+icon('dive')+
    region[stratumAt(stop)][l]+' <span aria-hidden="true">▾</span><select id="lift-stop" aria-label="'+
    t('เลือกเขตเริ่มต้น','Choose starting biome')+'">'+stops.map(row=>{
      const zone=stratumAt(row)
      const name=region[zone][l]+' ('+coreNames[zone][l]+')'
      return '<option value="'+row+'"'+(row===stop?' selected':'')+'>'+t('ชั้น ','Floor ')+(row/ROWS+1)+' '+name+'</option>'
    }).join('')+'</select></label>':''
  const dive=btn('dive',t('ลงเหมือง','Dive')+goalHint,'Space','dive',first||g.pick?'gold':'')
  const buttons=first? dive :
    btn('shop',t('ร้านค้า','Trade'),'T','shop')+
    btn('forge',t('ตีอีเต้อ','Forge'),'F','anvil',ready&&!g.pick?'gold':'')+dive+
    (g.pick?btn('pick',t('อีเต้อ','My picks'),'P','pick'):'')+btn('hall',t('หอเสียง','Hall'),'H','hall')
  const record=net.state.lastDive
  const recordPill = record?'<a class="last-dive" rel="noreferrer" href="'+record.url+'">'+icon('record')+
    (record.cached?t('สำเนา ','Cached '):'')+'#'+record.block+' '+icon('link')+'</a>':''
  const story=!prefs.stage&&prefs.day?'<div class="tagline">'+t('เหมืองประจำวันที่ ','Daily mine for ')+prefs.day+' UTC</div>':journalKey(p,l,true)
  return (first?'<div class="mast">'+logo()+story+'</div>':
    '<div class="camp-label">'+chapter(!prefs.stage&&prefs.day?prefs.day+' UTC':goal)+(latest?'<div class="safe-summary">'+
      '<span class="result '+(latest.lost?'red':'')+'">'+fields(t('ชั้น ','Floor ')+latest.floor,
      (latest.lost?t('เสียของครึ่งกระเป๋า','Lost half the haul'):t('กลับมาอย่างปลอดภัย','Safe return')))+'</span>'+
      '<div class="summary-values"><span>'+icon('bag')+'+'+latest.count+'</span><i></i><span>'+icon('echo')+'+'+latest.bonus+
      '</span><i></i><span>'+(latest.assisted?t('รอบสาธิต','Assisted'):t('สถิติ ','Best ')+String(p.best).padStart(2,'0'))+'</span></div></div>':'')+
      recordPill+'<div class="camp-links">'+(p.dives&&!prefs.day?journalKey(p,l,false):'')+lift+'</div></div><div class="vault">'+tradeResources(g,l)+
      lightBalance(g,t)+(p.geodes.length?btn('stones',fields(t('เขย่าจีโอด','Shake a geode'),String(p.geodes.length)),'B','geode','stones'):'')+'</div>')+
    '<nav class="dock '+(first?'single':'')+'">'+buttons+'</nav>'+
    (first?'<button class="tiny-hall" data-do="hall">'+icon('hall')+labels.hall[l]+' '+key('H')+'</button>':'')
}

function lostBag(g:DigGame,t:Translate){
  const total=sum(g.bag)+g.shadow+g.stones.length
  const lost=Math.ceil(total/2), kept=total-lost
  const cause=g.failure==='guardian'?t('บอสโจมตีจนอากาศหมด','The guardian drained your air'):
    g.failure==='shade'?t('เงาโจมตีจนอากาศหมด','A shade drained your air'):
    g.failure==='strike'?t('อากาศหมดตอนขุด','That strike used the last of your air'):t('อากาศหมด','Out of air')
  const tally=total?'<span>'+icon('bag')+t('เก็บได้ '+kept+' ชิ้น','Kept '+kept)+'</span><span>'+icon('shadow')+t('เสียไป '+lost+' ชิ้น','Lost '+lost)+'</span>':
    '<span>'+icon('bag')+t('ของยังอยู่ครบ','Nothing lost')+'</span>'
  return '<section class="collapse-title panel" role="status"><div class="fall-cause">'+icon('flag')+'<div><small>'+
    t('ปักธงไว้ที่ชั้น '+g.floor,'Flag left on floor '+g.floor)+'</small><h2>'+cause+'</h2></div></div>'+
    '<div class="fall-tally">'+tally+'</div>'+btn('retry',t('ลงเหมืองอีกครั้ง','Dive again'),'Space','pick','gold full')+'</section>'
}
export function mine({prefs,g}:PanelState) {
  const l=prefs.lang,t=textFor(l)
  const oreRow=oreGroup(g.zone,(o,i)=>'<span style="--tint:'+o.hue+'" title="'+o[l]+t(' เสียง ',' plays ')+o.note+'">'+gem(i)+'<b id="ore'+i+'">0</b></span>').join('')
  const source=g.shaft?.source
  const origin=source?'<span class="vein-source" title="'+t('ตำแหน่งแร่จากบล็อก KUB','Ore layout from KUB block')+' '+source.block+'">KUB #'+source.block+'</span>':''
  return '<section class="depth-badge"><div class="depth-bolt">'+icon('floor')+'<b id="floor"></b></div><div class="place"><small>'+t('ชั้น','Floor')+' <span id="row"></span></small>'+region[g.zone][l]+origin+'</div></section>'+
    '<div class="air-meter" id="air-meter"><div class="dial"><svg aria-hidden="true" viewBox="0 0 100 100"><circle id="air-arc" cx="50" cy="50" r="47" stroke-width="5.5" pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 50 50)"/><circle class="reserve-arc" cx="50" cy="50" r="47" stroke-width="5.5" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 50 50)"/></svg><i class="pointer"></i><div><b>O<span>2</span></b><strong id="air-number"></strong></div></div>'+
    '<div class="air-box"><div><b>'+t('อากาศ','AIR')+'</b><strong id="air-percent"></strong></div>'+
    '<div class="air-track"><i id="air-fill"></i><s id="air-mark"></s></div>'+
    '<div class="cost-line">'+icon('recall')+t('เตือนเมื่อเหลือ','Low air at')+' <b id="cost"></b></div></div></div>'+
    '<div class="haul bank">'+(g.zone?'<span class="prior" title="'+t('ของจากเขตอื่น','Other regions')+'">'+icon('bag')+'<b id="earlier">0</b></span>':'')+oreRow+'<span class="core" title="'+coreNames[g.zone][l]+'">'+icon(coreMarks[g.zone])+'<b id="drop">0</b></span><span id="geode-bag" hidden>'+icon('geode')+'<b id="geode-count">0</b></span></div>'+
    '<div class="echoLink">'+icon('echo')+'<span>'+HEROES.echo+'</span><b id="helped"></b><em id="link-strength"></em></div>'+
    '<div class="aim" id="aim"><svg viewBox="0 0 96 96" aria-hidden="true">'+
      '<path d="M2 22V7Q2 2 7 2H22M74 2H89Q94 2 94 7V22M94 74V89Q94 94 89 94H74M22 94H7Q2 94 2 89V74"/>'+
      '<circle cx="48" cy="48" r="31"/></svg><svg class="aim-wave" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="39"/></svg><span id="rock-health" hidden><i></i><b></b></span></div>'+
    '<span id="reach-tip" role="status" hidden>'+t('ขุดไม่ถึง','Out of reach')+'</span>'+
    '<div id="wave-mark" aria-hidden="true" hidden><i></i></div>'+
    '<div id="bossbar" class="bossbar" hidden><b>'+lodes[g.zone][l]+'</b><div>'+Array.from({length:g.needed},()=>'<i></i>').join('')+'</div><small id="boss-count"></small></div>'+
    '<div class="rhythm" id="rhythm">'+
      '<div class="beat-rail"><div class="pulse-line"><div class="rhythm-track"><i></i><i></i><span></span></div>'+
        '<div class="breath"><span>O₂</span><b id="breath-left"></b><i></i></div></div>'+
      (!g.p.dives&&!g.pick?'<button data-do="practice" class="practice-key">'+t('ฝึกฟรี','Practice')+'</button>':'')+'</div>'+
      '<strong id="beat-help"></strong></div>'+
    '<div id="urgent" class="urgent" hidden>'+icon('tank')+'<b>'+t('อากาศใกล้หมด','LOW AIR')+'</b>'+key('R')+'</div>'+
    '<div class="thumbpad" role="group" aria-label="'+t('ลากไปทางที่อยากขุด','Drag to move and dig')+'">'+('<i>'+icon('right')+'</i>').repeat(4)+'<b class="spindle">'+icon(toolIcon[g.pick?.dna.form??0])+'</b></div>'+
    '<div class="mine-keys">'+btn('ping','<b class="ping-name">'+t('สแกน','Ping')+'</b> <b class="ping-count">'+g.pingsLeft+'</b>','Q','ping','cyan')+
    '<div class="dig-controls"><div class="walk-keys">'+key('W')+key('A')+key('S')+key('D')+'</div><span>'+t('ขุดตามทิศ','Dig and move')+'</span>'+
    btn('jump',t('กระโดด','Jump'),'jump','jump','leap')+
    btn('strike',t('ขุด','Dig'),'Space',toolIcon[g.pick?.dna.form??0],'dig-hit')+'</div>'+
    btn('climb',t('กลับค่าย','Ascend'),'R','recall','recall')+'</div>'+
    '<div id="lesson" class="lesson"></div>'+
    (g.phase==='return'?'<div class="cutline">'+(g.homeSong?
      '<div class="home-chord" aria-hidden="true">'+g.bag.flatMap((n,i)=>n?[gem(i)]:[]).slice(0,3).join('')+'</div>'+
      chapter(t('บทเพลงพากลับบ้าน','The song that leads us home'))+'<small>'+t('ปลอดภัยแล้ว','Safe aboard')+'</small>':
      chapter(t('ปลอดภัยแล้ว กำลังกลับค่าย','Safe aboard. Returning to camp.')))+'</div>':
      g.phase==='collapse'?lostBag(g,t):'')
}
function skills(g:DigGame,t:Translate){
  const p=g.p,have=g.storedCores
  const materials=coreNames.map(({th,en},type)=>{
    const start=type?SEALS[type-1]/ROWS+1:1,end=SEALS[type]/ROWS
    return '<div><b>'+icon(coreMarks[type])+t(th,en)+' <em>'+have[type]+'</em></b><small>'+
      t('ชั้น '+start+' ถึง '+end,'Floors '+start+' to '+end)+'</small></div>'
  }).join('')
  const names=[t('แรงสะเทือน','Resonance'),t('เกราะเงา','Shade guard'),t('สูดลึก','Deep breath'),t('สแกนเพิ่ม','Extra ping')]
  const effects=[t('ขุดแรงขึ้นเมื่อตีตรงจังหวะ','More power on the beat'),t('เสียอากาศน้อยลงเมื่อถูกโจมตี','Less air lost to attacks'),t('ได้อากาศเพิ่มเมื่อปราบเงา','Extra air per shade defeated'),t('จำนวนครั้งที่สแกนได้ต่อเที่ยว','Pings per dive')]
  const marks=['pick','shadow','tank','ping'] as const
  const rows=g.skillRanks.map((rank,i)=>{
    const costs=skillCosts(i),price=costs[rank],max=rank===costs.length
    const effect=(n:number)=>i===3?String(n+1):String(n*SKILL_GAIN[i])+(i===2?' O₂':'%')
    const gain=effect(rank)+(max?'':' → '+effect(rank+1))
    const blocked=max||p.coins<price.coins||have.some((n,k)=>n<price.types[k])
    const need=(n:number,held:number)=>n>held?' class="short"':''
    const label=names[i]+(max?t(' เต็มแล้ว',' at maximum'):t(' ใช้ '+price.coins+' เหรียญ',' costs '+price.coins+' coins')+
      price.types.map((n,k)=>n?t(' '+coreNames[k].th+' '+n,', '+n+' '+coreNames[k].en+(n===1?'':'s')):'').join(''))
    const cost=max?t('เต็มแล้ว','Max'):'<b'+need(price.coins,p.coins)+'>'+icon('coin')+price.coins+'</b><span class="core-cost">'+
      price.types.map((n,k)=>n?'<b'+need(n,have[k])+'>'+icon(coreMarks[k])+n+'</b>':'').join('')+'</span>'
    return '<div class="upgrade skill-row">'+icon(marks[i])+'<div><b>'+names[i]+
      ' <span class="level-rack" aria-label="'+amount(rank,costs.length,t)+'">'+costs.map((_,n)=>'<i'+(n<rank?' class="set"':'')+'></i>').join('')+
      '</span></b><small>'+effects[i]+'</small><strong>'+gain+'</strong></div>'+
      btn('learn-'+i+'-'+rank,cost,'',max?'check':undefined,'skill-buy '+(max?'mastered':blocked?'subtle':'gold'),blocked,label)+'</div>'
  }).join('')
  return '<article class="panel shop-panel skills-panel"><div class="panel-head"><h1>'+t('สกิลติดตัว','Skills')+
    '</h1><div class="skill-purse">'+coin(p.coins,true)+'</div></div>'+
    '<div class="core-purse">'+materials+'</div><p class="hint counter-slip"><span>'+t('ปราบเงาเพื่อเก็บแก่น ขีดใต้ของที่ยังขาด','Defeat shades for cores. Underlined items are in short supply.')+
    '</span><strong id="purchase" role="status" hidden></strong></p>'+rows+
    '<div class="panel-foot">'+btn('back',t('กลับร้าน','Back to trade'),'Esc','back','subtle')+
    '<small>'+t('สกิลมีผลทุกครั้งที่ลงเหมือง','Skills apply on every dive')+'</small></div></article>'
}
export function shop({g,prefs}:PanelState) {
  const l=prefs.lang,t=textFor(l),p=g.p
  if(g.skillPage)return skills(g,t)
  const left=g.sellable>0
  const rows=oreGroup(g.orePage,(o,i)=>'<button class="sale" style="--tint:'+o.hue+'" data-do="sell-'+i+'" title="'+t('ขาย'+o[l]+' 1 ชิ้น','Sell one piece of '+o[l])+'" '+(p.stock[i]?'':'disabled')+'>'+
    gem(i)+'<strong data-value="stock'+i+'">'+p.stock[i]+'</strong><small>'+o[l]+'</small>'+coin(o.price)+'</button>').join('')
  const cost=(kind:string)=>kind==='tank'?coin(g.nextTank):g.nextLink?
    '<span class="resource">'+gem(g.nextLink[0])+' × '+g.nextLink[1]+'</span>':''
  return '<article class="panel shop-panel"><div class="panel-head stall-head"><div><span class="eyebrow">'+fields(region[g.orePage][l],t('ชั้น ','Floor ')+String(g.orePage?SEALS[g.orePage-1]/ROWS+1:1).padStart(2,'0'))+'</span><h1>'+labels.stall[l]+'</h1></div>'+
    btn('skills',t('สกิลติดตัว','Skills'),'','star','open-skills cyan')+coin(p.coins,true)+'</div>'+
    (g.unlocked?zoneTabs(g,l):'<div class="subhead">'+(left?t('แตะแร่เพื่อขายทีละชิ้น','Tap an ore to sell one piece.'):t('ยังไม่มีแร่ในคลัง','No ore in storage'))+'</div>')+'<div class="sale-grid">'+rows+
    '<button data-do="sell-'+(SHADE_ID+g.orePage)+'" class="sale core-sale" '+(g.storedCores[g.orePage]?'':'disabled')+'>'+icon(coreMarks[g.orePage])+'<strong>'+g.storedCores[g.orePage]+'</strong><small>'+coreNames[g.orePage][l]+'</small>'+coin(SHADE_PRICE)+'</button></div>'+
    (left?btn('sell',t('ขายส่วนเกิน','Sell surplus'),'Space','coin','gold full'):btn('mineagain',t('ลงไปหาแร่','Mine some ore'),'Space','dive','gold full'))+
    '<p class="hint counter-slip"><span>'+(left?t('เก็บแร่ไร้ตำหนิและของที่ใช้ตีอีเต้อ อัปเอคโคกับสกิลไว้ให้','Keeps flawless ore and supplies for forging, Echo and skills.'):t('ขุดแล้วกลับค่าย เอามาขายที่นี่ได้เลย','Bring ore back to camp to sell it here.'))+'</span><strong id="purchase" role="status" hidden></strong></p>'+
    ['tank','helper'].map((kind,i)=>{
      const value=i?p.helper:p.tank,max=value===MAX_LEVEL,next=max?value:value+1
      const title=i?t('หูของเอคโค','Echo’s hearing'):t('ถังอากาศ','Oxygen tank')
      const detail=i?
        fields(t('ชั้น ','Floor ')+voiceFloor(next),t('สแกน '+pingReach(next)+' ช่อง','Ping '+pingReach(next)),t('ขุดทุก '+echoPeriod(next)+' วิ','Ore every '+echoPeriod(next)+'s')):
        fields((max?'':capacity(value)+' → ')+capacity(next)+' O₂',t('ประหยัดอากาศ ','Air use −')+Math.round(100*(1-tankRate(next)))+'%')
      const price=i&&g.nextLink?ORES[g.nextLink[0]][l]+' × '+g.nextLink[1]:String(g.nextTank)
      return '<div class="upgrade">'+icon(i?'echo':'tank')+'<div><b>'+title+
        ' <span class="level-rack" aria-label="'+amount(value,MAX_LEVEL,t)+'">'+Array.from({length:MAX_LEVEL},(_,k)=>'<i'+(k<value?' class="set"':'')+'></i>').join('')+'</span></b><small>'+detail+'</small></div>'+
        btn(kind,max?t('เต็มแล้ว','Max'):cost(kind),max?'':i?'E':'U',max?'check':undefined,'upgrade-price',max,title+(max?t(' เต็มแล้ว',' at maximum'):t(' ราคา ',' costs ')+price))+'</div>'
    }).join('')+
    '<div class="panel-foot">'+btn('back',t('กลับ','Back'),'Esc','back','subtle')+btn('forge',t('ไปตีอีเต้อ','Forge a pick'),'F','anvil','cyan',!left)+'</div></article>'
}
function tuner(t:Translate,note:string,fire=false) {
  const off=t('ฮัม ','Hum ')+note
  const title=fire?t('ปิดไมค์แล้วกดตามจังหวะ','Stop humming and tap instead'):
    t('เปิดหรือปิดไมค์ ฮัมตามเสียงแร่ ไมค์ใช้ในเครื่องเท่านั้น','Toggle mic to hum the ore note. On this device only.')
  return '<button id="hum" data-do="hum" class="btn'+(fire?' meter':'')+'" title="'+title+'" aria-label="'+title+'" aria-pressed="false"'+
    (!note&&!fire?' disabled':'')+'>'+icon('mic')+'<span data-off="'+off+'">'+off+'</span><i></i>'+key('V')+'</button>'
}
export function forge({g,prefs}:PanelState) {
  const l=prefs.lang,t=textFor(l),n=g.mixTotal,p=g.p
  const need=Math.max(0,MIN_MIX-n)
  const charge=Array.from({length:MAX_MIX},(_,i)=>{
    let index=0,count=0
    for(;index<g.mix.length;index++)if((count+=g.mix[index])>i)break
    return '<i'+(i<n?' style="--tone:'+ORES[index].hue+'"':'')+'></i>'
  }).join('')
  const sample=n?g.dna(1):null, data=sample?stats(sample):null
  const rows=oreGroup(g.orePage,(o,i)=>'<div role="group" aria-label="'+o[l]+'" aria-describedby="forecast-'+i+'" class="ore-line '+(g.mix[i]?'selected':'')+'" style="--tint:'+o.hue+'">'+
    '<button class="ore-name" data-do="add-'+i+'">'+gem(i)+'<span><b>'+o[l]+'</b><small>'+fields(o.note,t('มี ','Stock ')+p.stock[i],p.flawless[i]?'✦ '+p.flawless[i]:'')+'</small></span></button>'+
    '<div class="quantity">'+btn('sub-'+i,'','','minus','icon-btn',!g.mix[i],t('ลด','Remove')+' '+o[l])+'<b>'+g.mix[i]+'</b>'+btn('add-'+i,'','','plus','icon-btn',g.mix[i]>=p.stock[i]||n>=MAX_MIX,t('เพิ่ม','Add')+' '+o[l])+'</div>'+
    oreForecast(t,g.mix,i,sample,data)+'</div>').join('')
  const power=data?data.power.toFixed(2)+t(' ถึง ',' to ')+stats(g.dna(g.mixFlawless?5:4)).power.toFixed(2):'…'
  const forms='<div class="forms">'+FORMS.map((f,i)=>'<button data-do="form-'+i+'" aria-pressed="'+(i===g.form)+'">'+icon(toolIcon[i])+f[l]+'</button>').join('')+'</div>'
  return '<article class="panel forge-panel'+(g.unlocked?' extended':'')+'"><div class="forge-body"><div class="panel-head"><div><span class="eyebrow">'+labels.camp[l]+'</span><h1>'+t('เลือกแร่ตีอีเต้อ','Choose your ore')+'</h1></div><div class="mix-amount"><div class="charge">'+charge+'</div>'+n+' <small>'+t('จาก ','of ')+MAX_MIX+'</small></div></div>'+
    forms+'<div class="form-hint"><span>'+cuts[g.form][l]+'</span><b>'+t('แรงขุด ','Power ')+power+'</b></div>'+
    '<div class="aura-odds"><b>'+t('ลุ้นออร่าขั้น 3 ขึ้นไป','Aura odds at grade III or higher')+'</b><span>'+
    AURAS.map(a=>'<span style="--halo:'+a.hue+'">'+a[l]+' <strong>'+a.odds+'%</strong></span>').join('')+
    '</span></div>'+
    (zoneTabs(g,l)||'<p class="hint">'+(need?t('ขาดอีก '+need+' ชิ้น','Need '+need+' more'):t('ใส่แร่ 3 ถึง 8 ชิ้น แตะคลื่นเพื่อฟังคอร์ด','Mix 3 to 8 pieces. Tap the wave to hear the chord.'))+'</p>')+
    '<div class="ore-set"><div class="forecast-label">'+(n===MAX_MIX?t('เอาแร่ออกก่อนเพิ่มชิ้นใหม่','Remove a piece to change the mix'):n?t('ผลเมื่อเพิ่มแร่ 1 ชิ้นที่ขั้น 1','Effect of 1 more piece at grade I'):t('จุดเด่นของแร่แต่ละชนิด','What each ore does'))+'</div>'+
    rows+'</div><div class="mix-strip">'+g.mix.map((v,i)=>'<i style="background:'+ORES[i].hue+';flex:'+v+'"></i>').join('')+'</div>'+
    '<div class="preview">'+(data?
      '<button data-do="audition" class="listen-chord">'+icon('wave')+'<div><b>'+fields(labels[data.trait][l],...ORES.filter((_,i)=>g.mix[i]).map(o=>o.note))+'</b><small>'+traits[data.trait][l]+'</small></div></button>'+
      '<button class="gift" data-do="gift" title="'+t('ใช้แร่สำรอง 1 ชิ้นเพื่อสุ่มโบนัสใหม่','Spend 1 spare ore to roll a new bonus')+'">'+icon('reroll')+'<div>'+labels[data.gift][l]+'<small>'+t('สุ่มใหม่ 1 แร่','Reroll for 1 ore')+'</small></div></button>':
      '<small>'+t('เลือกแร่เพื่อฟังคอร์ด','Add ore to hear it')+'</small>')+'</div>'+
    '<div class="cap-note"><b>'+t('ตีเป๊ะ +2 แต้ม +1 เหรียญ','Perfect +2 pts and +1 coin')+'</b> '+
    t('ทุก 3 แต้มขึ้น 1 ขั้น','Gain a grade every 3 pts.')+' '+
    (g.mixFlawless?t('สูงสุดขั้น 5','Max grade V.'):t('สูงสุดขั้น 4 ถ้าใช้แร่ไร้ตำหนิถึงขั้น 5','Max grade IV, or V with flawless ore.'))+
    (data&&!need?'<div>'+t('เปิดไมค์แล้วฮัม '+ORES[data.dominant].note+' ค้างไว้เพื่อสูบลมแทนการกด','Hold '+ORES[data.dominant].note+' with the mic on to pump hands-free.')+'</div>':'')+'</div></div>'+
    '<div class="panel-foot">'+campReturn(t)+(p.tuned?btn('quick',t('ตีด่วนขั้น 2','Quick forge II'),'G','strike','',n<MIN_MIX):'')+
    (need&&sum(p.stock)<MIN_MIX?btn('mineagain',t('ขุดเพิ่ม','Mine more'),'','dive','cyan grow'):tuner(t,data?ORES[data.dominant].note:''))+btn('fire',t('เริ่มตี','Start forging'),'Space','flame','gold grow',n<MIN_MIX)+'</div></article>'
}
export function fire({prefs,g}:PanelState){
  const t=textFor(prefs.lang)
  const preview=g.forgePreview
  return '<div class="fire-head">'+chapter(fields(preview?t('ลองจังหวะ','Preview'):labels.camp[prefs.lang],g.heat.bpm+' BPM'))+'<h1 id="movement"></h1><p id="fire-cue"></p>'+tuner(t,'',true)+'</div>'+
  '<div class="bellows-gauge"><i id="heat"></i><span id="heat-mark"></span></div>'+
  '<div class="hammer-track" id="hammer-track"><div class="strike-line"></div><div class="needle"><b></b></div>'+
    [0,1,2,3].map(i=>'<i data-i="'+i+'"></i>').join('')+'</div>'+
  '<div class="fire-stats"><div id="hits">'+Array(7).fill('<i></i>').join('')+'</div><div id="grade"></div>'+
  '<div class="forge-pay"><span id="forge-points"></span><b>'+icon('coin')+'<span id="forge-coins"></span></b></div></div>'+
  '<nav class="dock">'+(preview?btn('back',t('แก้สูตร','Recipe'),'Esc','back'):'')+btn('strike',t('ตี','Strike'),'Space','strike','gold')+'</nav>'
}
const stars=(n:number,l:Settings['lang'])=>'<div class="stars" aria-label="'+(l==='th'?'ขั้น ':'Grade ')+n+'">'+Array.from({length:5},(_,i)=>'<i class="'+(i<n?'lit':'')+'"></i>').join('')+'</div>'
function quench(g:DigGame,t:Translate){
  const dna=g.pick!.dna,d=stats(dna),base=stats({...dna,grade:1})
  const power=(d.power-base.power).toFixed(2)
  const chance=(v:number)=>(v*100).toFixed(1)+'%'
  return '<div class="quenching">'+chapter(t('ตีได้ขั้น ','Forged at grade ')+dna.grade)+
    '<div class="forge-receipt"><strong>'+t('แรงขุด +','Power +')+power+'</strong><b>'+icon('coin')+'+'+
    g.forgeCoins+t(' เหรียญ',g.forgeCoins===1?' coin':' coins')+'</b>'+
    '<small>'+t('โอกาสได้แร่เพิ่ม ','Extra ore chance ')+chance(base.bonus)+' → '+chance(d.bonus)+'</small></div></div>'
}
function receiptHtml(receipt:Confirmation,t:Translate) {
  return '<div class="receipt"><a href="'+receipt.url+'" rel="noreferrer"><div class="qr" data-qr="'+receipt.url+'"></div>'+
    '<span><strong>'+(receipt.cached?t('สำเนาล่าสุด','Cached receipt'):t('จารึกแล้ว','Etched'))+'</strong><b>#'+receipt.block+'</b><small>KUBScan '+icon('link')+'</small></span></a></div>'
}
function lastReceipt(net:ChainClient,t:Translate){
  const last=net.state.lastEtch
  return last?'<div class="last-receipt"><small>'+t('จารึกล่าสุด','Last confirmed')+'</small>'+receiptHtml(last,t)+'</div>':''
}
export function birth({g,prefs,net}:PanelState) {
  const l=prefs.lang,t=textFor(l),p=g.p.picks
  const pick=g.pick
  if (!pick)return ''
  const dna=pick.dna, d=stats(dna), name=nameOf(dna,pick.reroll), words=firstWords(dna)
  const hits=Math.ceil(seamStrength(1,0)/d.power)
  const aura=auraOf(dna)
  const halo=aura?'<span class="tool-aura" style="--halo:'+aura.hue+'">'+icon('star')+
    t('ออร่า'+aura.th,aura.en+' aura')+' <b>'+aura.odds+'%</b></span>':''
  const job=net.getEtch(dna),receipt=job?.receipt,status=net.state.status
  const lock=!!job
  const reason=job?.reason||net.state.reason
  const deferred=status!=='online'||job?.status==='retry'
  const temporary=net.queueInMemoryOnly?t('เก็บคำขอในแท็บนี้เท่านั้น','Queue held in this tab only'):''
  const pending=reason==='daily-gas'?t('โควตาวันนี้เต็มแล้ว','Daily limit reached'):
    reason==='reserve'?t('รอค่าแก๊สบน Testnet','Waiting for Testnet gas'):
    reason==='rate'?t('จะลองให้อีกครั้ง','We’ll retry shortly'):
    reason==='not-deployed'||reason==='no-signer'?t('พักการจารึกชั่วคราว','Etching is paused'):
    deferred?t('รอส่งเมื่อออนไลน์','Queued until online'):t('กำลังรอยืนยัน','Awaiting receipt')
  const move=receipt?.tokenId?net.getMove(receipt.tokenId):undefined
  const discovery=net.getDiscovery(dna)
  const first=discovery?.status==='confirmed'?discovery.receipt:undefined
  const etch=receipt?receiptHtml(receipt,t):job?
    '<div class="etch-pending">'+icon('record')+'<div><b>'+(job.status==='rejected'?t('จารึกไม่สำเร็จ','Etch rejected'):
      pending)+'</b><small>'+
      (job.status==='rejected'?t('ตรวจสอบการเชื่อมต่อ','Check the chain connection'):temporary||
        (deferred?t('เข้าคิวแล้ว เล่นต่อได้เลย','Queued. Keep playing.'):t('ยังไม่ได้รับใบยืนยัน','No receipt yet')))+'</small></div></div>':
    btn('etch',status==='disabled'?t('เข้าคิวจารึก','Queue on device'):t('จารึกบน Testnet','Save to Testnet'),'E','record','gold full')
  const help=status==='online'?t('จารึกแล้วจะเปลี่ยนชื่อไม่ได้','The name is final once submitted.'):
    temporary||(status==='disabled'?t('ยังไม่ส่งขึ้น Testnet เข้าคิวแล้วเปลี่ยนชื่อไม่ได้','Queuing locks the name. Nothing sent to Testnet yet.'):
    t('ออฟไลน์อยู่ เก็บคำขอไว้ในเครื่องได้','Offline requests stay on this device.'))
  const transfer=!receipt?.tokenId?'':move?.receipt?
    '<a class="move-note" href="'+move.receipt.url+'" rel="noreferrer">'+
    (move.receipt.cached?t('สำเนา ','Cached '):'')+t('ย้ายไป ','Sent to ')+address(move.receipt.to)+' '+icon('link')+'</a>':
    move&&move.status!=='rejected'?'<span class="move-note">'+t('กำลังรอยืนยันการโอน','Transfer pending')+'</span>':
    (move?'<span class="move-note failed">'+t('โอนไม่สำเร็จ ตรวจสอบที่อยู่','Transfer declined. Check the address.')+'</span>':'')+
    btn('wallet',t('ย้ายไปกระเป๋า','Move to wallet'),'','wallet','subtle full',status!=='online'||receipt.cached)
  const parts=alloyPercentages(dna.alloy).map((n,i)=>n?'<span class="resource" title="'+
    ORES[i][l]+' '+amount(dna.alloy[i],16,t)+'">'+gem(i)+n+'%</span>':'').join('')
  return '<div class="birth-title">'+chapter(t('อุปกรณ์ของฉัน '+FORMS[dna.form][l],'My '+FORMS[dna.form].en))+
    '<h1>'+esc(name[l])+'</h1><div class="tool-grade">'+stars(dna.grade,l)+halo+'</div>'+(first?'<a class="first-ribbon" rel="noreferrer" href="'+first.url+'">'+icon('star')+(first.cached?t('สำเนา ','Cached '):'')+t('ผู้ค้นพบคนแรก','World First')+ ' #'+first.block+' '+icon('link')+'</a>':'')+'</div>'+
    '<div class="etch-side panel mini"><div class="side-title">'+icon(toolIcon[dna.form])+' '+fields(FORMS[dna.form][l],amount(g.p.equipped+1,p.length,t))+'</div>'+
      '<h2>'+labels[d.trait][l]+'</h2><div class="recipe">'+parts+'</div>'+
      '<div class="stat"><span>'+t('แรงขุด','Power')+'</span><b>'+d.power.toFixed(2)+
        (dna.grade>1?' <em class="grade-gain" title="'+t('รวมโบนัสเทียบกับขั้น 1 แล้ว','Includes bonus over grade I')+'">(+'+(d.power-stats({...dna,grade:1}).power).toFixed(2)+')</em>':'')+'</b></div>'+
      '<div class="stat"><span>'+t('หิน 4 HP','4 HP rock')+'</span><b>'+t(hits+' ครั้ง',hits===1?'1 hit':hits+' hits')+'</b></div>'+
      '<div class="stat"><span>'+t('อากาศที่ใช้ต่อครั้ง','Air per strike')+'</span><b>'+d.strikeAir.toFixed(2)+'</b></div>'+
      '<div class="stat"><span>'+t('กดคลาดได้','Timing margin')+'</span><b>±'+Math.round(d.window*1000)+' ms</b></div>'+
      '<div class="boon">'+icon('star')+'<span><b>'+labels[d.gift][l]+'</b><small>'+gifts[d.gift][l]+'</small></span></div></div>'+
    '<div class="sigil-side panel mini"><div class="sigil">'+sigil(dna)+'</div>'+etch+transfer+
    (!lock?'<small class="etch-help">'+help+'</small>':'')+'</div>'+
    '<button class="replay-pick" aria-label="'+esc(words[l])+'" data-do="sound-pick">'+icon('sound')+t('ฟังเสียง','Play sound')+'</button>'+
    '<nav class="dock">'+(p.length>1?btn('prev','', '←','back','',false,t('ก่อนหน้า','Previous')):'')+campReturn(t)+
    (!lock?btn('rename',t('สุ่มชื่อ','New name'),'N','reroll'):'')+btn('dive',t('ลงเหมือง','Dive'),'Space','dive',receipt?'':'cyan')+
    btn('hall',t('หอเสียง','Hall'),'H','hall',receipt?'gold':'')+
    (p.length>1?btn('next','','→','right','',false,t('ถัดไป','Next')):'')+'</nav>'
}
function listeningStand(p:Exhibit,l:Settings['lang'],cached:boolean) {
  const t=textFor(l),d=p.dna
  const source=p.source==='device'?t('อีเต้อในเครื่อง','On this device'):
    (cached?t('สำเนา ','Cached '):'')+(p.source==='first'?t('ผู้ค้นพบคนแรกในบล็อก ','World First in block '):'KUB Testnet #')+p.number
  const notes=ORES.flatMap((o,i)=>d.alloy[i]?['<span data-note="'+i+'" title="'+esc(o[l])+' '+amount(d.alloy[i],16,t)+'">'+gem(i)+o.note+'</span>']:[]).join('')
  return '<aside class="listening-stand" data-source="'+p.source+'"><div class="stand-title">'+chapter(source)+
    '<h2>'+esc(p.name[l])+'</h2>'+stars(d.grade,l)+'</div>'+
    '<div class="stand-player"><div class="stand-notes">'+notes+'</div>'+
    btn(p.source==='device'?'sound-pick':'audition-pick',t('ฟังเสียง','Play sound'),'Q','sound','cyan',false,
      p.source==='device'?t('ฟังเสียงอีเต้อในเครื่อง','Hear the pick on this device'):'')+
    '</div></aside>'
}
function gemBoard(song:BlockSong,l:Settings['lang'],t:Translate,reward='',duet=''){
  return '<section class="block-instrument">'+
    '<strong>'+t('ทำนองจากบล็อก','Block melody')+' '+song.block+'</strong>'+
    '<div class="block-slots" aria-hidden="true">'+keys.map(()=>'<i></i>').join('')+'</div>'+
    '<span role="status" aria-live="polite">'+t('กดฟังทำนอง แล้วแตะแร่ตามลำดับที่สว่าง','Play the melody, then tap the gems in the same order.')+'</span>'+
    '<div class="block-keys">'+keys.map((ore,i)=>'<button data-do="gemkey-'+i+'" style="--ore:'+ORES[ore].hue+'" aria-label="'+
      (i+1)+' '+ORES[ore][l]+' '+ORES[ore].note+'">'+gem(ore)+'<b>'+(i+1)+'</b>'+ORES[ore].note+'</button>').join('')+'</div>'+
    '<div class="melody-controls">'+btn('melody',t('ฟังทำนอง','Play melody'),'','play','gold')+duet+'</div>'+(reward?'<p class="main-reward">'+reward+'</p>':'')+'</section>'
}
function inviteLink(share:string,t:Translate){
  return share?'<a class="block-invite" href="'+esc(share)+'" target="_blank" rel="noopener noreferrer">'+
      '<span data-qr="'+esc(share)+'"></span><span aria-live="polite">'+t('คัดลอกลิงก์ท้าเพื่อน','Copy challenge link')+'</span></a>':''
}

function mainHall(view:MainView,l:Settings['lang'],daily:boolean,duet?:PanelState['duet']){
  const t=textFor(l),song=view.song,ready=view.status==='verified'
  const status=ready?t('ตรวจทำนองแล้ว','Melody verified'):song?t('ตัวอย่างที่บันทึกไว้','Recorded example'):t('กำลังอ่านบล็อก','Reading block')
  const head='<article class="hall panel main-song" data-proof="'+view.status+'"><div class="panel-head"><div>'+
    '<span class="eyebrow">'+fields('KUB MAINNET','96',status)+'</span><h1>'+t('จำทำนองให้ได้','Match the melody')+'</h1></div>'+
    '<div class="hall-actions">'+btn('refresh',t('รอบใหม่','New round'),'','reroll','',!song)+btn('back',t('กลับ','Back'),'Esc','back','cyan')+'</div></div>'
  const foot='<div class="main-foot"><button data-do="records">'+icon('back')+'KUB Testnet</button><span>'+
    t('เล่นฟรี ไม่ต้องต่อกระเป๋า','Play free without a wallet.')+'</span></div></article>'
  if(!song)return head+'<div class="hall-empty" role="status">'+icon('wave')+t('กำลังโหลดทำนอง…','Loading the melody…')+'</div>'+foot
  const bonus=scanBonus(song)
  const link=(url:string,source:string,value:string)=>'<a class="block-read" href="'+url+'" target="_blank" rel="noopener noreferrer"><span>'+
    source+'</span><b>'+value+'</b>'+icon('link')+'</a>'
  const units=song.transfer?.units.padStart(7,'0')
  const reward=!ready?t('เชื่อมต่อไม่ได้ ลองเล่นตัวอย่างโดยไม่มีโบนัส','Connection unavailable. Practice round without bonuses.'):
    daily?t('รอบฝึกซ้อม ไม่มีโบนัสในเหมืองรายวัน','Practice only in the daily mine'):
    t('แตะถูกครบ 4 เสียง ลงเหมืองรอบหน้าจะสแกนครั้งแรกได้ไกลขึ้น '+bonus+' ช่อง','Match all 4 notes. On your next dive, your first Ping reaches '+bonus+(bonus===1?' tile':' tiles')+' farther.')
  const share=ready&&typeof location!=='undefined'&&location.protocol==='https:'?cardURL(location.origin,song,l):''
  const seal=ready&&!daily&&duet?btn('duet',duet.proof?t('ดูคำท้า','View duet'):t('การ์ดทำนอง','Melody card'),'',undefined,'cyan engrave'):''
  const mark=ready&&!daily&&duet?duet.label(l):''
  return head+'<div class="block-stage">'+gemBoard(song,l,t,reward,seal)+
    '<section class="block-source"><b>'+icon('wave')+t('ที่มาของทำนอง','Inside this melody')+'</b>'+
    '<p>'+ (song.solana?t('เกมใช้ข้อมูลบล็อกจาก KUB และ Solana เลือก 4 เสียง','The KUB and Solana blocks set the four notes.'):
      t('เกมใช้ข้อมูลบล็อก KUB เลือก 4 เสียง','The KUB block sets the four notes.'))+' '+t('เสียงแร่จาก ElevenLabs','Ore sounds by ElevenLabs.')+'</p>'+
    '<div class="main-sources">'+link('https://kubscan.com/block/'+song.block,'KUB',String(song.block))+
    (song.solana?link('https://explorer.solana.com/block/'+song.solana.slot,'Solana'+
      (song.slotSource==='reference'?t(' (บันทึกไว้)',' (saved)'):song.slotSource==='cache'?t(' (แคช)',' (cached)'):''),
      String(song.solana.slot)):'')+
    (song.transfer&&units?link('https://kubscan.com/tx/'+song.transfer.tx,'USDT',units.slice(0,-6)+'.'+units.slice(-6)):'')+'</div>'+
    (ready&&song.transfer&&!daily?'<small>'+t('แตะถูก +1 ช่อง ข้อมูลการโอน USDT เดิมเพิ่มอีก '+(bonus-1)+' ช่อง คุณไม่ต้องจ่ายเงิน','Match for 1 tile. A past USDT transfer adds '+(bonus-1)+' more. No payment needed.')+'</small>':'')+
    (mark?'<small class="duet-mark">'+esc(mark)+'</small>':'')+
    inviteLink(ready&&!daily&&duet?.link()||share,t)+'</section></div>'+foot
}
export function hall({prefs,net,g,wide,heard,duet}:PanelState) {
  const l=prefs.lang,t=textFor(l),s=net.state,alt=g.archive
  if(s.main)return mainHall(s.main,l,!!prefs.day,duet)
  const song=alt?undefined:s.song
  const h=song?undefined:s.hall
  const focus=song&&s.hall?undefined:instrument(alt,g.pick,h,heard)
  const split=wide && focus
  const status=h?.cached?t('ออฟไลน์ ใช้สำเนาล่าสุด','Offline with saved data'):s.status==='checking'?t('กำลังเชื่อมต่อ','Connecting'):
    s.status==='online'&&song&&!s.observedBlock?t('ตัวอย่างที่บันทึกไว้','Recorded example'):
    s.status==='online'?t('อ่านจากบล็อก ','Block ')+(song?.block??h?.block??''):s.status==='disabled'?t('พักการจารึก','Etching paused'):t('ออฟไลน์','Offline')
  const picks=h?.picks.map((p,i)=>'<div class="hall-row'+(focus?.source==='pick'&&focus.row===i?' current':'')+'">'+
    '<button data-do="play-'+i+'"><span class="mark">'+sigil(p.dna)+'</span><span><b>'+esc(p.name[l])+'</b><small>'+fields(address(p.owner),labels[stats(p.dna).trait][l])+'</small></span>'+
    stars(p.dna.grade,l)+icon('play')+'</button><a class="explore" href="'+p.url+'" rel="noreferrer">#'+p.tokenId+' '+icon('link')+'</a></div>').join('')
  const dives=h?.dives.map((d,i)=>'<a class="rank" rel="noreferrer" href="'+d.url+'"><i>'+String(h.page*8+i+1).padStart(2,'0')+
    '</i><span>'+address(d.owner)+'</span><b>'+t('ชั้น ','F')+d.floor+'</b>'+icon('link')+'</a>').join('')
  const firsts=h?.firsts?.map((d,i)=>{
    const names=fields(...d.dna.alloy.map((n,k)=>n?ORES[k].note:''))
    const recipe=wordList(d.dna.alloy.flatMap((n,k)=>n?[ORES[k][l]+' '+amount(n,16,t)]:[]),l)
    return '<div class="hall-row'+(focus?.source==='first'&&focus.row===i?' current':'')+'"><button data-do="first-'+i+'" title="'+esc(recipe)+'"><span class="mark">'+sigil(d.dna)+'</span><span><b>'+
      names+'</b><small>'+fields(address(d.owner),labels[stats(d.dna).trait][l])+'</small></span>'+icon('play')+
      '</button><a class="explore" href="'+d.url+'" rel="noreferrer">#'+d.block+' '+icon('link')+'</a></div>'
  }).join('')
  const markers=h?.markers?.map(m=>'<a class="rank marker '+(m.lost?'lost':'safe')+'" href="'+m.url+'" rel="noreferrer">'+
    icon('flag')+'<span><b>'+address(m.owner)+'</b><small>'+
    fields(m.lost?t('อากาศหมด','Out of air'):t('ขึ้นลิฟต์','Lift'),t('แถว ','Row ')+m.y,'X '+(m.x>0?'+':'')+m.x,
      m.granted?'✦ +'+m.granted:'')+'</small></span><b>'+t('ชั้น ','F')+m.floor+'</b>'+icon('link')+'</a>').join('')
  const supply=h?.supply
  const word=supply?t('เหลือ ','')+amount(supply.remaining,supply.cap,t)+t(' วันนี้ตามเวลา UTC',' left today (UTC)'):
    t('ไม่มีข้อมูลโควตา','No quota data')
  const count=(value:number|undefined)=>value!==undefined?'<span>'+value+'</span>':s.status==='checking'?'<span>…</span>':''
  const observed=!h && s.observedBlock
  const share=song?songLink(song.block):''
  const stage=song?'<div class="block-stage">'+gemBoard(song,l,t)+
    '<section class="block-source"><b>'+icon('wave')+(observed?t('อ่านจาก KUB Testnet','Read from KUB Testnet'):t('ตัวอย่างที่บันทึกไว้','Recorded example'))+'</b>'+
    '<p>'+t('แฮชของบล็อกเลือกโน้ต 4 ตัว เสียงแร่สร้างด้วย ElevenLabs','The block hash picks four notes. ElevenLabs made the ore sounds.')+'</p>'+
    '<code title="'+song.hash+'">'+song.hash.slice(0,10)+'…'+song.hash.slice(-8)+'</code>'+
    '<a class="block-read" href="'+blockLink(song.block)+'" target="_blank" rel="noopener noreferrer">'+
    t('ดูบล็อก ','View block ')+song.block+icon('link')+'</a>'+
    inviteLink(share,t)+
    '</section></div>':''
  const empty=(i:boolean)=>observed && i?
    '<div class="hall-empty"><b>'+t('อ่านบล็อกจาก KUB Testnet แล้ว','Read from KUB Testnet')+'</b>'+
    '<a class="block-read" href="'+blockLink(observed)+'" target="_blank" rel="noopener noreferrer">'+
    t('ดูบล็อก ','View block ')+observed+icon('link')+'</a></div>':
    '<div class="hall-empty">'+icon(i?'wave':'floor')+'<b>'+
    (!h?s.status==='checking'?t('กำลังเปิดหอเสียง','Opening the Hall'):
      s.status==='disabled'?(i?t('ยังไม่มีข้อมูลจากเครือข่าย','No chain data available'):
        observed?t('ยังไม่จารึกบนเชน เล่นต่อได้ตามปกติ','Etching is paused. You can keep digging.'):t('ขุดต่อได้ตามปกติ','You can keep digging.')):
      i?t('ยังไม่มีข้อมูลจากเครือข่าย','No chain data available'):t('ยังขุดต่อได้แม้ออฟไลน์','You can still dig offline.'):
      h.page>0?t('หน้านี้ไม่มีรายการ','No entries on this page'):
      alt?i?t('ยังไม่มีใครค้นพบสูตร','No registered alloys yet'):t('ยังไม่มีจุดสิ้นสุดการขุด','No dive markers yet'):
      i?t('ยังไม่มีใครจารึกอีเต้อ','No picks etched here yet'):t('ยังไม่มีสถิติ','No dives recorded here yet'))+'</b></div>'
  return (split?listeningStand(focus,l,!!h?.cached):'')+
    '<article class="hall panel'+(alt?' archive':'')+(split?' split':'')+'"><div class="panel-head"><div><span class="eyebrow">'+fields('KUB TESTNET',t('เชน ','Chain ')+'25925',status)+'</span><h1>'+labels.hall[l]+'</h1></div>'+
    '<div class="hall-actions">'+btn('refresh',t('โหลดใหม่','Refresh'),'','reroll')+btn('back',t('กลับ','Back'),'Esc','back','cyan')+'</div></div>'+
    '<div class="hall-tabs"><button data-do="picks" aria-pressed="'+(!alt)+'">'+(!h&&s.song?icon('wave')+t('จำทำนอง','Match notes'):icon('pick')+t('อีเต้อและสถิติ','Picks & records'))+'</button>'+
    (song&&s.hall?'<button data-do="records">'+icon('pick')+t('อีเต้อและสถิติ','Picks & records')+'</button>':
      '<button data-do="archive" aria-pressed="'+alt+'">'+icon('star')+t('ผู้ค้นพบและร่องรอย','Firsts & markers')+'</button>')+
    (!h&&s.song?'<button class="to-main" data-do="mainnet">KUB Mainnet</button>':'<span class="supply">'+gem(11)+fields(t('แสงสุดท้าย','Last Light'),word)+'</span>')+'</div>'+
    (!split&&focus?listeningStand(focus,l,!!h?.cached):'')+
    (stage||'<div class="hall-grid"><section><h3>'+icon(alt?'star':'pick')+(alt?t('ผู้ค้นพบสูตรคนแรก','World Firsts'):t('อีเต้อที่จารึก','Etched picks'))+
    count(alt?h?.totalFirsts:h?.totalPicks)+'</h3>'+((alt?firsts:picks)||empty(true))+'</section>'+
    '<section><h3>'+icon(alt?'flag':'floor')+(alt?t('จุดสุดท้ายของการขุด','Dive markers'):t('ผู้ลงลึกที่สุด','Deepest dives'))+
    count(alt?h?.totalMarkers:h?.totalDives)+'</h3>'+((alt?markers:dives)||empty(false))+
    '</section></div>')+'<div class="hall-foot">'+(h||!s.song?btn('mainnet','KUB Mainnet','','wave'):'')+'<div class="guest"><small>'+t('ที่อยู่ผู้เล่น','Guest address')+'</small><b>'+address(s.address)+'</b></div>'+
    (s.pending?'<span class="pending">'+t('รอยืนยัน ','Pending receipts ')+s.pending+'</span>':'')+
    (h && h.pages>1?'<div class="pager">'+btn('page-down','','','back','',h.page<=0)+'<span>'+amount(h.page+1,h.pages,t)+'</span>'+btn('page-up','','','right','',h.page+1>=h.pages)+'</div>':'')+'</div>'+
    lastReceipt(net,t)+'</article>'
}
// Each bar is an engraved trace of the ore's pitch over the same 12 ms.
const tracks=ORES.map(o=>{
  const steps=86
  let path=''
  for(let n=0;n<=steps;n++){
    const v=n/steps,phase=2*Math.PI*.012*o.frequency*v
    const amplitude=(Math.sin(phase)+.21*Math.sin(phase*2))*Math.sin(v*Math.PI)**.54
    path+=(n?'L':'M')+n+' '+(10-7.8*amplitude).toFixed(1)
  }
  return '<svg class="etch-wave" viewBox="0 0 86 20" aria-hidden="true"><path d="M0 10H86" opacity=".42"/><path d="'+path+'"/></svg>'
})
function noteLabel(note:string,l:'en'|'th'){
  return note.replace('♯',l==='en'?' sharp ':' ชาร์ป ').replace('♭',l==='en'?' flat ':' แฟลต ')
}
function geode({g,prefs}:PanelState){
  const stone=g.stone
  if(!stone)return ''
  const l=prefs.lang,t=textFor(l),result=g.prize
  const n=g.p.geodes.length
  const head='<div class="panel-head"><div><div class="eyebrow">'+fields(region[stone.zone][l],t('ชั้น ','Floor ')+stone.floor)+'</div><h1>'+
    (result?ORES[result.ore][l]:t('เสียงในหินตรงกับแร่ไหน','Which ore matches the sound?'))+'</h1></div>'+
    (result?gem(result.ore):'<strong>'+icon('geode')+amount(g.stoneIndex+1,n,t)+'</strong>')+'</div>'
  if(result){
    const ore=ORES[stone.ore]
    return '<article class="panel geode-panel prize" style="--tint:'+ore.hue+'">'+head+
      '<div class="geode-award">'+tracks[stone.ore]+'<b>'+ore.note+'</b><em>+</em><strong data-value="break" data-start>'+(result.amount+Number(result.bonus))+'</strong></div><p>'+
      (result.bonus?t('ตรงเป๊ะ ได้แร่ไร้ตำหนิเพิ่มอีกชิ้น','A match. One extra flawless piece.'):
      t('เก็บแร่ไว้ที่ค่ายแล้ว','Your ore is safe at camp.'))+'</p><div class="panel-foot">'+
      btn('back',t('กลับค่าย','Camp'),'Esc','back','subtle')+
      (n?btn('strike',t('ก้อนต่อไป','Next geode'),'Space','geode','cyan'):btn('forge',t('ไปตีอีเต้อ','Forge a pick'),'F','anvil','gold'))+'</div></article>'
  }
  const heard=g.rattledAt>=g.entered
  const notes=ORES.slice(stone.zone*4,stone.zone*4+stone.count).map((ore,k)=>{
    const i=stone.zone*4+k
    return '<button data-do="guess-'+i+'" aria-label="'+ore[l]+t(' เสียง ',' plays ')+noteLabel(ore.note,l)+'" aria-pressed="'+(g.guess===i)+'" style="--tint:'+ore.hue+'">'+
      gem(i)+'<b>'+ore.note+'</b>'+tracks[i]+'<small>'+ore[l]+'</small></button>'
  }).join('')
  return '<article class="panel geode-panel">'+head+'<div class="test-chime'+(heard?' heard':'')+'">'+
    (heard?tracks[stone.ore]:'<i>'+icon('wave')+'</i>')+
    '<p>'+(heard?t('ลองแตะแร่ที่เสียงตรงกัน','Tap the ore that matches.'):t('เขย่าฟังเสียง แล้วแตะแร่ที่ตรงกัน','Shake the stone, then match its note.'))+
    '<small>'+t('ทายถูก ได้แร่ไร้ตำหนิเพิ่มอีกชิ้น','A match earns an extra flawless piece.')+'</small></p></div>'+
    '<div class="geode-notes">'+notes+'</div><div class="panel-foot">'+btn('shake',t('เขย่า','Shake'),'Q','wave','cyan grow')+
    btn('strike',t('ผ่าหิน','Crack'),'Space','hammer','gold grow')+'</div>'+
    (n>1?'<div class="pager">'+btn('geoprev','','←','back','subtle',false,t('ก้อนก่อน','Previous geode'))+
      '<span>'+t('เลือกก้อนอื่น','Choose another')+'</span>'+btn('geonext','','→','right','subtle',false,t('ก้อนถัดไป','Next geode'))+'</div>':'')+'</article>'
}

export function panel(data:PanelState){
  const {g,prefs}=data, t=textFor(prefs.lang)
  switch(g.phase){
    case 'cold':return cold(data)
    case 'camp':return camp(data)
    case 'geode':return geode(data)
    case 'mine':case 'return':case 'collapse':return mine(data)
    case 'shop':return shop(data)
    case 'forge':return forge(data)
    case 'fire':return fire(data)
    case 'quench':return quench(g,t)
    case 'birth':return birth(data)
    case 'hall':return hall(data)
    case 'vista':{
      const answer=[
        t('แม่กะพริบไฟตอบแล้ว! เหลืออีก 2 ผนึกก่อนถึงบ้าน','Mum flashed the light twice! Two seals to go.'),
        t('แม่เคาะท่อตอบสองที เหลือผนึกสุดท้ายที่ชั้น 36','Mum tapped back twice. One last seal on floor 36.'),
        t('เปิดครบ 3 ผนึกแล้ว แม่เปิดประตูรับเรากับเอคโค','All 3 seals are open. Mum welcomes us home.'),
      ][g.zone]
      const prize=g.spoils<0?'':'<div class="guardian-prize">'+gem(g.spoils)+ORES[g.spoils][prefs.lang]+
        ' × 3 <span>'+t('ไร้ตำหนิ 1 ชิ้น','1 flawless')+'</span></div>'
      return '<div class="vista-stage'+(g.zone===2?' last-chord':'')+'">'+chapter(t('ใต้'+region[g.zone].th,'Beyond '+region[g.zone].en))+'<h1>'+(region[g.zone+1]??labels.song)[prefs.lang]+'</h1><p>'+answer+'</p>'+prize+'</div><nav class="dock">'+btn('climb',t('กลับขึ้นไป','Ascend'),'Space','recall')+'</nav>'
    }
  }
}
