import fs from 'node:fs/promises'
import {catalog,normalize} from '../catalog.js'
const key=row=>[row.type,row.year,normalize(row.title)].join(':')
const known=new Set(catalog.map(key))
const rows=new Map()
const root='https://animevost.org'
const candidates=[]
let blocked=false
async function get(url){
  if(blocked)return ''
  await new Promise(resolve=>setTimeout(resolve,450))
  const response=await fetch(url,{signal:AbortSignal.timeout(12500)})
  if([403,429].includes(response.status))blocked=true
  if(!response.ok)throw Error('HTTP '+response.status)
  return response.text()
}
for(const type of ['polnometrazhnyy-film','tv']){
  for(const page of type==='tv'?[100,105,110,115,120,125,130,135,140,145,150,155,160,165,170,175,180,185,190,195]:Array.from({length:24},(_,i)=>i+1)){
    if(blocked)break
    const html=await get(root+'/tip/'+type+'/page/'+page+'/').catch(()=>'')
    for(const chunk of html.split('class="shortstoryHead"').slice(1)){
      const anchor=chunk.match(/<h2>\s*<a href="(https:\/\/animevost\.org\/tip\/[^"]+?\/(\d+)-[^"]+\.html)">([^<]+)<\/a>/)
      const path=chunk.match(/<img class="imgRadius" src="(\/uploads\/[^"]+)"/)?.[1]
      const year=Number(chunk.match(/Год выхода: <\/strong>(\d{4})/)?.[1])
      const genre=chunk.match(/Жанр: <\/strong>([^,<]+)/)?.[1]
      if(!year||!path||!genre||!anchor)continue
      const [title,english]=anchor[3].split(' [')[0].split(' / ')
      if(!title||/сезон|OVA|эпизод|часть \d/i.test(title))continue
      const record={id:'av-'+anchor[2],title:title.trim(),english,year,genre:genre[0].toUpperCase()+genre.slice(1),type:'Аниме',provider:'AnimeVost',poster:root+path,wide:root+path}
      if(known.has(key(record)))continue
      known.add(key(record))
      candidates.push({url:anchor[1],record})
    }
  }
}
console.log('candidates',candidates.length)
const queue=candidates.filter(x=>x.url.includes('/tip/tv/')).concat(candidates.filter(x=>!x.url.includes('/tip/tv/'))).slice(0,220)
async function worker(){
 while(queue.length && !blocked){
   const {url,record}=queue.shift()
   const html=await get(url).catch(()=>'')
   const list=html.match(/\bdata\s*=\s*(\{[^;]*\});/)?.[1]?.replace(/,\s*}$/, '}')
   if(!list)continue
   let json
   try{json=JSON.parse(list)}catch{continue}
   const episodes=[]
   for(const [name,value] of Object.entries(json)){
     const n=Number(name.match(/^(\d+)\s*серия/i)?.[1]||0)
     if(!/^\d+$/.test(value)||(!n && Object.keys(json).length>1))continue
     const number=n||1
     episodes.push({number,index:number-1,animeVost:String(value)})
   }
   if(!episodes.length||new Set(episodes.map(e=>e.number)).size!==episodes.length)continue
   rows.set(record.id,{...record,episodes:episodes.sort((a,b)=>a.number-b.number)})
 }
}
await Promise.all([worker(),worker()])
console.log('episodes found for',rows.size)
if(!blocked && rows.size)await fs.writeFile('output/candidates16.json',JSON.stringify([...rows.values()],null,2))
