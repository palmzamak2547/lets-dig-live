import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

type Row = { version:string; integrity?:string }
const lock:Record<string,Row> = JSON.parse(readFileSync('package-lock.json','utf8')).packages
const direct = JSON.parse(readFileSync('package.json','utf8'))

test('a clean install uses the same direct versions and integrity hashes', () => {
  for(const group of [direct.dependencies,direct.devDependencies,direct.optionalDependencies]){
    for(const [name,version] of Object.entries(group)){
      assert.equal(lock['node_modules/'+name].version,version,name)
    }
  }
  for(const [path,pkg] of Object.entries(lock)){
    if(path)assert.match(pkg.integrity??'',/^sha(?:256|384|512)-[A-Za-z0-9+/]+=*$/,path)
  }
})

test('the Paris toolchain excludes affected Bytes and temporary-file versions', () => {
  // GHSA-9rcw-c2f9-2j55, GHSA-ph9p-34f9-6g65 and GHSA-7c78-jf6q-g5cm.
  // Inspect nested copies as well. solc 0.8.28 declares a much older tmp.
  const affected=Object.entries(lock).filter(([path,pkg])=>{
    if(path.endsWith('node_modules/@openzeppelin/contracts'))return /^5\.[23]\./.test(pkg.version)
    return path.endsWith('node_modules/tmp')&&/^0\.(?:[01]\.|2\.[0-6](?:$|-))/.test(pkg.version)
  }).map(([path,pkg])=>path+'@'+pkg.version)
  assert.deepEqual(affected,[])
})
