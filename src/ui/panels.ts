import { publicBuild } from '../assets.ts'
import { strikePrompt } from './seal.ts'
import { instrument, type Exhibit } from './exhibit.ts'
import { photoScene } from './postcard.ts'
import { available } from '../echo/tools.ts'
import type { ChainClient, Confirmation } from '../chain/index.ts'
import { sigil } from '../chain/index.ts'
import { MAX_LEVEL, capacity, echoPeriod, pingReach, tankRate, voiceFloor } from '../core/mine.ts'
import { FORMS, alloyPercentages, firstWords, nameOf, ORES, stats, sum } from '../core/dna.ts'
import { MAX_MIX, MIN_MIX, SHADE_ID, SHADE_PRICE, type DigGame } from '../core/game.ts'
import { HEROES } from '../core/lines.ts'
import type { Settings } from './settings.ts'
import { buses } from './settings.ts'
import { cuts, gifts, labels, lodes, region, stageKeys, textFor, traits, type Translate } from './copy.ts'
import { esc,gem,icon,key,logo,type Mark } from './symbols.ts'

export type PanelState={ g:DigGame; prefs:Settings; net:ChainClient; wide?:boolean; heard?:string; notice?:import('../core/lines.ts').Text }
const btn=(action:string,text:string,hot='',mark?:Mark,style='',disable=false,title='')=>
  '<button data-do="'+action+'" class="btn '+style+'"'+(disable?' disabled':'')+(title?' aria-label="'+esc(title)+'" title="'+esc(title)+'"':'')+'>'+
  (mark?icon(mark):'')+(text?'<span>'+text+'</span>':'')+(hot?key(hot):'')+'</button>'
const small=(action:string,mark:Mark,title:string,style='')=>btn(action,'','',mark,'icon-btn '+style,false,title)
const coin=(n:number,purse=false)=>'<b class="coin">'+icon('coin')+(purse?'<span data-value="coins">'+n+'</span>':n)+'</b>'
const chapter=(text:string)=>'<div class="chapter"><i></i>'+text+'<i></i></div>'
const address=(v?:string)=>v?v.slice(0,6)+'…'+v.slice(-4):'—'
const tradeResources=(g:DigGame,l:Settings['lang'])=>'<div class="bank">'+coin(g.p.coins,true)+
  ORES.map((o,i)=>i<4||g.p.stock[i]?'<span title="'+o[l]+'">'+gem(i)+'<b data-value="stock'+i+'">'+g.p.stock[i]+'</b></span>':'').join('')+
  '<span class="core">'+icon('shadow')+g.p.shadows+'</span></div>'

