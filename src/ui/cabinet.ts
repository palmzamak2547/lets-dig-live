import { publicBuild } from '../assets.ts'
import { available } from '../echo/tools.ts'
import { photoScene } from './postcard.ts'
import { linkMeta } from './link.ts'
import { stageKeys,textFor,type Translate } from './copy.ts'
import { codeTitle,esc,icon,key,type Mark } from './symbols.ts'
import { buses,choices,padButtons,type Binding,type Choice,type Pin,type Preset,type Switch,type Visual } from './settings.ts'
import type { Control } from '../input/pad.ts'
import { tierNames, type FramePolicy } from './device.ts'
import type { PanelState } from './panels.ts'
import type { Text } from '../core/lines.ts'

export const pages=['access','picture','sound','play','save','stage'] as const
export type Page=typeof pages[number]
export type Dial=Visual|'preset'
export type Cabinet={
  page:Page; details:boolean; policy:FramePolicy; input:'touch'|'keys'|'pad'
  confirm?:{name:Dial;value:string}; bind?:{device:'keys'|'pad';key:Binding|Control}
  code?:'out'|'in'|'replace'; text:string; busy:boolean; status?:Text; gamepad:boolean
}
const english:Record<string,[string,string]>={
  auto:['อัตโนมัติ','Auto'],low:['ต่ำ','Low'],medium:['กลาง','Medium'],high:['สูง','High'],ultra:['สูงสุด','Ultra'],
  light:['เบา','Light'],full:['เต็ม','Full'],contact:['เงาใต้เท้า','Contact'],soft:['เงานุ่ม','Soft'],
  left:['มือซ้าย','Left hand'],right:['มือขวา','Right hand'],both:['สองมือ','Both hands'],
  normal:['ปกติ','Standard'],large:['ใหญ่','Large'],largest:['ใหญ่พิเศษ','Larger'],
  hold:['กดค้าง','Hold'],single:['ทีละครั้ง','One step'],toggle:['กดสลับ','Toggle'],
  touch:['สัมผัส','Touch'],keys:['คีย์บอร์ด','Keyboard'],pad:['จอย','Gamepad'],
}
const format=(k:Choice,v:string,t:Translate)=>english[v]?t(...english[v]):v+(k==='fps'?' fps':k==='forgeTempo'?' BPM':'%')
export const labels:Record<Binding,[string,string]>={
  jump:['กระโดด','Jump'],
  strike:['ขุดและตี','Strike'],ping:['ส่งเสียง','Ping'],climb:['กลับค่าย','Ascend'],forge:['ตีอีเต้อ','Forge'],
  shop:['ร้านค้า','Shop'],hall:['หอเสียง','Hall'],left:['ซ้าย','Left'],right:['ขวา','Right'],up:['ขึ้น','Up'],down:['ลง','Down'],
  radio:['คุยกับเอคโค','Talk to Echo'],photo:['ถ่ายภาพ','Photo'],stones:['ผ่าหิน','Geode'],language:['ภาษา','Language'],
  mute:['ปิดเสียง','Mute'],settings:['ตั้งค่า','Settings'],
}
const padLabels:Record<Control,[string,string]>={
  confirm:['เลือก','Select'],back:['กลับ','Back'],ping:labels.ping,ascend:labels.climb,
  left:labels.left,right:labels.right,up:labels.up,down:labels.down,prev:['ก่อนหน้า','Previous'],next:['ถัดไปหรือกระโดด','Next or jump'],
  strike:labels.strike,language:labels.language,pause:['พักเกม','Pause'],radio:labels.radio,mute:labels.mute,
}
const button=(id:string,label:string,symbol?:Mark,theme='',pressed?:boolean,disabled=false)=>
  '<button type="button" data-do="'+id+'" class="btn '+theme+'"'+(pressed===undefined?'':' aria-pressed="'+pressed+'"')+(disabled?' disabled':'')+'>'+
  (symbol?icon(symbol):'')+'<span>'+label+'</span></button>'
