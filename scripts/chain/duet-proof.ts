import {duetAddress,duetProof,validHash} from '../../src/chain/duet.ts'
import {mainKey,mainTarget,verifyMain} from '../../src/chain/main-song.ts'
import {mainSong} from '../../server/chain/mainnet.ts'

const [tx,key='k37888936-s481659466-u']=process.argv.slice(2)
if(!validHash(tx)||!mainTarget(key)||key==='mainnet')throw Error('Pass a game transaction hash and a pinned song key')
const song=await verifyMain(await mainSong(key),key)
if(!song||song.slotSource==='reference')throw Error('Unable to independently reproduce the requested song')
const proof=await duetProof(tx,song)
console.log('KUB Mainnet 96',duetAddress)
console.log('Miner',proof.miner,'First',proof.first,'Players',String(proof.count))
console.log('https://kubscan.com/tx/'+proof.tx)
console.log('https://lets-dig.palmzamak2547.workers.dev/?song='+mainKey(song)+'&duet='+proof.tx+'&lang=th')
