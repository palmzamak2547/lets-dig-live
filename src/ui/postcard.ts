import QRCode from 'qrcode'
import type { DigGame } from '../core/game.ts'
import { FORMS, nameOf, ORES, stats } from '../core/dna.ts'
import { HEROES, type Lang } from '../core/lines.ts'
import { sigil, type ChainClient } from '../chain/index.ts'
import { labels, lodes, region, textFor } from './copy.ts'
import { logo } from './symbols.ts'

export const photoScene=(g:DigGame,fromPause=false)=>(fromPause||!g.paused)&&!g.attract&&['mine','vista','camp','birth'].includes(g.phase)

export function imprint(game:DigGame,net:ChainClient) {
  const job=game.pick?net.getEtch(game.pick.dna):undefined
  if(job?.status!=='confirmed'||!job.receipt?.tokenId||job.receipt.to)return
  return {...job.receipt,cached:job.receipt.cached||net.state.status!=='online'}
}

async function art(svg:string,width:number,height:number){
  const bitmap=new Image()
  const src=svg.replace('<svg ','<svg width="'+width+'" height="'+height+'" ')
  bitmap.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(src)
  await bitmap.decode()
  return bitmap
}
export async function illustrations(game:DigGame){
  const wordmark=art(logo().replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" '),1064,554)
  const seal=game.pick?art(sigil(game.pick.dna),512,512):undefined
  return await Promise.all([wordmark,seal])
}

type Brush=CanvasRenderingContext2D
const ivory='#fff9eb'
const amber='#ffda7d'

/** Integer modules and a four-module white quiet zone even for phone exports. */
function stamp(c:Brush,url:string,right:number,bottom:number){
  const qr=QRCode.create(url,{errorCorrectionLevel:'M'}).modules
  const step=Math.floor(256/(qr.size+8))
  const size=(qr.size+8)*step
  c.fillStyle='#fff'
  c.fillRect(right-size,bottom-size,size,size)
  c.fillStyle='#081622'
  for(let y=0;y<qr.size;y++)for(let x=0;x<qr.size;x++)if(qr.get(y,x)){
    c.fillRect(right-size+(x+4)*step,bottom-size+(y+4)*step,step,step)
  }
  return size
}

function type(c:Brush,value:string,x:number,y:number,maxWidth:number,height:number,color=ivory,face='Chakra'){
  c.fillStyle=color
  c.font='700 '+height+'px '+face
  c.fillText(value,x,y,maxWidth)
}

// Measure each run in the final font. Preserve the air between fields even on portrait cards.
function row(c:Brush,parts:string[],x:number,y:number,width:number,size:number,color:string){
  c.font='700 '+size+'px Plex'
  const gap=size*.87
  const widths=parts.map(v=>c.measureText(v).width)
  const fit=Math.min(1,(width-gap*(parts.length-1))/widths.reduce((a,b)=>a+b,0))
  parts.forEach((value,i)=>{
    const w=widths[i]*fit
    type(c,value,x,y,w,size,color,'Plex')
    x+=w+gap
  })
}

export function letterpress(c:Brush,g:DigGame,lang:Lang,pictures:Awaited<ReturnType<typeof illustrations>>,receipt:ReturnType<typeof imprint>,day=''){
  const t=textFor(lang),w=c.canvas.width,h=c.canvas.height,portrait=h>w
  const p=g.pick,dna=p?.dna,details=dna&&stats(dna)
  const [wordmark,seal]=pictures
  const floor=t('ชั้น ','Floor ')+String(g.floor).padStart(2,'0')
  const place=g.phase==='vista'?(region[g.zone+1]??labels.song):
    g.atBoss&&g.inPit?lodes[g.zone]:g.inPit?region[g.zone]:labels.camp
  const title=p?nameOf(p.dna,p.reroll)[lang]:place[lang]
  const line1=[g.inPit?floor:'',p?place[lang]:g.inPit?HEROES.kubit+t(' และ',' and ')+HEROES.echo:HEROES.kubit].filter(Boolean)
  const notes=dna?.alloy.flatMap((v,i)=>v?[ORES[i].note]:[]).join(' ')
  const line2=details?[FORMS[dna.form][lang],labels[details.trait][lang],t('ขั้น ','Grade ')+
    ['I','II','III','IV','V'][dna.grade-1],notes??'']:[t('ฟังให้ดี แล้วขุดให้ลึก','Listen before you dig.')]
  // Keep the middle of the frame intact. Burn down the edges like a print.
  const edge=c.createLinearGradient(0,0,0,h)
  edge.addColorStop(0,'#020b18b0')
  edge.addColorStop(portrait?.17:.28,'#020b1800')
  edge.addColorStop(portrait?.67:.54,'#020b1800')
  edge.addColorStop(portrait?.87:.82,'#040d1ac9')
  edge.addColorStop(1,'#040d1afc')
  c.fillStyle=edge
  c.fillRect(0,0,w,h)
  c.strokeStyle='#ffdc9166'
  c.lineWidth=2
  c.strokeRect(27,27,w-54,h-54)
  for(const x of [27,w-27])for(const y of [27,h-27]){
    c.save()
    c.translate(x,y)
    c.rotate(Math.PI/4)
    c.fillStyle=amber
    c.fillRect(-7,-7,14,14)
    c.restore()
  }
  const wide=portrait?325:294
  c.drawImage(wordmark,53,51,wide,wide*277/532)
  c.textAlign='right'
  c.shadowColor='#000d'
  c.shadowBlur=10
  const mode=g.stage?'STAGE':day?day+' UTC':g.inPit?t('รอบที่ ','DIVE  ')+String(g.p.dives+1).padStart(2,'0'):''
  if(mode)type(c,mode,w-77,110,w-494,35,amber)
  c.textAlign='left'
  const base=h-84
  const left=seal?(portrait?248:312):82
  const barTop=portrait?base-212:base-190
  if(seal)c.drawImage(seal,72,portrait?base-192:base-196,portrait?150:206,portrait?150:206)
  const textWidth=w-left-(receipt?portrait?369:679:80)
  row(c,line1,left,barTop+22,textWidth,portrait?31:34,details?.tint??amber)
  type(c,title,left,base-48,textWidth,portrait?77:88)
  row(c,line2,left,base+12,textWidth,portrait?30:36,'#f4e9d5')
  c.shadowBlur=0
  if(receipt){
    const size=stamp(c,receipt.url,w-70,h-70)
    const x=portrait?w-70-size/2:w-101-size
    const y=portrait?h-132-size:base-95
    c.textAlign=portrait?'center':'right'
    c.shadowBlur=12
    type(c,'KUB Testnet #'+receipt.tokenId,x,y-41,portrait?340:322,portrait?28:32)
    type(c,t('บล็อก ','Block ')+receipt.block,x,y,portrait?340:322,30,amber)
    type(c,receipt.cached?t('ข้อมูลที่บันทึกไว้','Cached receipt'):'KUBScan',x,y+39,portrait?340:322,27,'#aee5df','Plex')
    c.shadowBlur=0
    c.textAlign='left'
  }
}
