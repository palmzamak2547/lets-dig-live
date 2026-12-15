import test from 'node:test'
import assert from 'node:assert/strict'
import { assertCopy, scan, separator } from '../scripts/writing.ts'
import { nameOf, firstWords, ORES, type DNA } from '../src/core/dna.ts'
import { LINES } from '../src/core/lines.ts'
import { wordList } from '../src/core/words.ts'

const points=[0xb7,0x2022,0x22c5,0x30fb,0x2027,0x2024,0x2219,0x25cf,0x25e6,0x2013,0x2014,47,124]
const sample=(mark:string)=>'ชั้น 12 '+mark+' Air 40%'
test('writing rejects literal, escaped and encoded separators with exact line numbers',()=>{
  for(const point of points){
    const hex=point.toString(16)
    for(const mark of [String.fromCodePoint(point),'&#'+point+';','&#x'+hex+';','\\u'+hex.padStart(4,'0'),
      '\\u{'+hex+'}','&amp;#'+point+';']){
      for(const [file,row] of [
        ['src/ui/copy.ts','const label='+JSON.stringify(sample(mark))],
        ['dist/index.html','<meta name="description" content="'+sample(mark)+'">'],
        ['lap.rendered',sample(mark)],
        ['docs/PLAY.md',sample(mark)],
        ['contracts/Hall.sol','string memory label = "'+sample(mark)+'";'],
      ]) assert.equal(scan(file,'ok\n'+row)[0]?.line,2,file+' code '+point)
    }
    assert.throws(()=>assertCopy('style.css','\nli + li::before{content:"\\'+hex+' "}'),/style\.css:2/)
  }
  for(const name of ['middot','CenterDot','bull','bullet','sdot','ndash','mdash','sol','vert','VerticalLine','verbar'])
    assert.ok(separator(sample('&'+name+';')),name)
})
test('ignore only dependency diagnostics in compiled wallet chunks',()=>{
  const label='const reason="OS'+String.fromCharCode(47)+'2"'
  const file=['dist-public','assets','kub-mobile.1111111111111111.js'].join(String.fromCharCode(47))
  assert.deepEqual(scan(file,label),[])
  assert.equal(scan('src/ui/duet.ts',label).length,1)
  assert.equal(scan(file,label.replace('OS','Oxygen')).length,1)
})
test('writing distinguishes prose, metadata and CSS from syntax',()=>{
  for(const mark of [47,124].map(n=>String.fromCharCode(n))){
    for(const value of ['ชื่อ'+mark+'คำโปรย','Depth '+mark+' Air','A'+mark+'B'])
      assert.throws(()=>assertCopy('copy.rendered',value))
    assert.throws(()=>assertCopy('src/more.ts','rows.join("'+mark+'")'))
    assert.throws(()=>assertCopy('out.js','name+"'+mark+'"+subtitle'))
  }
  assert.throws(()=>assertCopy('title.rendered',sample('.')))
  assert.throws(()=>assertCopy('menu.css','li {list-style:disc}'))
  assert.throws(()=>assertCopy('menu.css','li + li::before {content:""; width:4px; height:4px; border-radius:50%}'))
  assert.throws(()=>assertCopy('menu.css','li { display: inline list-item }'))
  assert.doesNotThrow(()=>assertCopy('copy.rendered','Air 12.4%. Wait…\nReady...'))
  const bar=String.fromCharCode(124)
  const rows=['Depth,Air','---,---','12,40%'].map(row=>bar+row.split(',').join(bar)+bar)
  assert.doesNotThrow(()=>assertCopy('help.md',rows.join('\n')))
  assert.doesNotThrow(()=>assertCopy('math.ts','const half = total '+String.fromCharCode(47)+' 2, size = a '+bar+bar+' b'))
  assert.doesNotThrow(()=>assertCopy('index.html','<a href="https://example.org/a/b">Help</a>'))
})
test('localized lists read naturally for one, two and three items',()=>{
  assert.equal(wordList(['C4'],'th'),'C4')
  assert.equal(wordList(['C4','E4'],'en'),'C4 and E4')
  assert.equal(wordList(['C4','E4','G4'],'en'),'C4, E4, and G4')
  assert.equal(wordList(['แก้ว','ทอง','มุก'],'th'),'แก้ว ทอง และมุก')
})

test('both languages, first words and all new pick name combinations remain clean',()=>{
  const values = Object.values(LINES).flatMap(line=>[line.th,line.en])
  for(let i=0;i<ORES.length;i++){
    const dna:DNA={version:2,form:0,grade:4,alloy:ORES.map((_,j)=>i===j?16:0),seed:42}
    for(let roll=0;roll<32;roll++){
      const name=nameOf(dna,roll)
      values.push(name.en,name.th)
    }
    const spoken=firstWords(dna)
    values.push(spoken.en,spoken.th)
  }
  assertCopy('src/core/dna.ts.generated.rendered',values.join('\n'))
})
