import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir,readFile } from 'node:fs/promises'
import { logo } from '../../src/ui/symbols.ts'
import { here } from './camera.ts'

export async function title(){
  await mkdir(here,{recursive:true})
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    const font=async (id:string)=>(await readFile('public/fonts/'+id+'.woff2')).toString('base64')
    const families=['chakra-thai-700','chakra-latin-700','ibm-latin-600']
    const css=await Promise.all(families.map(async (f,i)=>'@font-face{font-family:F'+i+';src:url("data:font/woff2;base64,'+await font(f)+'") format("woff2")}'))
    const svg=logo().replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="2128" height="1108" ')
    await page.setContent('<!doctype html><html><head><style>'+css.join('')+'body{margin:0}</style></head><body><canvas width="1920" height="1080"></canvas><img hidden src="data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')+'"></body></html>')
    await page.evaluate(async()=>{
      await Promise.all(['F0','F1','F2'].map(f=>document.fonts.load('50px '+f,'Dig ขุด')))
      await document.images[0].decode()
    })
    const pipe=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','pipe:0',
      '-an','-vf','scale=out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p',
      '-c:v','libx264','-crf','12','-preset','veryfast','-threads','4','-color_primaries','bt709','-color_trc','bt709',
      '-colorspace','bt709',here+'/title.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
    const exit=once(pipe,'exit')
    let err=false
    pipe.stdin.on('error',()=>{err=true})
    try{
      for(let i=0;i<132;i++){
        const smooth=(z:number)=>{const k=Math.max(0,Math.min(1,z));return k*k*(3-2*k)}
        const time=i/30
        const encoded=await page.evaluate(([t,thai,en,event])=>{
          const canvas=document.querySelector('canvas')!
          const c=canvas.getContext('2d')!
          const mark=document.images[0]
          const w=1920,h=1080
          const intensity=.29+.32*Math.exp(-t)
          c.save()
          c.fillStyle='#020710'
          c.fillRect(0,0,w,h)
          c.translate(960,445)
          const fog=c.createRadialGradient(0,0,7,0,0,800)
          fog.addColorStop(0,'rgba(14,100,103,'+intensity+')')
          fog.addColorStop(.57,'rgba(10,50,77,.31)')
          fog.addColorStop(1,'rgba(1,11,30,0)')
          c.fillStyle=fog;c.fillRect(-960,-445,w,h)
          for(let j=0;j<11;j++){
            const p=(j/11+t*.079)%1
            c.globalAlpha=.255*Math.sin(Math.PI*p)**2
            c.strokeStyle=j%4?'#1d6781':'#119c9c'
            c.lineWidth=j%4?1.42:2.64
            c.beginPath();c.arc(0,0,190+p*846,0,Math.PI*2);c.stroke()
          }
          c.globalAlpha=1
          // Embers track the final upward plume of the foundry.
          for(let j=1;j<155;j++){
            const z=((j*907)%101)/101
            const y=661-(((j*157)%1280+t*(22+97*z))%1280)
            const x=-1100+((j*1093)%2250)+Math.sin(t*(.31+z)+j*.17)*(7+32*z)
            const r=.66+1.78*z*z
            c.globalAlpha=Math.min(1,(x*x+y*y)/266000)*(.22+.22*Math.sin(j+t*2.8)+.16*z)
            c.fillStyle=j%3?'#ffd69d':'#65ffea'
            c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
          }
          c.globalAlpha=1
          c.save()
          const scale=1+.076*Math.exp(-t*5.36)-.011*t
          c.scale(scale,scale)
          c.drawImage(mark,-376,-234,752,752*277/532)
          c.restore()
          c.textAlign='center'
          c.globalAlpha=thai
          c.fillStyle='#fff1cc';c.font='57px F0, F1'
          c.fillText('ฟังให้ดี แล้วขุดให้ลึก',0,254+14*(1-c.globalAlpha))
          c.globalAlpha=en
          c.fillStyle='#cdeae7';c.font='41px F1'
          c.fillText('Listen before you dig.',0,314+12*(1-c.globalAlpha))
          c.globalAlpha=event
          c.letterSpacing='4.4px';c.font='23px F2';c.fillStyle='#e9bf74'
          c.fillText('AI ARCADE ON KUB CHAIN',0,462)
          c.font='20px F2'
          c.fillText('BANGKOK 2026',0,501)
          c.restore()
          return canvas.toDataURL('image/jpeg',.98).split(',')[1]
        },[time,smooth((time-.21)/.38),smooth((time-.38)/.37),smooth((time-.56)/.42)])
        if(err)throw Error('Encoder stopped early')
        if(!pipe.stdin.write(Buffer.from(encoded,'base64')))await once(pipe.stdin,'drain')
      }
    }finally{pipe.stdin.end()}
    if((await exit)[0])throw Error('Failed to encode the title')
  }finally{await browser.close()}
}
