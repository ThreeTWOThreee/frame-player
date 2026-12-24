import {publishIndex} from './publish-index.mjs'
const records=new Map()
let complete=true
const sections=[['series',110],['films',130],['cartoons',24],['series',22,false],['films',22,false]]
const links=['https://hdrezka.ag/search/?do=search&subaction=search&q='+encodeURIComponent('Айда!')]
for(const [category,pages,best=true] of sections){
  for(let page=1;page<=pages;page++){
    links.push('https://hdrezka.ag/'+category+(best?'/best':'')+'/page/'+page+'/')
  }
}
async function worker(){
  while(links.length){
    const url=links.shift()
    try{
      const response=await fetch(url,{signal:AbortSignal.timeout(10500)})
      if(response.status===429 || response.status===403) break
      if(!response.ok){complete=false;continue}
      const html=await response.text()
      if(!html.includes('class="b-content__inline_item"'))complete=false
      for(const row of html.split('class="b-content__inline_item"').slice(1)){
        const content=row.split('class="b-content__inline_item-link"')[1]
        const id=row.match(/data-id="(\d+)"/)?.[1]
        const href=row.match(/data-url="https:\/\/[^/]+(\/[\w/-]+\.html)"/)?.[1]
        const poster=row.match(/<img src="(https:\/\/static\.hdrezka\.[a-z]+\/i\/[^"]+)"/)?.[1]
        const detail=content?.match(/<a [^>]+>([^<]+)<\/a>\s*<div>(\d{4})([^<]*)/)
        if(!detail||!id||!poster||!href) continue
        const title=detail[1].replaceAll('&amp;','&').replaceAll('&quot;','"')
        const genre=detail[3].split(',').at(-1).trim()
        const key='rz-'+id
        records.set(key,{id:key,title,year:Number(detail[2]),type:href.startsWith('/series/')?'Сериалы':'Фильмы',genre,poster,href})
      }
    }catch(error){complete=false;console.warn(url,error.message)}
    if(links.length%50===0) console.log(links.length,'pages left',records.size,'records')
    await new Promise(resolve=>setTimeout(resolve,410))
  }
}
await Promise.all([worker(),worker(),worker()])
const titles=[...records.values()]
console.log('Final',titles.length,'series',titles.filter(x=>x.type==='Сериалы').length,titles.find(x=>x.id==='rz-93689'))
await publishIndex('cinema',titles,{complete:complete&&!links.length})
