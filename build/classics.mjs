import {publishIndex} from './publish-index.mjs'
const movies=new Map()
let complete=true
const pages=Array.from({length:105},(_,i)=>i+1)
async function readPages(){
  while(pages.length){
    const page=pages.shift()
    try{
      const response=await fetch('https://www.themoviedb.org/movie/top-rated?language=ru-RU&page='+page,{signal:AbortSignal.timeout(14000)})
      if(!response.ok){complete=false;break}
      const html=await response.text()
      if(!html.includes('href="/movie/'))complete=false
      for(const row of html.split('href="/movie/').slice(1)){
        const id=row.match(/^(\d+)-/)?.[1]
        const cover=row.match(/<img src="(https:\/\/media\.themoviedb\.org\/t\/p\/w220_and_h330_face\/[^"]+)" alt="([^"]+)"/)
        if(!cover||!id) continue
        const title=cover[2].replaceAll('&amp;','&').replaceAll('&#39;',"'").replaceAll('&quot;','"')
        const date=html.slice(html.indexOf('href="/movie/'+id+'-'),html.indexOf('href="/movie/'+id+'-')+5600)
        const year=Number(date.match(/class="release_date[^"]*">[^<]*?(\d{4})</)?.[1])
        if(!year || year>new Date().getFullYear()) continue
        movies.set(id,{id:'tm-'+id,title,year,poster:cover[1]})
      }
    }catch(error){complete=false;console.warn(page,error.message)}
    await new Promise(resolve=>setTimeout(resolve,480))
  }
}
await Promise.all([readPages(),readPages()])
await publishIndex('classics',[...movies.values()],{complete:complete&&!pages.length})
console.log('Titles',movies.size,[278,238,550].map(id=>movies.get(String(id))?.title))
