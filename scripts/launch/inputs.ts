import { files,signatures } from '../fast/selection.ts'

export function revision(){
  const roots=['src','public','server','scripts','tests','assets','contracts','docs']
  return signatures()(['package.json','package-lock.json','tsconfig.json','eslint.config.js','vite.config.ts',
    'index.html','turntable.html','AGENTS.md','PITCH.md','CREDITS.md','README.md','CONTRIBUTING.md','DEPLOY.md',
    ...roots.flatMap(dir=>files(dir+'/**/*.*'))])
}
