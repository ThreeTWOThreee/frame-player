import fs from 'node:fs'
import {server} from './helpers.mjs'
import {catalog} from '../catalog.js'
import {indexOfNumber} from '../media.js'

const folder='output/checks16'
fs.mkdirSync(folder,{recursive:true})
const limit=Number(process.argv.find(arg=>arg.startsWith('--limit='))?.slice(8)||10)
const selected=process.argv.find(arg=>arg.startsWith('--ids='))?.slice(6).split(',')
const service=await server()
let count=0
try{
  for(const entry of catalog){
    if(!entry.animeId || selected&&!selected.includes(entry.id))continue
    const filename=folder+'/episodes-'+entry.animeId+'.json'
    if(!process.argv.includes('--refresh')&&fs.existsSync(filename))continue
    if(count>=limit)break
    count++
    const record={id:entry.id,stage:'список',at:new Date().toISOString()}
    let stop=false
    try{
      const response=await fetch(service.base+'/api/anime/'+entry.animeId,{signal:AbortSignal.timeout(18000)})
      record.status=response.status
      stop=response.status===429 || response.status===403
      if(response.ok){
        const {episodes}=await response.json()
        const rows=episodes.map(e=>({number:e.number,index:indexOfNumber(e.number),
          valid:e.streams.every(s=>[480,720,1080].includes(s.height)&&s.url.startsWith('https://')),
          streams:e.streams.map(s=>({height:s.height}))}))
        record.count=rows.length
        fs.writeFileSync(filename,JSON.stringify({episodes:rows}))
      }
    }catch{record.status='тайм-аут'}
    console.log(record.id,record.status,record.count)
    fs.appendFileSync(folder+'/lists.jsonl',JSON.stringify(record)+'\n')
    if(stop)break
    await new Promise(resolve=>setTimeout(resolve,700))
  }
}finally{await service.close()}