const toolIcon:Mark[]=['pick','drill','hammer']
const zoneTabs=(g:DigGame,l:Settings['lang'])=>g.unlocked?'<div class="ore-tabs">'+region.map((z,i)=>{
  if(i>g.unlocked)return ''
  const n=sum((g.phase==='forge'?g.mix:g.p.stock).slice(i*4,i*4+4))
  return '<button data-do="zone-'+i+'" aria-pressed="'+(g.orePage===i)+'">'+z[l]+(n?' <b>'+n+'</b>':'')+'</button>'
}).join('')+'</div>':''
const oreGroup=(page:number,fn:(o:typeof ORES[number],i:number)=>string)=>ORES.map((o,i)=>Math.floor(i/4)===page?fn(o,i):'')
export function top({prefs,g,net}:PanelState){
  const l=prefs.lang,t=textFor(l)
  if(g.phase==='cold')return ''
  const status=net.state.status
  const statusText=status==='online'?t('เชื่อมต่อแล้ว','Online'):status==='checking'?t('กำลังเชื่อมต่อ','Connecting'):t('ออฟไลน์','Offline')
  const netText='<div class="network '+status+'"><i></i>KUB Testnet <small>'+statusText+'</small></div>'
  const daily=prefs.stage?'':btn('daily',prefs.day?t('กลับเนื้อเรื่อง','Story'):t('ประจำวัน','Daily'),'O','calendar','daily'+(prefs.day?' on':''),false,
    prefs.day?t('กลับไปเหมืองเดิม (O)','Back to Story (O)'):t('เข้าเหมืองประจำวัน ใช้เซฟแยก (O)','Enter today’s mine in a separate save (O)'))
  const label= g.phase==='hall'||g.inPit?'':g.phase==='camp'?'<div class="camp-menu">'+netText+daily+'</div>':
    '<div class="back-row">'+btn('back',t('กลับ','Back'),'Esc','back','subtle')+(g.phase==='birth'?netText:'')+'</div>'
  return '<div class="upper">'+(g.phase==='fire'||g.phase==='quench'?'':label)+
    '<div class="tools">'+(prefs.stage?'<button data-do="settings" class="stage-flag" title="'+t('โหมดเวที · ?','Stage mode · ?')+'"><i></i>STAGE</button>':prefs.day?'<button data-do="settings" class="stage-flag day-flag" title="'+prefs.day+' UTC">'+t('รายวัน','DAILY')+'</button>':'')+
    (photoScene(g)?small('photo','camera',t('ถ่ายรูป (I)','Photo mode (I)')):'')+
    (available(g)?btn('radio',HEROES.echo,'C','echo','contact',false,t('คุยกับเอคโค (C)','Talk to Echo (C)')):'')+
    btn('language',l==='th'?'EN':'ไทย','',undefined,'language',false,t('เปลี่ยนเป็นภาษาอังกฤษ (L)','Switch to Thai (L)'))+
    small('mute',prefs.muted?'mute':'sound',t('เปิดหรือปิดเสียง (M)','Mute or unmute (M)'))+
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
    last?t('ได้รับ '+last.granted+'/'+last.asked+' ชิ้น',last.granted+' of '+last.asked+' granted')+
      (last.granted<last.asked?t(' · ที่เหลือเป็นผลึกนิทรา',' · Rest in Sleep Quartz'):''):
    t('ในเครื่อง','Local only')
  return '<div class="daily-grant">'+gem(11)+t('แสงสุดท้าย · ','Last Light · ')+words+'</div>'
}
export function camp({g,prefs,net}:PanelState) {
  const l=prefs.lang,t=textFor(l),p=g.p,first=!p.met,ready=sum(p.stock)>=MIN_MIX
  const latest=p.history[0]
  const dive=btn('dive',t('ลงเหมือง','Dive'),'Space','dive',first||g.pick?'gold':'')
  const buttons=first? dive :
    btn('shop',t('ร้านค้า','Trade'),'T','shop')+
    btn('forge',t('ตีอีเต้อ','Forge'),'F','anvil',ready&&!g.pick?'gold':'')+dive+
    (g.pick?btn('pick',t('อีเต้อ','My picks'),'P','pick'):'')+btn('hall',t('หอเสียง','Hall'),'H','hall')
  const record=net.state.lastDive
  const recordPill = record?'<a class="last-dive" target="_blank" rel="noopener" href="'+record.url+'">'+icon('record')+
    (record.cached?t('สำเนา · ','Cached · '):'')+'#'+record.block+' '+icon('link')+'</a>':''
  return (first?'<div class="mast">'+logo()+'<div class="tagline">'+(!prefs.stage&&prefs.day?t('เหมืองประจำวัน · ','Daily mine · ')+prefs.day+' UTC':t('ฟังให้ดี แล้วขุดให้ลึก','Listen before you dig.'))+'</div></div>':
    '<div class="camp-label">'+chapter(!prefs.stage&&prefs.day?prefs.day+' UTC':labels.camp[l])+(latest?'<div class="safe-summary">'+
      '<span class="result '+(latest.lost?'red':'')+'">'+t('ชั้น ','Floor ')+latest.floor+' · '+
      (latest.lost?t('เสียของครึ่งหนึ่ง','Half lost'):t('กลับมาอย่างปลอดภัย','Safe return'))+'</span>'+
      '<div class="summary-values"><span>'+icon('bag')+'+'+latest.count+'</span><i></i><span>'+icon('echo')+'+'+latest.bonus+
      '</span><i></i><span>'+(latest.assisted?t('รอบสาธิต','Assisted'):t('สถิติ ','Best ')+String(p.best).padStart(2,'0'))+'</span></div></div>':'')+
      recordPill+'</div><div class="vault">'+tradeResources(g,l)+
      lightBalance(g,t)+(p.geodes.length?btn('stones',t('เขย่าจีโอด','Shake a geode')+' · '+p.geodes.length,'B','geode','stones'):'')+'</div>')+
    '<nav class="dock '+(first?'single':'')+'">'+buttons+'</nav>'+
    (first?'<button class="tiny-hall" data-do="hall">'+icon('hall')+labels.hall[l]+' '+key('H')+'</button>':'')
}

