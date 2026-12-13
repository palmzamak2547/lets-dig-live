import { defineConfig } from 'vite'

export default defineConfig({
  envDir: false,
  build: {
    target:'es2022', assetsInlineLimit:2048, chunkSizeWarningLimit:960,
    rolldownOptions:{output:{ codeSplitting:{ groups:[
      {name:'renderer',test:/node_modules[\\/]three[\\/]/},
      {name:'guest-key',test:/node_modules[\\/](viem|@noble|@scure|ox|abitype)[\\/]/},
    ]} } },
  },
  server:{host:'127.0.0.1',fs:{strict:true,deny:['.env','.env.*','**/.git/**','**/work/**','**/server/**','**/.local/**','**/outputs/**','**/*.pem']}},
})
