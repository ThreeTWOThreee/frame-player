import {randomUUID} from 'node:crypto'
import {normalize} from './catalog.js'

const code=/^[a-f0-9]{32}$/
const sessions=new Map()
const playlistLifetime=6*60*60*1000

async function request(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(12000),redirect:'error'})
  if(!response.ok) throw Object.assign(Error('Видео недоступно'),{status:response.status})
  return response
}

function register(session,link,base){
  const url=new URL(link,base)
  if(url.port||url.username||url.password||url.protocol!=='https:' || !/(^|\.)(rtbcdn\.ru|rutube\.ru)$/.test(url.hostname)) throw Error('Недоступная дорожка')
  if(!session.links.has(url.href)){
    const index=session.urls.push(url.href)-1
    session.links.set(url.href,index)
  }
  return '/api/stream/'+session.key+'/'+session.links.get(url.href)
}

function writePlaylist(res,session,base,content){
  if(!content.startsWith('#EXTM3U')) throw Error('Ошибка плейлиста')
  const text=content.split(/\r?\n/).map(line=>{
    if(!line) return ''
    if(line.startsWith('#')) return line.replace(/URI="([^"]+)"/g,(_,uri)=>'URI="'+register(session,uri,base)+'"')
    return register(session,line.trim(),base)
  }).join('\n')
  res.set('Cache-Control','no-store').type('application/vnd.apple.mpegurl').send(text)
}

export function matchResult(entry,context){
  const {title,year,episode,season,part}=context
  const name=String(entry.title||'')
  const digits='(\\d+(?:[.,]\\d+)?)'
  function number(prefix,suffix){
    const combined=name.match(/сезон\s*(\d+)\s*[,·:/ -]*[сc]ери[яию]\s*(\d+(?:[.,]\d+)?)/i)
    if(combined && suffix!=='часть')return Number(combined[suffix==='сезон'?1:2].replace(',','.'))
    const hits=name.match(new RegExp('(?:^|[^\\d])'+digits+'\\s*(?:'+prefix+')|(?:'+suffix+')\\s*'+digits,'i'))
    return hits?Number((hits[1]||hits[2]).replace(',','.')):undefined
  }
  const short=name.match(/s(\d+)\s*e(\d+(?:\.\d+)?)/i)
  const sn=short?Number(short[1]):number('сезон','сезон')
  const ep=short?Number(short[2]):number('[сc]ери[яию]|эпизод','[сc]ери[яию]|эпизод')
  const pt=number('часть','часть')
  const foundYear=name.match(/(?:^|\D)((?:19|20)\d{2})(?:\D|$)/)?.[1]
  if(year && foundYear && String(year)!==foundYear)return
  if(episode!=null && ep!==Number(episode))return
  if(season!=null && (sn??1)!==Number(season))return
  if(part!=null && pt!==Number(part))return
  if(episode==null && ep!=null || part==null && pt!=null && !normalize(title).includes('часть'))return
  if(!(' '+normalize(name)+' ').includes(' '+normalize(title)+' '))return
  if(!code.test(entry.id)||entry.is_paid||entry.is_livestream||entry.is_hidden||entry.is_audio)return
  if(['89f3a50be8a3486caa0c733a37ad4131','e4b16883138f102543030f3299ef2265'].includes(entry.id))return
  if(!Number.isFinite(entry.duration)||entry.duration<(episode!=null?30:part!=null?180:1200))return
  if(/обзор|трейлер|саундтрек|рецензи|пересказ|реакци|разбор|прохожден|музыка|подкаст|история создания|смотрит фильм|нарезка|деконструкци|кратко|как снимали|гитаре|анализ|объяснение|теория|аудиокнига|рекап|teaser|trailer|review|soundtrack|о фильме|обсуждени|про фильм|слив|разбираем|как создавали|лучшие моменты|факты о|реклам|анонс|промо|тизер|все серии/i.test(name))return
  if(/taplink|t\.me\/|телеграм|казино|смотреть тут/i.test(entry.description||'')||/TGK|ТОП 5 Симок|Тарифы/i.test(entry.author?.name||''))return
  return {id:entry.id,title:name,year:foundYear,episode:ep,season:sn,part:pt,duration:entry.duration,author:entry.author?.name}
}

async function findVideos(context,withYear){
  const url=new URL('https://rutube.ru/pangolin/api/web/v1/search/combined/video_playlist')
  url.searchParams.set('client','web')
  url.searchParams.set('page','1')
  const {year,episode,season,part}=context
  const terms=[context.text||context.title,withYear?year:null,season?season+' сезон':null,
    episode!=null?episode+' серия':null,part!=null?part+' часть':null]
  url.searchParams.set('query',terms.filter(Boolean).join(' '))
  const response=await request(url)
  const {results=[]}=await response.json()
  return results.map(entry=>matchResult(entry,context)).filter(Boolean).slice(0,8)
}

export function mountRutube(app){
  app.get('/api/rutube/search',async(req,res)=>{
    const title=String(req.query.title||'').trim().slice(0,120)
    if(!title)return res.json([])
    try{
      const opt=key=>/^\d{1,4}(?:\.\d+)?$/.test(req.query[key])?req.query[key]:undefined
      const context={title,text:String(req.query.text||'').slice(0,120),year:opt('year'),
        season:opt('season'),episode:opt('episode'),part:opt('part')}
      const list=await findVideos(context,true)
      res.json(list.length||!context.year?list:await findVideos(context,false))
    }catch(error){res.sendStatus(error.status||503)}
  })

  app.get('/api/rutube/:id/master.m3u8',async(req,res)=>{
    const id=req.params.id
    if(!code.test(id)) return res.sendStatus(400)
    try{
      const options=await request('https://rutube.ru/api/play/options/'+id+'/?format=json')
      const data=await options.json()
      if(data.acl_access?.allowed===false)return res.sendStatus(403)
      const master=data.video_balancer?.m3u8
      if(!master || data.acl_access===false) return res.sendStatus(404)
      const session={key:randomUUID(),urls:[],links:new Map(),created:Date.now()}
      register(session,master,master)
      const response=await request(master)
      const content=await response.text()
      for(const [key,value] of sessions) {
        if(Date.now()-value.created>playlistLifetime || sessions.size>=64) sessions.delete(key)
      }
      sessions.set(session.key,session)
      writePlaylist(res,session,master,content)
    }catch(error){res.sendStatus(error.status||502)}
  })

  app.get('/api/stream/:key/:part',async(req,res)=>{
    const session=sessions.get(req.params.key)
    const url=session?.urls[Number(req.params.part)]
    if(!session||Date.now()-session.created>playlistLifetime)return res.sendStatus(410)
    if(!url)return res.sendStatus(404)
    try{
      const source=await request(url)
      const type=source.headers.get('content-type')||'application/octet-stream'
      if(/mpegurl/i.test(type)||new URL(url).pathname.endsWith('.m3u8')){
        return writePlaylist(res,session,url,await source.text())
      }
      if(/html|javascript|xml|json/i.test(type)) return res.sendStatus(415)
      res.set('Content-Type','application/octet-stream')
      res.set('X-Content-Type-Options','nosniff')
      res.send(Buffer.from(await source.arrayBuffer()))
    }catch(error){if(!res.headersSent)res.sendStatus(error.status||502)}
  })
}