function lostBag(g:DigGame,t:Translate){
  const total=sum(g.bag)+g.shadow+g.stones.length
  const lost=Math.ceil(total/2), kept=total-lost
  const cause=g.failure==='lift'?t('อากาศไม่พอขึ้นลิฟต์','Not enough air for the lift'):
    g.failure==='shade'?t('เงาโจมตีจนอากาศหมด','A shade took your last breath'):
    g.failure==='strike'?t('อากาศหมดตอนขุด','That strike used the last of your air'):t('อากาศหมด','Out of air')
  const tally=total?'<span>'+icon('bag')+t('เก็บได้ '+kept+' ชิ้น','Kept '+kept)+'</span><span>'+icon('shadow')+t('เสียไป '+lost+' ชิ้น','Lost '+lost)+'</span>':
    '<span>'+icon('bag')+t('ของยังอยู่ครบ','Nothing lost')+'</span>'
  return '<section class="collapse-title panel" role="status"><div class="fall-cause">'+icon('flag')+'<div><small>'+
    t('ปักธงไว้ที่ชั้น '+g.floor,'Flag left on floor '+g.floor)+'</small><h2>'+cause+'</h2></div></div>'+
    '<div class="fall-tally">'+tally+'</div>'+btn('retry',t('ลงเหมืองอีกครั้ง','Dive again'),'Space','pick','gold full')+'</section>'
}
export function mine({prefs,g}:PanelState) {
  const l=prefs.lang,t=textFor(l)
  const oreRow=oreGroup(g.zone,(o,i)=>'<span style="--tint:'+o.hue+'" title="'+o[l]+' · '+o.note+'">'+gem(i)+'<b id="ore'+i+'">0</b></span>').join('')
  return '<section class="depth-badge"><div class="depth-bolt">'+icon('floor')+'<b id="floor"></b></div><div class="place"><small>'+t('ชั้น','Floor')+' <span id="row"></span></small>'+region[g.zone][l]+'</div></section>'+
    '<div class="air-meter" id="air-meter"><div class="dial"><svg aria-hidden="true" viewBox="0 0 100 100"><circle id="air-arc" cx="50" cy="50" r="47" stroke-width="5.5" pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 50 50)"/><circle class="reserve-arc" cx="50" cy="50" r="47" stroke-width="5.5" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 50 50)"/></svg><i class="pointer"></i><div><b>O<span>2</span></b><strong id="air-number"></strong></div></div>'+
    '<div class="air-box"><div><b>'+t('อากาศ','AIR')+'</b><strong id="air-percent"></strong></div>'+
    '<div class="air-track"><i id="air-fill"></i><s id="air-mark"></s></div>'+
    '<div class="cost-line">'+icon('recall')+t('ขาขึ้น','Air to climb')+' <b id="cost"></b></div></div></div>'+
    '<div class="haul bank">'+(g.zone?'<span class="prior" title="'+t('แร่ชั้นบน','Earlier ore')+'">'+icon('bag')+'<b id="earlier">0</b></span>':'')+oreRow+'<span class="core">'+icon('shadow')+'<b id="drop">0</b></span><span id="geode-bag" hidden>'+icon('geode')+'<b id="geode-count">0</b></span></div>'+
    '<div class="echoLink">'+icon('echo')+'<span>'+HEROES.echo+'</span><b id="helped"></b><em id="link-strength"></em></div>'+
    '<div class="aim" id="aim"><svg viewBox="0 0 96 96" aria-hidden="true">'+
      '<path d="M2 22V7Q2 2 7 2H22M74 2H89Q94 2 94 7V22M94 74V89Q94 94 89 94H74M22 94H7Q2 94 2 89V74"/>'+
      '<circle cx="48" cy="48" r="31"/></svg><svg class="aim-wave" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="39"/></svg></div>'+
    '<div id="bossbar" class="bossbar" hidden><b>'+lodes[g.zone][l]+'</b><div>'+Array.from({length:g.needed},()=>'<i></i>').join('')+'</div><small id="boss-count"></small></div>'+
    '<div class="rhythm" id="rhythm"><div class="rhythm-track"><i></i><i></i><span></span></div><b>100 BPM</b></div>'+
    '<div id="urgent" class="urgent" hidden>'+icon('tank')+'<b>'+t('อากาศใกล้หมด','LOW AIR')+'</b>'+key('R')+'</div>'+
    '<div class="thumbpad" role="group" aria-label="'+t('ลากเพื่อขุดตามทิศ','Slide to move and dig')+'">'+('<i>'+icon('right')+'</i>').repeat(4)+'<b class="spindle">'+icon(toolIcon[g.pick?.dna.form??0])+'</b></div>'+
    '<div class="mine-keys">'+btn('ping',t('ส่งเสียง','Ping'),'Q','ping','cyan')+
    '<div class="dig-controls"><div class="walk-keys">'+key('W')+key('A')+key('S')+key('D')+'</div><span>'+t('ขุดตามทิศ','Dig / Move')+'</span>'+
    btn('strike',t('ขุด','Dig'),'Space',toolIcon[g.pick?.dna.form??0],'dig-hit')+'</div>'+
    btn('climb',t('กลับค่าย','Ascend'),'R','recall','recall')+'</div>'+
    '<div id="lesson" class="lesson"></div>'+
    (g.phase==='return'?'<div class="cutline">'+chapter(t('กำลังขึ้นสู่ผิวดิน','Ascending'))+'</div>':
      g.phase==='collapse'?lostBag(g,t):'')
}
export function shop({g,prefs}:PanelState) {
  const l=prefs.lang,t=textFor(l),p=g.p
  const left=g.sellable>0
  const rows=oreGroup(g.orePage,(o,i)=>'<button class="sale" style="--tint:'+o.hue+'" data-do="sell-'+i+'" title="'+o[l]+' · '+t('ขาย 1 ชิ้น','Sell one')+'" '+(p.stock[i]?'':'disabled')+'>'+
    gem(i)+'<strong data-value="stock'+i+'">'+p.stock[i]+'</strong><small>'+o[l]+'</small>'+coin(o.price)+'</button>').join('')
  const cost=(kind:string)=>kind==='tank'?coin(g.nextTank):g.nextLink?
    '<span class="resource">'+gem(g.nextLink[0])+' × '+g.nextLink[1]+'</span>':''
  return '<article class="panel shop-panel"><div class="panel-head"><div><span class="eyebrow">'+t('ถ้ำผลึกกังวาน · ชั้น 01','Chime Caverns · F01')+'</span><h1>'+labels.stall[l]+'</h1></div>'+coin(p.coins,true)+'</div>'+
    (g.unlocked?zoneTabs(g,l):'<div class="subhead">'+(left?t('ราคาต่อชิ้น · เลือกชิ้นที่จะขาย','Unit prices · Choose one to sell'):t('ยังไม่มีแร่ในคลัง','No ore in storage'))+'</div>')+'<div class="sale-grid">'+rows+
    '<button data-do="sell-'+SHADE_ID+'" class="sale" '+(p.shadows?'':'disabled')+'>'+icon('shadow')+'<strong>'+p.shadows+'</strong><small>'+t('แก่นเงา','Shade core')+'</small>'+coin(SHADE_PRICE)+'</button></div>'+
    (left?btn('sell',t('ขายส่วนที่เหลือ','Sell surplus'),'Space','coin','gold full'):btn('mineagain',t('ลงไปหาแร่','Mine some ore'),'Space','dive','gold full'))+
    '<p class="hint counter-slip"><span>'+(left?t('กันแร่ไว้ตีอีเต้อ อัปเกรดเอคโค และเก็บแร่ไร้ตำหนิไว้ให้แล้ว','Keeps flawless ore and reserves metal for tools and Echo.'):t('ขุดแล้วกลับค่าย เอามาขายที่นี่ได้เลย','Bring ore back to camp to sell it here.'))+'</span><strong id="purchase" role="status" hidden></strong></p>'+
    ['tank','helper'].map((kind,i)=>{
      const value=i?p.helper:p.tank,max=value===MAX_LEVEL,next=max?value:value+1
      const title=i?t('หูของเอคโค','Echo’s hearing'):t('ถังอากาศ','Oxygen tank')
      const detail=i?
        t('ชั้น '+voiceFloor(next)+' · ปิง '+pingReach(next)+' ช่อง · ขุดทุก '+echoPeriod(next)+' วิ',
          'F'+voiceFloor(next)+' · Ping '+pingReach(next)+' · Ore every '+echoPeriod(next)+'s'):
        (max?'':capacity(value)+' → ')+capacity(next)+' O₂ · '+t('ประหยัด ','Drain −')+Math.round(100*(1-tankRate(next)))+'%'
      const price=i&&g.nextLink?ORES[g.nextLink[0]][l]+' × '+g.nextLink[1]:String(g.nextTank)
      return '<div class="upgrade">'+icon(i?'echo':'tank')+'<div><b>'+title+
        ' <span class="level-rack" aria-label="'+value+'/'+MAX_LEVEL+'">'+Array.from({length:MAX_LEVEL},(_,k)=>'<i'+(k<value?' class="set"':'')+'></i>').join('')+'</span></b><small>'+detail+'</small></div>'+
        btn(kind,max?t('เต็มแล้ว','Max'):cost(kind),max?'':i?'E':'U',max?'check':undefined,'upgrade-price',max,title+' · '+(max?'MAX':price))+'</div>'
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
  const rows=oreGroup(g.orePage,(o,i)=>'<div class="ore-line '+(g.mix[i]?'selected':'')+'" style="--tint:'+o.hue+'">'+
    '<button class="ore-name" data-do="add-'+i+'">'+gem(i)+'<span><b>'+o[l]+'</b><small>'+o.note+' · '+t('มี ','Stock ')+p.stock[i]+(p.flawless[i]?' · ✦ '+p.flawless[i]:'')+'</small></span></button>'+
    '<div class="quantity">'+btn('sub-'+i,'','','minus','icon-btn',!g.mix[i],t('ลด','Remove')+' '+o[l])+'<b>'+g.mix[i]+'</b>'+btn('add-'+i,'','','plus','icon-btn',g.mix[i]>=p.stock[i]||n>=MAX_MIX,t('เพิ่ม','Add')+' '+o[l])+'</div></div>').join('')
  const power=data?data.power.toFixed(2)+'–'+stats(g.dna(g.mixFlawless?5:4)).power.toFixed(2):'—'
  const forms='<div class="forms">'+FORMS.map((f,i)=>'<button data-do="form-'+i+'" aria-pressed="'+(i===g.form)+'">'+icon(toolIcon[i])+f[l]+'</button>').join('')+'</div>'
  return '<article class="panel forge-panel'+(g.unlocked?' extended':'')+'"><div class="forge-body"><div class="panel-head"><div><span class="eyebrow">'+labels.camp[l]+'</span><h1>'+t('ผสมแร่','Mix the alloy')+'</h1></div><div class="mix-amount"><div class="charge">'+charge+'</div>'+n+' <small>/ '+MAX_MIX+'</small></div></div>'+
    forms+'<div class="form-hint"><span>'+cuts[g.form][l]+'</span><b>'+t('แรงขุด ','Power ')+power+'</b></div>'+
    (zoneTabs(g,l)||'<p class="hint">'+(need?t('ขาดอีก '+need+' ชิ้น','Need '+need+' more'):t('ใส่แร่ 3–8 ชิ้น · แตะคลื่นเสียงเพื่อฟังคอร์ด','Mix 3–8 pieces · Tap the wave to hear your chord'))+'</p>')+
    '<div class="ore-set">'+rows+'</div><div class="mix-strip">'+g.mix.map((v,i)=>'<i style="background:'+ORES[i].hue+';flex:'+v+'"></i>').join('')+'</div>'+
    '<div class="preview">'+(data?
      '<button data-do="audition" class="listen-chord">'+icon('wave')+'<div><b>'+labels[data.trait][l]+' · '+ORES.filter((_,i)=>g.mix[i]).map(o=>o.note).join(' ')+'</b><small>'+traits[data.trait][l]+'</small></div></button>'+
      '<button class="gift" data-do="gift" title="'+t('สุ่มพรใหม่ ใช้แร่สำรอง 1 ชิ้น','Reroll gift · 1 spare ore')+'">'+icon('reroll')+'<div>'+labels[data.gift][l]+'<small>'+t('สุ่มใหม่ · 1 แร่','Reroll · 1 ore')+'</small></div></button>':
      '<small>'+t('เลือกแร่เพื่อฟังคอร์ด','Add ore to hear it')+'</small>')+'</div>'+
    '<div class="cap-note">'+(g.mixFlawless?'✦ '+t('มีแร่ไร้ตำหนิ · ตีได้ถึงขั้น 5','Flawless ore · Grade V possible'):t('สูงสุดขั้น 4 · ใช้แร่ไร้ตำหนิเพื่อไปขั้น 5','Grade IV limit · Add flawless ore to reach V'))+'</div></div>'+
    '<div class="panel-foot">'+(p.tuned?btn('quick',t('ตีด่วน · II','Quick · II'),'G','strike','',n<MIN_MIX):'')+
    (need&&sum(p.stock)<MIN_MIX?btn('mineagain',t('ขุดเพิ่ม','Mine more'),'','dive','cyan grow'):tuner(t,data?ORES[data.dominant].note:''))+btn('fire',t('เริ่มตี','Start forging'),'Space','flame','gold grow',n<MIN_MIX)+'</div></article>'
}
export function fire({prefs}:PanelState){
  const t=textFor(prefs.lang)
  return '<div class="fire-head">'+chapter(t('ทั่งยักษ์ · 100 BPM','The Great Anvil · 100 BPM'))+'<h1 id="movement"></h1><p id="fire-cue"></p>'+tuner(t,'',true)+'</div>'+
  '<div class="bellows-gauge"><i id="heat"></i><span id="heat-mark"></span></div>'+
  '<div class="hammer-track" id="hammer-track"><div class="strike-line"></div><div class="needle"><b></b></div>'+
    [0,1,2,3].map(i=>'<i data-i="'+i+'"></i>').join('')+'</div>'+
  '<div class="fire-stats"><div id="hits">'+Array(7).fill('<i></i>').join('')+'</div><div id="grade"></div></div>'+
  '<nav class="dock">'+btn('strike',t('ตี','Strike'),'Space','strike','gold')+'</nav>'
}
const stars=(n:number,l:Settings['lang'])=>'<div class="stars" aria-label="'+(l==='th'?'ขั้น ':'Grade ')+n+'">'+Array.from({length:5},(_,i)=>'<i class="'+(i<n?'lit':'')+'"></i>').join('')+'</div>'
function receiptHtml(receipt:Confirmation,t:Translate) {
  return '<div class="receipt"><a href="'+receipt.url+'" target="_blank" rel="noopener"><div class="qr" data-qr="'+receipt.url+'"></div>'+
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
  const job=net.getEtch(dna),receipt=job?.receipt,status=net.state.status
  const lock=!!job
  const temporary=net.queueInMemoryOnly?t('เก็บคำขอในแท็บนี้เท่านั้น','Queue held in this tab only'):''
  const move=receipt?.tokenId?net.getMove(receipt.tokenId):undefined
  const discovery=net.getDiscovery(dna)
  const first=discovery?.status==='confirmed'?discovery.receipt:undefined
  const etch=receipt?receiptHtml(receipt,t):job?
    '<div class="etch-pending">'+icon('record')+'<div><b>'+(job.status==='rejected'?t('จารึกไม่สำเร็จ','Etch rejected'):
      status!=='online'?t('ออฟไลน์ · รอส่ง','Offline · queued'):t('กำลังรอยืนยัน','Awaiting receipt'))+'</b><small>'+
      (job.status==='rejected'?t('ตรวจสอบการเชื่อมต่อ','Check the chain connection'):temporary||t('ยังไม่ได้รับใบยืนยัน','No receipt yet'))+'</small></div></div>':
    btn('etch',t('จารึกบน KUB','Etch on KUB'),'E','record','gold full')
  const transfer=!receipt?.tokenId?'':move?.receipt?
    '<a class="move-note" href="'+move.receipt.url+'" target="_blank" rel="noopener">'+
    (move.receipt.cached?t('สำเนา · ','Cached · '):'')+t('ย้ายไป ','Sent to ')+address(move.receipt.to)+' '+icon('link')+'</a>':
    move&&move.status!=='rejected'?'<span class="move-note">'+t('กำลังรอยืนยันการโอน','Transfer pending')+'</span>':
    (move?'<span class="move-note failed">'+t('โอนไม่สำเร็จ · ตรวจสอบที่อยู่','Transfer declined · Check address')+'</span>':'')+
    btn('wallet',t('ย้ายไปกระเป๋า','Move to wallet'),'','wallet','subtle full',status!=='online'||receipt.cached)
  const parts=alloyPercentages(dna.alloy).map((n,i)=>n?'<span class="resource" title="'+
    ORES[i][l]+' · '+dna.alloy[i]+'/16">'+gem(i)+n+'%</span>':'').join('')
  return '<div class="birth-title">'+chapter(t('เสียงแรกของ'+FORMS[dna.form][l],'First words · '+FORMS[dna.form].en))+
    '<h1>'+esc(name[l])+'</h1>'+stars(dna.grade,l)+(first?'<a class="first-ribbon" target="_blank" rel="noopener" href="'+first.url+'">'+icon('star')+(first.cached?t('สำเนา · ','Cached · '):'')+t('ผู้ค้นพบคนแรก','World First')+' · #'+first.block+' '+icon('link')+'</a>':'')+'</div>'+
    '<div class="etch-side panel mini"><div class="side-title">'+icon(toolIcon[dna.form])+' '+FORMS[dna.form][l]+' · '+(g.p.equipped+1)+'/'+p.length+'</div>'+
      '<h2>'+labels[d.trait][l]+'</h2><div class="recipe">'+parts+'</div>'+
      '<div class="stat"><span>'+t('แรงขุด','Power')+'</span><b>'+d.power.toFixed(2)+'</b></div>'+
      '<div class="stat"><span>'+t('อากาศต่อครั้ง','Air per strike')+'</span><b>'+d.strikeAir.toFixed(2)+'</b></div>'+
      '<div class="stat"><span>'+t('ช่วงจังหวะ','Beat window')+'</span><b>±'+Math.round(d.window*1000)+' ms</b></div>'+
      '<div class="boon">'+icon('star')+'<span><b>'+labels[d.gift][l]+'</b><small>'+gifts[d.gift][l]+'</small></span></div></div>'+
    '<div class="sigil-side panel mini"><div class="sigil">'+sigil(dna)+'</div>'+etch+transfer+
    (!lock?'<small class="etch-help">'+(status==='online'?t('จารึกแล้วจะเปลี่ยนชื่อไม่ได้','The name is final once submitted.'):temporary||t('ออฟไลน์ · เก็บคำขอในเครื่อง','Offline · queues on this device'))+'</small>':'')+'</div>'+
    '<button class="replay-pick" aria-label="'+esc(words[l])+'" data-do="sound-pick">'+icon('sound')+t('ฟังเสียง','Hear it')+'</button>'+
    '<nav class="dock">'+(p.length>1?btn('prev','', '←','back','',false,t('ก่อนหน้า','Previous')):'')+
    (!lock?btn('rename',t('สุ่มชื่อ','New name'),'N','reroll'):'')+btn('dive',t('ลงเหมือง','Dive'),'Space','dive',receipt?'':'cyan')+
    btn('hall',t('หอเสียง','Hall'),'H','hall',receipt?'gold':'')+
    (p.length>1?btn('next','','→','right','',false,t('ถัดไป','Next')):'')+'</nav>'
}
function listeningStand(p:Exhibit,l:Settings['lang'],cached:boolean) {
  const t=textFor(l),d=p.dna
  const source=p.source==='device'?t('อีเต้อในเครื่อง','On this device'):
    (cached?t('สำเนา · ','Cached · '):'')+(p.source==='first'?t('ผู้ค้นพบคนแรก · บล็อก ','World First · Block '):'KUB Testnet · #')+p.number
  const notes=ORES.flatMap((o,i)=>d.alloy[i]?['<span data-note="'+i+'" title="'+esc(o[l])+' · '+d.alloy[i]+'/16">'+gem(i)+o.note+'</span>']:[]).join('')
  return '<aside class="listening-stand" data-source="'+p.source+'"><div class="stand-title">'+chapter(source)+
    '<h2>'+esc(p.name[l])+'</h2>'+stars(d.grade,l)+'</div>'+
    '<div class="stand-player"><div class="stand-notes">'+notes+'</div>'+
    btn(p.source==='device'?'sound-pick':'audition-pick',p.source==='device'?t('ฟังอีเต้อในเครื่อง','Hear local pick'):t('ฟังเสียง','Hear it'),'Q','sound','cyan')+
    '</div></aside>'
}
export function hall({prefs,net,g,wide,heard}:PanelState) {
  const l=prefs.lang,t=textFor(l),s=net.state,h=s.hall
  const focus=instrument(g.archive,g.pick,h,heard)
  const split=wide && focus
  const status=h?.cached?t('สำเนาล่าสุด · ออฟไลน์','Cached · offline'):s.status==='checking'?t('กำลังเชื่อมต่อ','Connecting'):s.status==='online'?t('อ่านจากบล็อก ','Block ')+(h?.block??''):t('ออฟไลน์','Offline')
  const picks=h?.picks.map((p,i)=>'<div class="hall-row'+(focus?.source==='pick'&&focus.row===i?' current':'')+'">'+
    '<button data-do="play-'+i+'"><span class="mark">'+sigil(p.dna)+'</span><span><b>'+esc(p.name[l])+'</b><small>'+address(p.owner)+' · '+labels[stats(p.dna).trait][l]+'</small></span>'+
    stars(p.dna.grade,l)+icon('play')+'</button><a class="explore" href="'+p.url+'" target="_blank" rel="noopener">#'+p.tokenId+' '+icon('link')+'</a></div>').join('')
  const dives=h?.dives.map((d,i)=>'<a class="rank" target="_blank" rel="noopener" href="'+d.url+'"><i>'+String(h.page*8+i+1).padStart(2,'0')+
    '</i><span>'+address(d.owner)+'</span><b>'+t('ชั้น ','F')+d.floor+'</b>'+icon('link')+'</a>').join('')
  const firsts=h?.firsts?.map((d,i)=>{
    const names=d.dna.alloy.map((n,k)=>n?ORES[k].note:'').filter(Boolean).join(' · ')
    const recipe=d.dna.alloy.map((n,k)=>n?ORES[k][l]+' '+n+'/16':'').filter(Boolean).join(' · ')
    return '<div class="hall-row'+(focus?.source==='first'&&focus.row===i?' current':'')+'"><button data-do="first-'+i+'" title="'+esc(recipe)+'"><span class="mark">'+sigil(d.dna)+'</span><span><b>'+
      names+'</b><small>'+address(d.owner)+' · '+labels[stats(d.dna).trait][l]+'</small></span>'+icon('play')+
      '</button><a class="explore" href="'+d.url+'" target="_blank" rel="noopener">#'+d.block+' '+icon('link')+'</a></div>'
  }).join('')
  const markers=h?.markers?.map(m=>'<a class="rank marker '+(m.lost?'lost':'safe')+'" href="'+m.url+'" target="_blank" rel="noopener">'+
    icon('flag')+'<span><b>'+address(m.owner)+'</b><small>'+
    (m.lost?t('อากาศหมด','Out of air'):t('ขึ้นลิฟต์','Lift'))+' · '+t('แถว ','Row ')+m.y+' · X '+(m.x>0?'+':'')+m.x+
    (m.granted?' · ✦ +'+m.granted:'')+'</small></span><b>'+t('ชั้น ','F')+m.floor+'</b>'+icon('link')+'</a>').join('')
  const alt=g.archive
  const supply=h?.supply
  const word=supply?supply.remaining+' / '+supply.cap+t(' เหลือวันนี้ · UTC',' left · UTC'):
    t('ไม่มีข้อมูลโควตา','No quota data')
  const empty=(i:boolean)=>'<div class="hall-empty">'+icon(i?'wave':'floor')+'<b>'+
    (!h?t('ยังไม่มีข้อมูลจากเครือข่าย','No chain data available'):
      h.page>0?t('หน้านี้ไม่มีรายการ','No entries on this page'):
      alt?i?t('ยังไม่มีใครค้นพบสูตร','No registered alloys yet'):t('ยังไม่มีจุดสิ้นสุดการขุด','No dive markers yet'):
      i?t('ยังไม่มีใครจารึกอีเต้อ','No picks etched here yet'):t('ยังไม่มีสถิติ','No dives recorded here yet'))+'</b></div>'
  return (split?listeningStand(focus,l,!!h?.cached):'')+
    '<article class="hall panel'+(alt?' archive':'')+(split?' split':'')+'"><div class="panel-head"><div><span class="eyebrow">KUB TESTNET · 25925 · '+status+'</span><h1>'+labels.hall[l]+'</h1></div>'+
    '<div class="hall-actions">'+btn('refresh',t('โหลดใหม่','Refresh'),'','reroll')+btn('back',t('กลับ','Back'),'Esc','back','cyan')+'</div></div>'+
    '<div class="hall-tabs"><button data-do="picks" aria-pressed="'+(!alt)+'">'+icon('pick')+t('อีเต้อและสถิติ','Picks & records')+'</button>'+
    '<button data-do="archive" aria-pressed="'+alt+'">'+icon('star')+t('ผู้ค้นพบและร่องรอย','Firsts & markers')+'</button>'+
    '<span class="supply">'+gem(11)+t('แสงสุดท้าย','Last Light')+' · '+word+'</span></div>'+
    (!split&&focus?listeningStand(focus,l,!!h?.cached):'')+
    '<div class="hall-grid"><section><h3>'+icon(alt?'star':'pick')+(alt?t('ผู้ค้นพบสูตรคนแรก','World Firsts'):t('อีเต้อที่จารึก','Etched picks'))+
    '<span>'+(h?alt?h.totalFirsts:h.totalPicks:'—')+'</span></h3>'+((alt?firsts:picks)||empty(true))+'</section>'+
    '<section><h3>'+icon(alt?'flag':'floor')+(alt?t('จุดสุดท้ายของการขุด','Dive markers'):t('ผู้ลงลึกที่สุด','Deepest dives'))+
    '<span>'+(h?alt?h.totalMarkers:h.totalDives:'—')+'</span></h3>'+((alt?markers:dives)||empty(false))+
    '</section></div><div class="hall-foot"><div class="guest"><small>'+t('ที่อยู่ผู้เล่น','Guest address')+'</small><b>'+address(s.address)+'</b></div>'+
    (s.pending?'<span class="pending">'+t('รอยืนยัน ','Awaiting receipts · ')+s.pending+'</span>':'')+
    (h && h.pages>1?'<div class="pager">'+btn('page-down','','','back','',h.page<=0)+'<span>'+(h.page+1)+' / '+h.pages+'</span>'+btn('page-up','','','right','',h.page+1>=h.pages)+'</div>':'')+'</div>'+
    lastReceipt(net,t)+'</article>'
}
export function settings({prefs}:PanelState) {
  const t=textFor(prefs.lang)
  const toggle=(name:'motion'|'shake'|'flash'|'stage'|'captions',label:string)=>'<button data-do="toggle-'+name+'" class="toggle" role="switch" aria-checked="'+(prefs[name]?'true':'false')+'"><span>'+label+'</span><i></i></button>'
  const items=[t('เสียงหลัก','Master'),t('ดนตรี','Music'),t('บรรยากาศ','Ambience'),t('เอฟเฟกต์','Effects'),t('เสียงพูด','Voice'),t('เมนู','Interface')]
  const slider=(name:string,label:string,value:number,min=0,max=100)=>'<label class="slider"><span>'+label+'</span><input aria-label="'+label+'" data-var="'+name+'" type="range" min="'+min+'" max="'+max+'" step="1" value="'+value+'"><output>'+value+(name==='latency'?' ms':'%')+'</output></label>'
  return '<div class="veil"></div><article class="panel settings"><div class="panel-head"><h1>'+t('พักเกม','Paused')+(!prefs.stage&&prefs.day?'<small class="cursor-date">'+prefs.day+' UTC</small>':'')+'</h1><div class="tools-static">'+
    btn('language',prefs.lang==='en'?'ภาษาไทย':'English','L')+btn('resume',t('เล่นต่อ','Resume'),'Esc','play','gold')+'</div></div>'+
    '<div class="settings-grid"><div><h3>'+t('เสียงและจังหวะ','Sound & timing')+'</h3>'+
    buses.map((b,i)=>slider(b,items[i],Math.round(prefs.levels[b]*100))).join('')+slider('latency',t('ชดเชย','Latency'),Math.round(prefs.latency*1000),-220,220)+
    '</div><div><h3>'+t('ภาพและการแสดงผล','Picture & show')+'</h3>'+
    toggle('captions',t('คำบรรยาย','Captions'))+toggle('motion',t('การเคลื่อนไหว','Camera motion'))+
    toggle('flash',t('แสงวาบ','Flashes'))+toggle('shake',t('จอสั่น','Shake'))+(!publicBuild?toggle('stage',t('โหมดเวที','Stage Mode')):'')+
    '<label class="quality">'+t('กราฟิก','Graphics')+'<select data-var="quality">'+['auto','low','medium','high','ultra'].map(q=>'<option '+(prefs.quality===q?'selected ':'')+'value="'+q+'">'+q.toUpperCase()+'</option>').join('')+'</select></label></div></div>'+
    (!publicBuild&&prefs.stage?'<div class="jumpkeys">'+stageKeys.map(([k,th,en])=>'<button data-do="go-'+k+'">'+key(k)+t(th,en)+'</button>').join('')+
    '</div><p class="hint">'+t('Stage Mode แยกเซฟ เพิ่มผลผลิต และไม่บันทึกสถิติการลงเหมือง','Stage Mode uses its own save, boosts yields and excludes dives from records.')+'</p>':
    '<p class="guide pad-guide">'+t('แกนซ้าย ขุด · A เลือกหรือฟาด · B กลับ · X ส่งเสียง · Y ขึ้นไป · LB / RB เลื่อนเมนู','Stick to dig · A select or strike · B back · X ping · Y ascend · LB / RB cycle menus')+'</p>'+
    '<p class="guide touch-guide">'+t('ลากแป้นทิศเพื่อขุด หรือแตะแผ่นหินที่อยู่ติดกัน','Slide the pad to dig or tap a neighbouring tile.')+'</p>'+
    '<p class="guide keys-guide">'+key('WASD')+t(' เดินและขุด ',' Move and dig ')+key('Q')+t(' ส่งเสียง ',' Ping ')+key('Space')+t(' ฟาด ',' Strike ')+key('R')+t(' ขึ้นไป ',' Ascend ')+key('F')+t(' ตีอีเต้อ ',' Forge ')+key('M')+t(' ปิดเสียง',' Mute')+'</p>')+'</article>'
}
function geode({g,prefs}:PanelState){
  const stone=g.stone
  if(!stone)return ''
  const l=prefs.lang,t=textFor(l),result=g.prize
  const n=g.p.geodes.length
  const head='<div class="panel-head"><div><div class="eyebrow">'+region[stone.zone][l]+t(' · ชั้น ',' · Floor ')+stone.floor+'</div><h1>'+
    (result?ORES[result.ore][l]:t('เสียงอะไรในหิน','What’s singing?'))+'</h1></div>'+
    (result?gem(result.ore):'<strong>'+(g.stoneIndex+1)+' / '+n+'</strong>')+'</div>'
  if(result){
    const ore=ORES[stone.ore]
    return '<article class="panel geode-panel prize">'+head+
      '<p class="geode-award" style="color:'+ore.hue+'">'+ore.note+' · +'+(result.amount+Number(result.bonus))+'</p><p>'+
      (result.bonus?t('ตรงเสียง ได้แร่ไร้ตำหนิเพิ่ม 1 ชิ้น','You matched it. One extra flawless piece.'):
      t('เก็บแร่ไว้ที่ค่ายแล้ว','Your ore is safe at camp.'))+'</p><div class="panel-foot">'+
      btn('back',t('กลับค่าย','Camp'),'Esc','back','subtle')+
      (n?btn('strike',t('ก้อนต่อไป','Next geode'),'Space','geode','cyan'):btn('forge',t('ไปทั่งยักษ์','To the anvil'),'F','anvil','gold'))+'</div></article>'
  }
  const notes=ORES.slice(stone.zone*4,stone.zone*4+stone.count).map((ore,k)=>{
    const i=stone.zone*4+k
    return '<button data-do="guess-'+i+'" aria-pressed="'+(g.guess===i)+'" style="--tint:'+ore.hue+'">'+
      gem(i)+'<b>'+ore.note+'</b><small>'+ore[l]+'</small></button>'
  }).join('')
  return '<article class="panel geode-panel">'+head+'<p>'+
    t('เขย่าแล้วลองฟังเสียงแร่ เลือกให้ตรงก่อนผ่าหิน จะได้แร่ไร้ตำหนิเพิ่ม 1 ชิ้น','Shake, then try the notes. Match the sound before cracking for one extra flawless piece.')+
    '</p><div class="geode-notes">'+notes+'</div><div class="panel-foot">'+btn('shake',t('เขย่า','Shake'),'Q','wave','cyan grow')+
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
    case 'quench':return '<div class="quenching">'+chapter(t('ชุบคม','Quenching'))+'</div>'
    case 'birth':return birth(data)
    case 'hall':return hall(data)
    case 'vista':return '<div class="vista-stage'+(g.zone===2?' last-chord':'')+'">'+chapter(t('ใต้'+region[g.zone].th,'Beyond '+region[g.zone].en))+'<h1>'+(region[g.zone+1]??labels.song)[prefs.lang]+'</h1><p>'+(g.zone===2?t('เสียงกลับมาแล้ว · ถึงชั้นลึกสุด 36','Floor 36 · All three Motherlodes are singing'):t('เปิดทางแล้ว · ลงมาอีกครั้งเพื่อไปต่อ','Passage open · Go deeper on your next dive'))+'</p></div><nav class="dock">'+btn('climb',t('กลับขึ้นไป','Ascend'),'Space','recall')+'</nav>'
  }
}
