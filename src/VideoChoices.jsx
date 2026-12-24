import React,{useEffect,useState} from 'react'
import {FileVideo, Play, RotateCcw, Search} from 'lucide-react'
import {useFrame} from './ui'
import {episodic,isPart,numberOf} from '../media'

const cache=new Map()
export async function lookupVideos(request,signal,force=false){
  const url='/api/rutube/search?'+new URLSearchParams(request)
  const saved=cache.get(url)
  if(!force && saved?.expires>Date.now())return saved.list
  cache.delete(url)
  const response=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(18000)])})
  if(!response.ok)throw Error('HTTP '+response.status)
  const list=await response.json()
  if(cache.size>=80)cache.delete(cache.keys().next().value)
  cache.set(url,{list,expires:Date.now()+45000})
  return list
}

export function VideoChoices({item,stop,episode=0,choose}){
  const {play,open}=useFrame()
  const [query,edit]=useState(item.title)
  const [request,submit]=useState(null)
  const [results,setResults]=useState(null)
  const [failed,setFailed]=useState('')
  const number=episode==='legacy'?null:numberOf(episode)
  const context={title:item.title,year:item.year||''}
  if(number!=null&&episodic(item)){
    if(isPart(item))context.part=number
    else Object.assign(context,{season:item.season||1,episode:number})
  }
  const label=context.part!=null?'Часть '+number:context.episode!=null?'Сезон '+context.season+' · Серия '+number:''
  useEffect(()=>{
    const controller=new AbortController()
    setResults(null)
    setFailed('')
    lookupVideos({...context,text:request?.text||''},controller.signal,!!request)
      .then(list=>{if(!controller.signal.aborted)setResults(list)})
      .catch(error=>{if(!controller.signal.aborted)setFailed(error.message)})
    return ()=>controller.abort()
  },[request,item.id,episode])
  function show(id){
    if(choose)return choose(id)
    if(stop)stop()
    play(item,false,episode,id)
  }
  return <section className="videoChoices">
    {!stop && item.rezkaId && !episodic(item) && window.frameWindow?.online &&
      <button className="glass" onClick={()=>show('rezka')}><Play size={16}/>HDRezka</button>}
    {label && <small>{label}</small>}
    <form onSubmit={e=>{e.preventDefault();if(query.trim())submit({text:query.trim()})}}>
      <input value={query} onChange={e=>edit(e.target.value)} aria-label="Поиск видео на Rutube"/>
      <button disabled={!query.trim()} title="Найти на Rutube">{failed?<RotateCcw size={16}/>:<Search size={16}/>}Rutube</button>
    </form>
    {failed?<small>Сервис поиска недоступен · {failed}</small>:!results?<small>Поиск записей…</small>:results.length?
      <div className="sourceResults">{results.map(video=>
        <button key={video.id} onClick={()=>show('rutube:'+video.id)}>
          <Play size={17} fill="currentColor"/>
          <span>{video.title}<small>{[video.year,label,video.author,Math.ceil(video.duration/60)+' мин'].filter(Boolean).join(' · ')}</small></span>
        </button>
      )}</div>:<small>Подходящих записей на Rutube нет</small>}
    {stop && !item.ext && <button className="plain" onClick={()=>{stop();open('upload',item,episode)}}><FileVideo size={18}/>Добавить свой файл</button>}
  </section>
}
