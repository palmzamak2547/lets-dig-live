import QRCode from 'qrcode'
import { asset } from '../assets.ts'
import { linkMeta } from './link.ts'
import type { Lang } from '../core/lines.ts'
import { mainKey, scanBonus, type MainSong } from '../chain/main-song.ts'
import type { DuetProof } from '../chain/duet.ts'

// A card reopens a puzzle. Neither the picture nor the link grants a reward.
// Keep private session flags, answers and unverified URL arguments off the QR.
export function cardURL(origin:string, song:MainSong, lang:Lang, proof?:DuetProof){
  return origin+'/?song='+mainKey(song)+(proof?'&duet='+proof.tx:'')+'&lang='+lang
}

export async function songCard(song:MainSong, lang:Lang, proof?:DuetProof){
  const art=new Image()
  art.src=asset(linkMeta[lang].image)
  await Promise.all([art.decode(),document.fonts.load('700 54px Plex','เล่น KUB')])
  const sheet=document.createElement('canvas')
  sheet.width=1200
  sheet.height=1040
  const g=sheet.getContext('2d')
  if(!g)throw Error('canvas')
  g.fillStyle='#101d21'
  g.fillRect(0,0,1200,1040)
  g.drawImage(art,0,0,1200,630)
  const amber='#ffd482',mint='#74f7d4',paper='#fff5d6'
  g.strokeStyle=amber
  g.lineWidth=3
  g.strokeRect(12,12,1176,1016)
  g.fillStyle=amber
  g.fillRect(12,629,1176,3)
  // A reproducible four-bar waveform from the digest, without giving away the notes.
  for(let i=0;i<64;i++){
    const h=10+Number.parseInt(song.digest[2+i]!,16)*5
    g.fillStyle=[amber,mint,'#96d4ff','#ebacff'][i>>4]!
    g.fillRect(63+10*i+20*(i>>4),933-h/2,6,h)
  }
  const th=lang==='th'
  const label=(text:string,y:number,size:number,color:string)=>{
    g.fillStyle=color
    g.font='700 '+size+'px Plex'
    g.fillText(text,60,y,717)
  }
  label((proof?'KUB DUET':'KUB')+'  #'+song.block,711,42,proof?mint:amber)
  label(th?'จำได้ไหมทั้ง 4 เสียง?':'Can you echo 4 notes?',800,65,paper)
  const bonus=scanBonus(song)
  label(th?'เคาะถูก สแกนไกลขึ้น '+bonus+' ช่อง':'First Ping reaches '+bonus+(bonus===1?' tile':' tiles')+' farther',864,41,mint)
  const qr=QRCode.create(cardURL(location.origin,song,lang,proof),{errorCorrectionLevel:'M'}).modules
  const step=Math.floor(356/(qr.size+8))
  const margin=Math.floor((356-qr.size*step)/2)
  g.fillStyle='#fff'
  g.fillRect(804,650,356,356)
  g.fillStyle='#061919'
  for(let row=0;row<qr.size;row++)for(let col=0;col<qr.size;col++){
    if(qr.get(row,col))g.fillRect(804+margin+col*step,650+margin+row*step,step,step)
  }
  return sheet.toDataURL('image/png')
}