const describe=(label:string,why:string)=>'<span class="engraving"><b>'+label+'</b>'+(why?'<small>'+why+'</small>':'')+'</span>'
const refreshLabel=(hz:number,t:Translate)=>hz?t('จอราว ','Estimated ')+hz+' Hz':t('กำลังวัดจอ…','Checking display…')
const playLabel=(limit:number,t:Translate)=>t('ขณะเล่นสูงสุด ','Game cap ')+limit+' fps'
export const flipMotion=(p:PanelState['prefs'],k:Switch)=>k==='motion'?!p[k]:p[k]
export function settings({g,prefs:p,desk:m,notice,noOutput}:PanelState) {
  if(!m)return ''
  const t=textFor(p.lang),q=m.policy,d=q.device
  const name=m.page==='stage'&&!p.stage?'access':m.page
  const tabs:[Page,Mark,string][]=[
    ['access','echo',t('เข้าถึง','Access')],['picture','camera',t('ภาพ','Picture')],['sound','music',t('เสียง','Sound')],
    ['play','strike',t('ควบคุม','Input')],['save','bag',t('เซฟ','Save')],
  ]
  if(!publicBuild&&p.stage)tabs.push(['stage','star',t('เวที','Stage')])
  const auto=(v:Pin)=>button('auto-'+v,t('ออโต้','Auto'),undefined,'auto-notch',!p.manual[v])
  const pin=(n:Switch,label:string,why:string)=>{
    const v=flipMotion(p,n)
    return '<div class="setting-row">'+describe(label,why)+(p.stage&&n==='captions'?'':auto(n))+
      '<button class="lever" role="switch" type="button" aria-label="'+label+'" aria-checked="'+v+'" data-do="toggle-'+n+'"'+(p.stage&&n==='captions'?' disabled':'')+'><i></i></button></div>'
  }
  const select=(k:Choice,label:string,why:string,sampled:string)=>'<label class="setting-row">'+describe(label,why)+
    '<select aria-label="'+label+'" data-var="'+k+'">'+choices[k].map(v=>'<option value="'+v+'"'+(p[k]===v?' selected':'')+'>'+
    (v==='auto'?t('อัตโนมัติ ','Auto at ')+sampled:format(k,v,t))+'</option>').join('')+'</select></label>'
  const small=(th:string,en:string)=>'<p class="panel-tip">'+t(th,en)+'</p>'
  const busNames=[t('เสียงหลัก','Master'),t('ดนตรี','Music'),t('บรรยากาศ','Ambience'),t('เอฟเฟกต์','Effects'),t('เสียงพูด','Voice'),t('ปุ่มและเมนู','Interface')]
  const section=(caption:string,content:string)=>'<section class="cabinet-body" data-leaf="'+name+'"><h2>'+caption+'</h2>'+content+'</section>'
  const defaultInput=m.input==='touch'?'touch':m.input==='pad'?'pad':'keys'
  const fit=d.narrow?t('จอเล็ก','Smaller screen'):t('ตามขนาดหน้าต่าง','Window size')
  const chosen=d.reduced?t('ตามค่าลดการเคลื่อนไหวของเครื่อง','System prefers less motion'):t('ตามค่าของเครื่อง','System preference')
  const mode=publicBuild?'':'<div class="setting-row stage-switch">'+describe(t('โหมดเวที','Stage Mode'),t('เซฟแยก ไม่นับสถิติ','Separate practice save'))+
    '<button type="button" data-do="toggle-stage" role="switch" class="lever" aria-label="'+t('โหมดเวที','Stage Mode')+'" aria-checked="'+p.stage+'"><i></i></button></div>'
  function access(){
    return section(t('อ่านง่าย เล่นถนัด','Accessibility'),
      pin('captions',t('คำบรรยาย','Captions'),p.stage?t('โหมดเวทีแสดงสองภาษา','Bilingual on stage'):t('เห็นสัญญาณแม้ปิดเสียง','Keep cues when muted'))+
      select('size',t('ขนาดตัวอักษร','Text size'),fit,format('size',d.narrow?'large':'normal',t))+
      pin('contrast',t('เพิ่มคอนทราสต์','High contrast'),t('ตามค่าคอนทราสต์ของเครื่อง','System contrast'))+
      pin('motion',t('ลดการเคลื่อนไหว','Reduce motion'),chosen)+
      pin('shake',t('กล้องสั่น','Camera shake'),!p.motion?t('หยุดเมื่อลดการเคลื่อนไหว','Off with reduced motion'):chosen)+
      pin('flash',t('แสงวาบ','Flashes'),chosen)+
      pin('colour',t('แยกแร่ด้วยลาย','Ore patterns'),t('นับขีดบนแร่ เทียบกับของในถุง','Match the stripes to your bag'))+
      select('hand',t('ตำแหน่งแป้น','Thumb pad'),d.portrait?t('แนวตั้ง เล่นมือเดียว','Portrait reach'):t('แนวนอน ใช้สองนิ้ว','Two thumbs in landscape'),format('hand',d.portrait?'right':'both',t))+
      select('repeat',t('ขุดต่อเนื่อง','Keep digging'),t('กดทิศทางเพื่อขุดต่อ','Direction key or thumb pad'),format('repeat','hold',t))+
      button('remap',t('ตั้งปุ่มคีย์บอร์ดและจอย','Remap keys & gamepad'),'right','wide-btn')+
      '<div class="setting-row">'+describe(t('ภาษา','Language'),t('ตามภาษาเครื่อง','Device language'))+auto('lang')+
      button('language-choice','<span lang="'+(p.lang==='en'?'th':'en')+'">'+(p.lang==='en'?'ไทย':'English')+'</span>','wave','lang-set')+'</div>'+mode+
      (publicBuild?small(linkMeta.th.notice,linkMeta.en.notice):''))
  }
  function picture(){
    const names:Record<Exclude<Preset,'auto'>,[Mark,string]>={
      smooth:['wave',t('ลื่นที่สุด','Smoothest')],balanced:['clamp',t('สมดุล','Balanced')],
      beautiful:['geode',t('สวยที่สุด','Most beautiful')],saver:['tank',t('ประหยัดแบต','Battery saver')],
    }
    const natural=d.lowPower?t('แบตเหลือน้อย','Low battery'):d.narrow?t('จอเล็ก','Compact display'):t('ตามความเร็วของเครื่อง','Measured frame pace')
    const caps=d.cores?t(d.cores+' คอร์',d.cores+' cores'):''
    const current=String(Math.round(q.scale*100))+'%'
    const display=refreshLabel(d.refresh,t)
    return section(t('เลือกภาพที่ชอบ','Picture presets'),
      '<div class="presets">'+Object.entries(names).map(([id,[ic,caption]])=>
        button('preset-'+id,caption,ic,'',p.preset===id)).join('')+'</div>'+
      '<div class="device-read"><b>'+esc(d.renderer.replace(/^ANGLE \(.+?, /,'').split(' Direct3D')[0].slice(0,54))+'</b>'+
      '<small class="readings">'+[caps,d.ram?d.ram+' GB':'',d.lowData?t('ประหยัดดาต้า','Data saver'):''].filter(Boolean).map(v=>'<span>'+v+'</span>').join(' ')+
      ' <span data-read="refresh">'+display+'</span> <span data-read="limit">'+playLabel(q.limit,t)+'</span></small>'+
      '<strong data-read="cost"></strong></div>'+
      button('more-picture',t('ปรับทีละค่า','Fine controls'),m!.details?'minus':'settings','wide-btn',m!.details)+
      (m!.details?
        select('quality',t('ระดับภาพ','Graphics'),natural,format('quality',tierNames[q.tier],t))+
        select('resolution',t('ความละเอียด','Resolution'),fit+t(' ที่ ',' at ')+current,current)+
        select('fps',t('เฟรมต่อวินาที','Frame rate'),q.touchEdge?t('พักเกมลดเหลือ 30 fps','Paused at 30 fps'):display,String(q.autoLimit)+' fps')+
        select('detail',t('ประกายและควัน','Sparks & smoke'),natural,format('detail',q.effects?'full':'light',t))+
        select('shade',t('เงา','Shadows'),natural,format('shade',q.shadow?'soft':'contact',t)):'')+
        small('ถ้าเล่นได้ต่ำกว่า 30 เฟรมต่อวินาทีนาน 10 วินาที จะคืนค่าภาพเดิมให้','If the game stays below 30 fps for ten seconds, the previous picture settings return.'))
  }
  function sound(){
    const slider=(k:typeof buses[number]|'latency',label:string,v:number)=>'<div class="gain">'+
      '<label><b>'+label+'</b><input aria-label="'+label+'" data-var="'+k+'" type="range" '+
      (k==='latency'?'min="-220" max="220"':'min="0" max="100"')+' step="1" value="'+v+'"><output>'+v+(k==='latency'?' ms':'%')+'</output></label>'+auto(k)+'</div>'
    return section(t('เสียงและจังหวะ','Sound & timing'),
      '<div class="mix-label">'+icon('wave')+(noOutput?t('เปิดในเบราว์เซอร์อื่นเพื่อฟังเสียงนะครับ','Open in another browser for sound.'):t('ออโต้ใช้มิกซ์จากโรงหล่อ','Auto uses the foundry mix'))+'</div>'+
      (publicBuild&&!noOutput?small('ถ้าสร้างเสียงสดไม่ได้ เกมจะใช้เสียงที่อัดไว้ให้เลย','If live audio stops, recordings play instead.'):'')+
      pin('muted',t('ปิดเสียง','Mute sound'),t('แตะอีกครั้งเพื่อเปิดเสียง','Toggle to hear the mix'))+
      buses.map((k,i)=>slider(k,busNames[i],Math.round(p.levels[k]*100))).join('')+
      slider('latency',t('ชดเชย','Offset'),Math.round(p.latency*1000))+
      small('วัดจากจังหวะตีทั่งครั้งแรก ปรับเมื่อต่อหูฟังแล้วเสียงกับภาพไม่ตรงกัน','Measured from your opening strikes. Adjust if a headset changes the timing.')+
      button('try-beat',t('ลองตีทั่ง','Test strike'),'anvil','wide-btn'))
  }
  function play(){
    const pick=m!.gamepad
    const codes=pick?Object.keys(padLabels):Object.keys(labels)
    const rebinding=m!.bind
    const maps=codes.map(s=>{
      const active=s===rebinding?.key
      const title=t(...(pick?padLabels[s as Control]:labels[s as Binding]))
      const code=pick?padButtons[p.pad[s as Control]]:codeTitle(p.keys[s as Binding])
      return '<button data-do="bind-'+s+'" class="binding" aria-pressed="'+active+'">'+title+'<kbd>'+
        (active?t('กดเลย','Press'):esc(code))+'</kbd></button>'
    }).join('')
    return section(t('ปุ่มและคำใบ้','Controls & hints'),
      select('controls',t('คำใบ้บนจอ','Button prompts'),t('ตามอุปกรณ์ล่าสุด','Last input used'),format('controls',defaultInput,t))+
      select('forgeTempo',t('จังหวะตีอีเต้อ','Forge tempo'),t('ใช้เมื่อเริ่มตีรอบใหม่','Applies to your next forge'),'')+
      small('กระโดดหลบเงา กดซ้ายหรือขวาตอนลอยขึ้นเพื่อขึ้นขอบที่ว่าง','Jump to dodge a shade. Steer left or right on the way up to reach an open ledge.')+
      button('practice',t('ฝึกขุดตามจังหวะฟรี','Practice digging for free'),'pick','wide-btn')+
      button('lesson',t('ให้เอคโคสอนอีกครั้ง','Replay Echo’s hint'),'echo','wide-btn')+
      '<div class="binder">'+button('map-keys',t('คีย์บอร์ด','Keyboard'),undefined,'',!pick)+
      button('map-pad',t('จอย','Gamepad'),undefined,'',pick)+'</div>'+
      (rebinding?button('bind-cancel',t('กดปุ่มใหม่ หรือแตะเพื่อยกเลิก','Press a new button or tap to cancel'),'close','wide-btn'):
        small('เลือกคำสั่งแล้วกดปุ่มใหม่ ถ้าปุ่มถูกใช้แล้วจะสลับกัน','Choose an action and press a button. Used buttons swap places.'))+
      '<div class="bind-grid">'+maps+'</div>'+button('reset-keys',t('คืนค่าปุ่มเดิม','Reset controls'),'reroll','wide-btn'))
  }
  function save(){
    if(p.stage)return section(t('เซฟสำหรับเวที','Practice save'),mode+
      small('ปิดโหมดเวทีเพื่อย้ายเซฟจริงไปเครื่องอื่น','Switch off Stage Mode before moving story or daily progress.'))
    const k=m!.code
    const title=t('รหัสเซฟ','Progress code')
    const place=p.day?t('รายวัน ','Daily for ')+p.day+' UTC':t('เนื้อเรื่อง','Story')
    const allow=!m!.busy
    return section(title+' <small>'+place+'</small>',small('เก็บรหัสไว้ก่อนปิดหน้านี้ โดยเฉพาะถ้าเปิดจาก LINE','Copy a code before leaving an in-app browser. It can clear local storage.')+
      '<div class="binder">'+button('code-export',t('สร้างรหัส','Get code'),'record','',k==='out',!allow)+
      button('code-in',t('ใช้รหัส','Enter code'),'bag','',k==='in'||k==='replace',!allow)+'</div>'+
      (k&&k!=='replace'?'<textarea id="journey-code" rows="5" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="'+title+'"'+
        (k==='out'?' readonly':'')+' placeholder="'+t('วางรหัสที่นี่','Paste code here')+'">'+esc(m!.text)+'</textarea>':'')+
      (m!.busy?'<p class="busy" role="status">'+t('กำลังเปิดเซฟ…','Checking your save…')+'</p>':k==='out'?button('code-copy',t('คัดลอกรหัส','Copy code'),'record','wide-btn gold'):
       k==='in'?button('code-review',t('ตรวจรหัส','Check code'),'right','wide-btn gold'):
       k==='replace'?'<div class="switch-save" role="alert"><b>'+t('แทนที่เซฟในเครื่องนี้ไหม','Replace this save?')+'</b>'+
       small('ของเดิมในเหมืองนี้จะถูกแทนที่ เก็บรหัสเดิมไว้ก่อนนะครับ','This overwrites the selected mine. Save its current code first.')+
       '<div class="binder">'+button('code-cancel',t('กลับ','Back'),'back')+button('code-apply',t('แทนที่เซฟ','Replace save'),'check','gold')+'</div></div>':'')+
       small('รหัสย้ายเฉพาะความคืบหน้า กระเป๋าและโทเคนยังอยู่ที่เดิม เซฟที่นำเข้าไม่นับสถิติส่วนกลาง','The code moves progress only. Your wallet and tokens stay on the original device. Imported progress does not earn public records.'))
  }
  const shortcuts=name==='access'&&!m.confirm&&!m.busy?
    (available(g,true)?button('radio',t('คุยกับเอคโค','Talk to Echo'),'echo'):'')+
    (photoScene(g,true)?button('photo',t('ถ่ายรูป','Photo'),'camera'):''):''
  const page=name==='stage'&&!publicBuild&&p.stage?section(t('จุดเริ่มเดโม','Rehearsal marks'),
    '<div class="jumpkeys">'+stageKeys.map(([k,th,en])=>'<button data-do="go-'+k+'">'+key(k)+t(th,en)+'</button>').join('')+'</div>'+mode+
    small('แยกเซฟจากเนื้อเรื่องและรายวัน ไม่นับสถิติการลงเหมือง','Stage Mode has a separate save. Dives here stay off the leaderboard.')):
    name==='picture'?picture():name==='sound'?sound():name==='play'?play():name==='save'?save():access()
  const why=m.status||notice
  const warning=m.confirm?'<div class="caution" role="alert"><b>'+t('ภาพอาจกระตุก','Frame rate may drop')+'</b>'+
    small('ถ้าต่ำกว่า 30 เฟรมต่อวินาทีครบ 10 วินาที จะย้อนกลับให้อัตโนมัติ','If the game stays below 30 fps for ten seconds, the previous settings return.')+
    '<div class="binder">'+button('decline',t('กลับ','Back'),'back')+button('accept',t('ลองใช้','Try it'),'check','gold')+'</div></div>':''
  return '<div class="veil"></div><article class="panel settings cabinet" role="dialog" aria-modal="true" aria-label="'+t('ตั้งค่า','Settings')+'">'+
    '<header class="panel-head"><h1>'+icon('settings')+t('พักเกม','Paused')+'</h1><div class="tools-static">'+
    button('language','<span lang="'+(p.lang==='en'?'th':'en')+'">'+(p.lang==='en'?'ไทย':'EN')+'</span>')+
    button('resume',t('เล่นต่อ','Resume game'),'play','gold')+'</div></header>'+
    '<nav class="cap">'+tabs.map(([k,ic,title])=>button('tab-'+k,title,ic,'',name===k)).join('')+'</nav>'+
    (why&&!warning?'<div class="applied" role="status">'+esc(why[p.lang])+'</div>':'')+
    '<div class="cabinet-scroll"'+(warning?' inert':'')+'>'+
      (shortcuts?'<div class="mobile-tools">'+shortcuts+'</div>':'')+page+'</div>'+
    '<footer><div class="speed"><b data-read="fps"></b><span data-read="auto"></span></div>'+
      button('factory',t('ออโต้ทุกค่า','Auto for all'),'reroll','auto-all')+'</footer>'+warning+'</article>'
}
export function meters(el:HTMLElement,p:PanelState){
  if(!p.desk)return
  const q=p.desk.policy,t=textFor(p.prefs.lang)
  const replace=(k:string,value:string)=>{
    const node=el.querySelector('[data-read="'+k+'"]')
    if(node&&node.textContent!==value)node.textContent=value
  }
  const rate=q.fps>0?Math.round(q.fps)+' fps':t('กำลังวัด…','Measuring…')
  replace('fps',rate)
  replace('refresh',refreshLabel(q.device.refresh,t))
  replace('limit',playLabel(q.limit,t))
  const wait=q.seconds
  replace('auto',wait?t(`กำลังทดสอบอีก ${wait} วินาที`,`Testing for ${wait} ${wait===1?'second':'seconds'}`):
    format('quality',tierNames[q.tier],t)+t(' ที่ ',' at ')+Math.round(q.scale*100)+'%')
  const previous=q.baseline?Math.round(q.baseline)+' → '+rate+' ('+(q.delta>0?'+':'')+q.delta+')':t('ตอนนี้ ','Now ')+rate
  replace('cost',q.resting?t('ขณะพัก ','Paused ')+rate:previous)
}
