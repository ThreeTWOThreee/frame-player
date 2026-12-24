import {useEffect,useState} from 'react'
import {episodeList} from '../media'

export function useRelease(item,attempt=0){
  const [detail,setDetail]=useState(null)
  useEffect(()=>{
    if(!item?.animeId)return
    const controller=new AbortController()
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(18000)])
    const finish=(release,error)=>{
      if(controller.signal.aborted)return
      const episodes=episodeList(item,release)
      setDetail({id:item.id,attempt,episodes,description:release?.description||item.description,
        unavailable:!episodes.length,releaseError:error})
    }
    fetch('/api/anime/'+item.animeId+(attempt?'?refresh=1':''),{signal,cache:'no-store'})
      .then(async response=>{
        if(!response.ok)throw Error('HTTP '+response.status)
        finish(await response.json())
      }).catch(e=>finish(null,e.name==='TimeoutError'?'Тайм-аут':e.message))
    return ()=>controller.abort()
  },[item?.animeId,item?.id,attempt])
  if(!item?.animeId)return item
  if(detail?.id!==item.id||detail?.attempt!==attempt)return {...item,loading:true}
  return {...item,...detail}
}
