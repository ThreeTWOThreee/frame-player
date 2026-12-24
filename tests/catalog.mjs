import fs from 'node:fs'
import {catalog} from '../catalog.js'
import {address,variants,episodeList,series} from '../media.js'
import raw from '../sources.json' with {type:'json'}
const dir='output/checks16'
fs.mkdirSync(dir,{recursive:true})

const errors=[]
const hunter=JSON.parse(fs.readFileSync('hunter.json'))
check(Object.keys(hunter).length===148 && new Set(Object.values(hunter)).size===148,'Hunter links')
for(let i=1;i<=148;i++)check(/^\d+$/.test(hunter[i]),'Hunter '+i)
const ids=new Map()
function check(condition,label){
  if(!condition)errors.push(label)
}
function unique(set,id,prefix){
  check(id!==undefined&&id!==null&&id!==''&&!set.has(id),prefix+': '+id)
  set.add(id)
}
function validateLink(link,name){
  try{
    const url=new URL(link)
    check(url.protocol==='https:' && !url.username&&!url.password,name)
  }catch{check(false,name)}
}
for(const file of ['library','classics','cinema','anime']){
  const rows=JSON.parse(fs.readFileSync(file+'.json'))
  const seen=new Set()
  for(const row of rows){
    unique(seen,row.id,file)
    check(row.title && row.year,file+' metadata '+row.id)
    if(row.href)check(/^\/[\w/.-]+\.html$/.test(row.href),file+' path '+row.id)
    if(row.external)validateLink(row.external,row.id)
    for(const art of [row.poster,row.wide,row.image].filter(Boolean)){
      if(art.startsWith('/art/'))check(fs.existsSync('public'+art),row.id+' poster')
      else if(!art.startsWith('/storage/'))validateLink(art,row.id+' image')
    }
    for(const ep of row.episodes||[]){
      for(const field of Object.keys(ep))check(['youtube','vk','rutube','name','number'].includes(field),'unsupported '+row.id+' '+field)
      if(ep.youtube)check(/^[\w-]{11}$/.test(ep.youtube),row.id+' youtube')
      if(ep.vk)validateLink(ep.vk,row.id+' vk')
      if(ep.rutube)validateLink(ep.rutube,row.id+' rutube')
    }
  }
}
for(const [id,src] of Object.entries(raw)){
  if(src.startsWith('http'))validateLink(src,id)
  else check(/^[\w-]{11}$/.test(src),'source '+id)
}
const all=new Set()
for(const item of catalog){
  unique(all,item.id,'catalog')
  ids.set(item.id,item)
  check(item.titleId && item.seasons[item.season-1]===item.id,'season '+item.id)
}
for(const group of series){
  group.ids.forEach((id,index)=>check(ids.get(id)?.animeId===group.releases[index] &&
    ids.get(id)?.titleId===group.ids[0] && ids.get(id)?.season===index+1,'franchise '+id))
}
check(ids.get('al-9313')?.titleId==='al-9313','movie 0')
for(const item of catalog){
  if(item.id.startsWith('av-')){
    check(item.episodes.length>0,item.id+' no episodes')
    for(const entry of item.episodes)check(/^\d+$/.test(entry.animeVost)&&entry.index===entry.number-1,item.id+' numbering')
  }
}
const inventory=[]
const runs=fs.existsSync(dir+'/runs.jsonl')?fs.readFileSync(dir+'/runs.jsonl','utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)):[]
function describe(item,episode,source,kind){
  const media=address(item,episode,source)
  const base={titleId:media.titleId,seasonId:item.id,index:episode,episodeId:source==='dynamic'?'release':media.episodeId,sourceId:source,kind:kind||media.kind}
  for(const platform of ['Chrome','Electron']){
    const run=runs.findLast(r=>r.platform===platform && r.id===item.id && r.episode===episode && r.source===source)
    const limited=platform==='Chrome'&&['rezka','start'].includes(source)
    inventory.push({...base,platform,result:run?.result||(source==='absent'?'источник отсутствует':'не проверено'),stage:run?.stage||'инвентаризация',
      at:run?.at||null,reason:run?.reason||(limited?'Только Windows':source==='dynamic'?'Список загружается по запросу':'Нет живой пробы')})
  }
}
let dynamic=0
let loaded=0
let episodeCount=0
for(const record of catalog){
  const item={...record}
  if(item.animeId){
    dynamic++
    const file=dir+'/episodes-'+item.animeId+'.json'
    if(!fs.existsSync(file)){
      describe(item,null,'dynamic','release')
      if(!item.animeVost)continue
    }else loaded++
    const detail=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{episodes:[]}
    item.episodes=episodeList(item,detail)
    const seen=new Set()
    for(const ep of detail.episodes){
      unique(seen,ep.number,'dynamic '+item.id)
      check(ep.valid,item.id+' invalid stream '+ep.number)
      if(!ep.streams.length && !item.animeVost?.[ep.number])describe(item,ep.index,'absent','episode')
    }
  }
  const episodes=item.episodes||[{}]
  if(item.animeId && raw[item.id])describe(item,0,'trailer:youtube','trailer')
  const seen=new Set()
  for(const [i,entry] of episodes.entries()){
    const n=entry.index??i
    unique(seen,n,'episode '+item.id)
    if(item.episodes)episodeCount++
    const options=variants(item,n)
    check(options.length>0,'missing route '+item.id+' '+n)
    const sources=new Set()
    for(const option of options){
      unique(sources,option.id,item.id+' '+n)
      if(['vk','animevost','direct','dash'].includes(option.type))validateLink(option.value,item.id+' '+n)
      describe(item,n,option.id)
    }
  }
}
const counts={}
for(const row of inventory.filter(r=>r.platform==='Chrome')){
  const type=row.sourceId.split(':')[0]
  counts[type]=(counts[type]||0)+1
}
const summary={counts,items:all.size,dynamic,loaded,episodeCount,variants:inventory.length/2,errors,
  platforms:Object.fromEntries(['Chrome','Electron'].map(platform=>{
    const counts={}
    for(const row of inventory.filter(r=>r.platform===platform))counts[row.result]=(counts[row.result]||0)+1
    return [platform,counts]
  }))}
fs.writeFileSync(dir+'/inventory.json',JSON.stringify(inventory,null,2))
fs.writeFileSync(dir+'/summary.json',JSON.stringify(summary,null,2))
console.log(JSON.stringify({...summary,errors:errors.slice(0,10),errorCount:errors.length}))
if(errors.length)process.exitCode=1
