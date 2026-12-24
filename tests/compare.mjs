import {_electron} from 'playwright-core'
import {dataDir,click,back,details} from './helpers.mjs'
import {catalog} from '../catalog.js'
import {variants} from '../media.js'
import fs from 'node:fs'
import path from 'node:path'

const version=process.argv.includes('--before')?'1.5.0':'1.6.0'
const out='output/acceptance/'+(version==='1.5.0'?'before':'after')
fs.mkdirSync(out,{recursive:true})
const root=dataDir()
const plan=['sintel','bbb','mf-solyaris','mf-stalker','mf-ivan-vasilevich-menyaet-professiyu','mf-bolshaya-peremena','mf-vechnyy-zov','mf-adyutant-ego-prevoskhoditelstva','mf-anna-karenina-chetyryekhseriynyy-film','mf-teni-ischezayut-v-polden','frieren','al-8789','al-10294','al-432','cyber']
const groups={}
for(const item of catalog){
  const key=item.titleId||item.id
  const group=groups[key]??={type:item.type,full:false,multiple:false,episodes:0,options:0}
  const indices=item.animeId?[]:item.episodes?.map((e,i)=>i)||[0]
  if(item.animeId){
    group.full=true
    group.episodes+=item.episodeCount||0
    group.options+=item.episodeCount||0
    if(item.animeVost){group.multiple=true;group.options+=Object.keys(item.animeVost).length}
  }
  for(const i of indices){
    const choices=variants(item,i).filter(o=>!['search','rezka'].includes(o.type))
    if(item.trailer||!choices.length)continue
    group.full=true
    group.episodes++
    group.options+=choices.length
    if(choices.length>1)group.multiple=true
  }
}
const counts=Object.fromEntries(['Фильмы','Сериалы','Аниме'].map(type=>{
  const list=Object.values(groups).filter(x=>x.type===type)
  return [type,{unique:list.length,full:list.filter(x=>x.full).length,multiple:list.filter(x=>x.multiple).length,
    episodes:list.reduce((s,x)=>s+x.episodes,0),options:list.reduce((s,x)=>s+x.options,0)}]
}))
fs.writeFileSync(out+'/counts.json',JSON.stringify(counts,null,2))
console.log(counts)
const app=await _electron.launch({executablePath:path.resolve('release/'+version+'-test/win-unpacked/Frame.exe'),args:['--user-data-dir='+path.join(root,'user')],env:{...process.env,PORT:'0',FRAME_DATA:path.join(root,'db')}})
const p=await app.firstWindow()
p.setDefaultTimeout(10500)
async function stats(){
  for(const frame of p.frames()){
    try{
      const data=await frame.evaluate(()=>{
        const v=document.querySelector('video')
        return v&&{time:v.currentTime,frames:v.getVideoPlaybackQuality().totalVideoFrames,width:v.videoWidth,height:v.videoHeight}
      })
      if(data?.width)return data
    }catch{}
  }
}
try{
 const sample=process.argv.includes('--extra')?['spring-blender','tm-775','elephants-dream','rz-1404','kitchen-2','masha-2009','av-2585','al-10085','al-9470']:plan
 for(const id of sample){
   const item=catalog.find(i=>i.id===id)
   if(!item)continue
   const row={version,id,type:item.type,at:new Date().toISOString()}
   try{
     await details(p,item.title)
     if(item.seasons?.length>1)await p.locator('dialog select[aria-label="Сезон"]').selectOption(item.id)
     if(item.animeId)await p.locator('.detailsDialog .actions').waitFor({timeout:20000})
     if(item.episodes?.length>1||item.animeId)await click(p,'Серия 3')
     else await p.locator('.detailsDialog .primary').click()
     let last
     for(let i=0;i<32;i++){
       await p.waitForTimeout(740)
       if(await p.locator('.player .error').count()){row.error=(await p.locator('.error p').first().innerText()).slice(0,90);break}
       const stat=await stats()
       if(last&&stat&&stat.frames>last.frames&&stat.time>last.time+0.15){
         row.samples=[last,stat]
         row.videoId=p.frames().map(f=>f.url().match(/youtube.com\/embed\/([\w-]+)/)?.[1]).find(Boolean)
         row.source=await p.locator('.player').first().getAttribute('data-source')
         if(i>=6)break
       }
       last=stat
     }
   }catch(e){row.error=e.name}
   console.log(id,row.samples?.at(-1)?.height||'n/a')
   fs.appendFileSync(out+'/sample.jsonl',JSON.stringify(row)+'\n')
   if(await p.locator('.player').count())await back(p).catch(()=>{})
   if(await p.locator('dialog,.player').count())await p.reload()
 }
}finally{await app.close()}
