import { spawnSync } from 'node:child_process'
import { readFileSync,writeFileSync } from 'node:fs'
import { here } from './camera.ts'

export type Take='run'|'entry'|'brass'|'hush'
type Cue=Record<string,number>
type Source={duration:number;marks:Cue;samples:number[][];world:{renderer:string}}
const from=(id:Take):Source=>JSON.parse(readFileSync(here+'/'+id+'.json','utf8'))

export type Edit={source:Take;start:number;end:number;level?:number;black?:boolean;audioDelayMs?:number}
export function timeline(clips:Edit[],readDuration:(source:Take)=>number=id=>from(id).duration){
  // Cold reset has already opened the device. Keep every cut on a real frame.
  const args:string[]=[]
  const graph:string[]=[]
  const events=[]
  let pos=0
  for(let i=0;i<clips.length;i++){
    const clip=clips[i],source=here+'/'+clip.source
    const duration=readDuration(clip.source)
    const [fromFrame,toFrame]=[clip.start,clip.end].map(n=>Math.round(n*30))
    const start=fromFrame/30,len=(toFrame-fromFrame)/30
    if(!Number.isFinite(start)||!Number.isFinite(len)||len<.15||start<0||start+len>duration+.015)throw Error('Invalid cut '+i)
    // Capture backends can deliver the composited picture after the audio bus.
    // Move the source seek, keeping the length, pitch and playback rate.
    const offset=clip.audioDelayMs??0
    if(!Number.isFinite(offset)||Math.abs(offset)>200)throw Error('Invalid sound offset')
    const soundFrom=start-offset/1000
    if(soundFrom<0||soundFrom+len>duration+1e-6)throw Error('Sound outside take '+i)
    const k=i*2
    args.push('-threads','2','-ss',start.toFixed(6),'-t',(len+.1).toFixed(6),'-i',source+'.mp4',
      '-ss',soundFrom.toFixed(6),'-t',(len+.1).toFixed(6),'-i',source+'.webm')
    const frames=toFrame-fromFrame
    const first=i===0?'fade=t=in:n=6,':''
    const last=clip.black?',fade=t=out:s='+(frames-10)+':n=10':''
    graph.push('['+k+':v]trim=end_frame='+frames+',setpts=PTS-STARTPTS,'+first+'setsar=1'+last+'[v'+i+']')
    graph.push('['+(k+1)+':a]aresample=48000,apad=pad_dur=0.3,atrim=duration='+len.toFixed(6)+',asetpts=PTS-STARTPTS,volume='+(clip.level??1)+
      ',afade=t=in:d=0.012,afade=t=out:st='+Math.max(0,len-.036).toFixed(6)+':d=0.035[a'+i+']')
    events.push({at:+pos.toFixed(3),source:clip.source,from:start,until:toFrame/30,soundFrom,soundUntil:soundFrom+len,len,frames})
    pos+=len
  }
  return {args,graph,events,duration:pos}
}
export function render(clips:Edit[],output=here+'/Lets-Dig-Trailer.mp4'){
  const {args,graph,events,duration}=timeline(clips)
  const last=clips.length
  const sec=4.4
  // Close with the game's reveal chord and the same anvil that opens the film.
  const {assets}=JSON.parse(readFileSync('public/audio/manifest.json','utf8'))
  const outro=[assets.vista.url,assets.anvil.url] as string[]
  args.push('-threads','2','-i',here+'/title.mp4','-i','public'+outro[0],'-i','public'+outro[1])
  graph.push('['+(last*2)+':v]trim=end_frame=132,setpts=PTS-STARTPTS,setsar=1,fade=t=in:n=8,fade=t=out:s=116:n=16[v'+last+']')
  graph.push('['+(last*2+1)+':a]aresample=48000,apad,atrim=duration=4.4,asetpts=PTS-STARTPTS,volume=.74[bed]')
  graph.push('['+(last*2+2)+':a]aresample=48000,adelay=159:all=1,asetpts=PTS-STARTPTS,volume=.68[hit]')
  graph.push('[bed][hit]amix=inputs=2:duration=first:normalize=0,afade=t=in:d=0.016,afade=t=out:st=2.87:d=1.46[a'+last+']')
  graph.push(Array.from({length:last+1},(_,i)=>'[v'+i+'][a'+i+']').join('')+'concat=n='+(last+1)+':v=1:a=1[v][audio]')
  graph.push('[audio]alimiter=limit=0.91:level=false:latency=true[a]')
  writeFileSync(here+'/edit.json',JSON.stringify({clips,events,outro,total:duration+sec},null,2))
  console.log('Trailer duration',+(duration+sec).toFixed(2))
  const proc=spawnSync('ffmpeg',['-v','error','-y',...args,'-filter_complex_threads','3','-filter_complex',graph.join(';'),
    '-map','[v]','-map','[a]','-c:v','libx264','-preset','medium','-crf','19','-maxrate','12M','-bufsize','18M','-threads','6','-pix_fmt','yuv420p',
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-g','60','-movflags','+faststart',
    '-c:a','aac','-b:a','256k','-ar','48000','-metadata','title=Let’s Dig','-metadata','description=ฟังให้ดี แล้วขุดให้ลึก',
    '-metadata','comment=Local Stage rehearsal with Thai speech and bilingual captions. Unofficial hackathon entry.',
    output],{windowsHide:true,stdio:'inherit'})
  if(proc.status!==0)throw Error('Could not render the trailer')
  console.log(output)
}
export const cues=(id:Take)=>from(id).marks
