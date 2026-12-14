import { resolve } from 'node:path'
import { defineConfig, normalizePath } from 'vite'

// Vite checks full disk paths. A parent named work or server must not
// prevent someone from running a checkout inside it.
const excluded=['work','server','scripts','outputs','tests','contracts','.local','.git']
const privateFolders=excluded.map(dir=>normalizePath(resolve(dir)).replace(/[()[\]{}!+*?@]/g,'\\$&')+'/**')

export default defineConfig({
  envDir: false,
  build: {
    target:'es2022', assetsInlineLimit:2048, chunkSizeWarningLimit:960,
    rolldownOptions:{input:{index:resolve('index.html'),turntable:resolve('turntable.html')},output:{ codeSplitting:{ groups:[
      {name:'renderer',test:/node_modules[\\/]three[\\/]/},
      {name:'guest-key',test:/node_modules[\\/](viem|@noble|@scure|ox|abitype)[\\/]/},
    ]} } },
  },
  server:{host:'127.0.0.1',fs:{strict:true,deny:['.env','.env.*','*.pem','*.crt','**/.git/**',...privateFolders]}},
})
