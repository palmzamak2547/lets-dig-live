import ts from 'typescript'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Keep code points numeric so that this file follows the same rule as all other sources.
const marks = new Set([183,8226,8901,12539,8231,8228,8729,9679,9702,8211,8212])
const aliases: Record<string,number> = {
  middot:183, centerdot:183, bull:8226, bullet:8226, sdot:8901, ndash:8211, mdash:8212,
  sol:47, vert:124, verbar:124, verticalline:124, period:46, amp:38, bsol:92, nbsp:32,
}
const char = (n:number, original:string) => n>=0 && n<=0x10ffff ? String.fromCodePoint(n) : original
export function decodeCopy(input:string,css=false) {
  let s=input
  for(let i=0;i<4;i++){
    const old=s
    s=s.replace(/&(?:#(?:x([\da-f]+)|(\d+));?|([a-z]+);)/gi,(m,hex,num,key)=>
      char(key?aliases[key.toLowerCase()]:hex?parseInt(hex,16):Number(num),m))
      .replace(/\\+(?:u\{([\da-f]{1,6})\}|u([\da-f]{4})|x([\da-f]{2}))/gi,
        (m,a,b,c)=>char(parseInt(a||b||c,16),m))
    if(css)s=s.replace(/\\([\da-f]{1,6})\s?/gi,(m,n)=>char(parseInt(n,16),m))
    if(old===s)break
  }
  return s
}
const hard = new RegExp('['+String.fromCodePoint(...marks)+']','u')
const technical = /(?:https?|wss?|file):\/\/[^\s"'<>]+|data:[\w+./-]+;base64,[\w+/=]+|(?:[\w@.-]+\/)+[\w-]+\.[a-z0-9]{1,12}\b|(?:audio|text|application|image|video|font|multipart|model)\/[\w.+-]+/gi
const divider = /[|/]|\s\.(?=\s)/u

export function separator(input:string) {
  const clean=decodeCopy(input).replace(/[\u200b-\u200f\ufeff]/g,'')
  return hard.exec(clean)?.[0] ?? divider.exec(clean.replace(technical,'URL'))?.[0].trim()
}

type Issue = { file:string; line:number; reason:string }
export function scan(file:string,source:string):Issue[]{
  const failures=new Map<number,Issue>()
  const ext=extname(file)
  const lines=source.split(/\r?\n/)
  function report(line:number,reason:string){
    if(!failures.has(line))failures.set(line,{file,line,reason})
  }
  function check(value:string,line:number,fragment=false){
    const match=separator(value)
    if(!match)return
    if(fragment && (match==='/'||match==='|')){
      const s=decodeCopy(value).replace(technical,'').replace(/(?:^|\s)(?:@[\w-]+|\.{0,2})\/[\w@./*?=-]+|(?:^|\s|\[)(?:src|tests|server|public|scripts|work|dist|node_modules|assets|docs|contracts|outputs|vite)\/[\w@./*-]+|\.local\/[a-z]+|4\/4 at \d+ bpm|aspect-ratio:\s*\d+\/\d+/g,'')
      // Non-prose literals include browser identifiers, binary data, protocol constants
      // and the executable shell pipeline copied by the voice review editor.
      if(/^(?:Mozilla\/|.*\[FB_IAB\/|bytes \d+-\d+\/\d+|url\(\$1\/|'\s*\| npm run bake |UDP\/TLS\/RTP\/SAVPF$|DTLS\/SCTP$|48k\/(?:ogg|flac)\/v1$|(?:text-to-voice|text-to-dialogue|music)\/[\w-]+$)/.test(value))return
      // Exact third-party diagnostics in the two lazy wallet bundles. UI
      // source, other literals in these chunks and rendered text still pass through.
      if(/^dist(?:-public)?\/assets\/(?:guest-key|kub-mobile)[.-]/.test(file)&&
        /^(?:nonce \/ iv required|Contexts\/pre-hash are not supported|OS\/2|Ignoring invalid\/empty message: |Scoped properties must be a subset of required\/optional namespaces, received: |, required\/optional namespaces: )$/.test(value))return
      if(/^[\w+/]{128,}={0,2}$/.test(value))return
      if(!s.trim() || /^\/\//.test(s.trim()))return
      if(!/(?:\s[|/]|[|/]\s|[\p{L}\p{M}\d%][|/][\p{L}\p{M}\d])/u.test(s))return
    }
    report(line,'separator U+'+match.codePointAt(0)!.toString(16).toUpperCase().padStart(4,'0'))
  }
  function markup(s:string,line:number){
    for(const attr of s.matchAll(/(?:^|\s)(?:title|alt|aria-label|aria-description|placeholder|content)\s*=\s*(["'])(.*?)\1/gi))
      check(attr[2],line,true)
    return s.replace(/<[^>]*>?/g,' ').replace(/[^<>]*>/,' ')
  }
  function cssText(value:string,line:number){
    for(const m of value.matchAll(/(?:^|[;{])\s*content\s*:\s*(["'])(.*?)\1/gi)){
      const text=decodeCopy(m[2],true)
      if(text.trim()==='.'||separator(text))report(line,'CSS separator')
    }
    if(/list-style(?:-type)?\s*:\s*(?:disc|circle)\b/i.test(value))report(line,'CSS list marker')
  }
  if(ext==='.css'){
    for(const block of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)){
      const [,selector,body]=block
      const rule=body.replace(/\s/g,'')
      if(/::?(before|after)/i.test(selector)&&/(?:[+~]|:not\(:(?:first|last)|separator|divider)/i.test(selector)
        &&/border-radius:(?:50%|999\w*)/.test(rule)&&/(?:width|inline-size):/.test(rule))
        report(source.slice(0,block.index+selector.length).split('\n').length,'drawn inline separator')
      if(/\b(?:li|ul|ol)\b/i.test(selector)&&/display:inline(?:-block|-flex)?list-item/.test(rule)&&!/list-style(?:-type)?:none/.test(rule))
        report(source.slice(0,block.index+selector.length).split('\n').length,'inline list marker')
    }
  }
  let fence=false
  lines.forEach((raw,i)=>{
    const n=i+1
    if(hard.test(decodeCopy(raw,ext==='.css')))report(n,'typographic separator')
    if(ext==='.md'){
      if(/^\s*(?:~~~|```)/.test(raw)){fence=!fence;return}
      if(fence)return
      const md=raw.replace(/`[^`]+`/g,'code').replace(/\]\([^)]+\)/g,']')
      const cells=/^\s*\|.*\|\s*$/.test(md)?md.split(/(?<!\\)\|/):[md]
      cells.forEach(cell=>check(cell,n,true))
    }else if(ext==='.css')cssText(raw,n)
    else if(['.html','.svg'].includes(ext)){check(markup(raw,n),n,true);cssText(raw,n)}
    else if(ext==='.sol'){
      // The contract signs a canonical payload. Its delimiter is part of the signed bytes.
      for(const m of raw.matchAll(/(['"])(.*?)\1/g)){
        if(/^(?:Let's Dig\|v1\|25925\||\|move\||\|)$/.test(m[2]))continue
        check(markup(m[2],n),n,true)
      }
    }else if(ext==='.json'&&!file.endsWith('package.json')&&!file.endsWith('tsconfig.json')){
      for (const m of raw.matchAll(/"((?:[^"\\]|\\.)*)"(?!\s*:)/g)) check(m[1],n,true)
    }else if(ext==='.txt'||ext==='.cmd')check(raw.replace(/\band\/or\b/g,'and or'),n,true)
    else if(ext==='.rendered')check(raw,n)
  })
  if(/^\.(?:m?[jt]sx?)$/.test(ext)){
    const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true)
    const visit=(node:ts.Node)=>{
      if(ts.isTypeNode(node)||ts.isImportDeclaration(node)||ts.isExportDeclaration(node))return
      if(ts.isStringLiteralLike(node)||ts.isTemplateMiddle(node)||ts.isTemplateTail(node)||ts.isTemplateHead(node)){
        const s=node.text

        if(/(?:^#if |registerProcessor\(|^\^(?:imageattr|simulcast))/m.test(s))return
        if(/(?:\b(?:float|uniform|attribute|vec[234]|varying|vec[234]f)\s|gl_FragColor|#(?:include|ifdef)\b)/.test(s))return
        if(!/[|/&.\\]|content\s*:/.test(s)&&!hard.test(s))return
        const line=tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1
        s.split(/\r?\n/).forEach((part,i)=>{
          const value=markup(part,line+i)
          if(part==='/'||part==='|'){
            const parent=node.parent
            const joined=ts.isCallExpression(parent)&&ts.isPropertyAccessExpression(parent.expression)&&parent.expression.name.text==='join'
            const concat=ts.isBinaryExpression(parent)&&parent.right===node&&parent.operatorToken.kind===ts.SyntaxKind.PlusToken
            const visual=/^(?:src\/|public\/|dist(?:-public)?\/(?:review|assets\/(?:main|index|turntable|dna|heroes)-))/.test(file)
            if(joined||concat){
              const expression=parent.getText(tree)
              if(joined&&/lastDamage|rattledAt|forgeNonce|toLowerCase\(\)|input\.collapsed|dna\.version|NETWORK/.test(expression))return
              if(visual || !/^(?:server|tests|scripts|dist(?:-public)?)\//.test(file))return report(line+i,'concatenated divider')
            }
          }
          cssText(part,line+i)
          check(value,line+i,true)
        })
      }else ts.forEachChild(node,visit)
    }
    visit(tree)
  }
  return [...failures.values()]
}

export function assertCopy(file:string,source:string){
  const errors=scan(file,source)
  if(errors.length)throw Error(errors.map(e=>e.file+':'+e.line+' '+e.reason).join('\n'))
}

function files(root:string):string[]{
  return readdirSync(root,{withFileTypes:true}).flatMap(entry=>{
    const path=join(root,entry.name).replaceAll('\\','/')
    if(entry.isDirectory())return root==='.'?[]:files(path)
    return /\.(?:md|m?[jt]sx?|css|html|svg|json|txt|sol|cmd)$/.test(path)&&path!=='package-lock.json'?[path]:[]
  })
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const roots=process.argv.slice(2)
  if(!roots.length)roots.push('.','src','scripts','server','tests','contracts','public','assets','docs','dist')
  const results:Issue[]=[]
  const paths=roots.flatMap(root=>statSync(root).isFile()?[root]:files(root))
  for(const file of paths)results.push(...scan(file,readFileSync(file,'utf8')))
  for(const e of results)console.error(e.file+':'+e.line+' '+e.reason)
  console.log('Checked',paths.length,'text files. Found',results.length,'writing issues.')
  if(results.length)process.exitCode=1
}
