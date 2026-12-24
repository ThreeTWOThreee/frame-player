import {publishIndex} from './publish-index.mjs'

const host='https://aniliberty.top'
const entries=new Map()
for(let page=1,totalPages=1; page<=totalPages; page++){
  const url=host+'/api/v1/anime/catalog/releases?limit=50&page='+page
  const response=await fetch(url,{signal:AbortSignal.timeout(18000)})
  if(!response.ok) throw Error('AniLibria '+response.status)
  const {data,meta}=await response.json()
  if(meta.pagination.current_page!==page || !data.length)throw Error('Incomplete page')
  totalPages=meta.pagination.total_pages
  for(const entry of data){
    if(entry.is_blocked_by_geo || entry.is_blocked_by_copyrights) continue
    const {id,alias,name,year,poster,genres,episodes_total:count}=entry
    const path=poster?.optimized?.preview||poster?.src
    if(!name?.main || !path || !alias) continue
    entries.set(id,{
      id:'al-'+id,title:name.main,english:name.english||'',year,genre:genres?.[0]?.name||'Аниме',
      image:path,alias,episodeCount:count||0
    })
  }
  await new Promise(resolve=>setTimeout(resolve,220))
}
const index=[...entries.values()]
index.sort((a,b)=>Number(b.id==='al-432')-Number(a.id==='al-432'))
if(!entries.has(432) || entries.size<500) throw Error('Incomplete index')
await publishIndex('anime',index)
console.log('Releases',entries.size,index[0])
