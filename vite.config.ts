import { strikePack } from './scripts/strike-pack.ts'
import { publicAssets } from './scripts/release/vite.ts'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, normalizePath } from 'vite'

// Vite checks full disk paths. A parent named work or server must not
// prevent someone from running a checkout inside it.
const excluded=['work','server','scripts','outputs','tests','contracts','.local','.git']
const privateFolders=excluded.map(dir=>normalizePath(resolve(dir)).replace(/[()[\]{}!+*?@]/g,'\\$&')+'/**')

export default defineConfig(({mode})=>({
  define:{__PUBLIC_GAME__:JSON.stringify(mode==='public'),__COLD_HIT__:JSON.stringify(strikePack())},
  plugins:[publicAssets(),{
    name:'dependency-copy',
    renderChunk(code){
      // LiveKit ships this diagnostic in the optional voice bundle.
      const retry=' '+String.fromCodePoint(8211)+' Retrying'
      if(code.includes('Initial connection failed:') && code.includes(retry))
        code=code.replaceAll(retry,'. Retrying')
      return code.replace(/THREE\.GLTFLoader: Missing min\/max properties/g,'THREE.GLTFLoader: Missing minimum and maximum properties')
        .replace(/RPC data stream malformed:.{0,400}? not set\./g, message =>
          message.replace(/ \/ (?=[^/]+$)/,', and ').replace(/ \/ /g,', '))
        .replace(/ABI encoding params\/values length mismatch\./g,'ABI encoding parameter count differs from value count.')
        .replace(/invalid length\/literal/,'invalid length or literal')
    },
  },{
    name:'lets-dig-mark',
    // Chrome may re-request the favicon when the title changes language.
    transformIndexHtml(html){
      const icon=readFileSync(new URL('./public/mark.svg',import.meta.url)).toString('base64')
      return html.replace('href="/mark.svg"','href="data:image/svg+xml;base64,'+icon+'"')
    },
  }],
  // Loading the optional receipt checker after a win must not reload a dev round.
  optimizeDeps:{include:['viem']},
  envDir: false,
  build: {
    outDir:mode==='public'?'dist-public':'dist',
    target:'es2022', assetsInlineLimit:2048, chunkSizeWarningLimit:960,
    rolldownOptions:{input:mode==='public'?resolve('index.html'):{index:resolve('index.html'),turntable:resolve('turntable.html')},output:{ codeSplitting:{ groups:[
      {name:'renderer',test:/node_modules[\\/]three[\\/]/},
      {name:'guest-key',test:/node_modules[\\/](viem|@noble|@scure|ox|abitype)[\\/]/},
    ]} } },
  },
  server:{
    host:'127.0.0.1',
    watch:{ignored:[...privateFolders,'**/dist/**','**/dist-public/**']},
    fs:{strict:true,deny:['.env','.env.*','*.pem','*.crt','**/.git/**',...privateFolders]},
  },
}))
