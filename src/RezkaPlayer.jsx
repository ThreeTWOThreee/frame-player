import {editionKey} from '../media'
import React,{useEffect,useRef,useState} from 'react'
import {ArrowLeft, Maximize,Minimize,Pause,Play,RotateCcw,Volume2,VolumeX} from 'lucide-react'
import {Icon,useFrame} from './ui'
import {VideoChoices} from './VideoChoices'

function timeLabel(seconds=0){
  return new Date(Math.max(0,seconds)*1000).toISOString().slice(11,19)
}

export function RezkaPlayer({item,episode,stop,selector,openDetails,collapse}){
  const {socket,state,mini}=useFrame()
  const [attempt,retry]=useState(0)
  const [error,setError]=useState('')
  const [status,setStatus]=useState(null)
  const [full,setFull]=useState(false)
  const api=window.frameWindow
  const key=useRef('')
  const send=(action,value)=>api.online(key.current,action,value)
  useEffect(()=>{
    function escape(event){if(event.code==='Space' && !event.repeat && status && event.target.tagName!=='INPUT'){event.preventDefault();send(status.paused?'play':'pause')}}
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[status])
  useEffect(()=>{
    if(!api?.online) {
      setError('HDRezka доступна в приложении Frame для Windows')
      return
    }
    const token=key.current=crypto.randomUUID()
    const unsubscribe=api.onFullscreen(setFull)
    const phases={page:'Страница загружена, плеер отсутствует',container:'Плеер загружен, видео не появилось',
      media:'Видео без метаданных',ready:'Видеопоток загружен, нет подтверждения запуска'}
    let stage='Загрузка страницы'
    const offRegion=api.onProviderStage((key,phase)=>{
      if(key!==token||!active)return
      if(phase==='region')return fail('HDRezka ограничила показ в этом регионе')
      if(phase==='restricted')return fail('HDRezka отклонила подключение (403)')
      if(phase==='error')return fail('Ошибка видеопотока HDRezka')
      stage=phases[phase]||stage
    })
    const online=(action,value)=>api.online(token,action,value)
    let active=true
    let timer
    let latest
    let previousSave=0
    const saved=state.positions[editionKey(item,episode,'rezka')]
    let seeked=false
    let moving=false
    let movedAt=Date.now()
    socket.emit('begin',{id:item.id,episode,sourceId:'rezka',playId:token})
    const timeout=setTimeout(()=>fail('HDRezka · '+stage+' · тайм-аут'),16000)
    function persist(){
      if(moving && latest?.duration>0 && latest.time>0){
        socket.emit('progress',{id:item.id,time:latest.time,duration:latest.duration,source:'web',episode,playId:token})
      }
    }
    function fail(message){
      if(!active)return
      clearTimeout(timeout)
      clearTimeout(timer)
      online('close')
      setError(message)
      active=false
    }
    async function read(){
      if(!active)return
      try{
        const data=await online('status')
        if(!active)return
        if(data?.blocked) return fail('HDRezka ограничила показ в этом регионе')
        if(!data || data.error) return fail('Источник недоступен')
        if(data.present){
          if(data.mediaError)return fail('Ошибка видео у поставщика')
          if(!latest) await online('play')
          if(!active)return
          if(data.duration>0 && !seeked){
            clearTimeout(timeout)
            if(saved&&!saved.completed) await online('seek',saved.time)
            seeked=true
          }
          if(latest && data.time>latest.time && data.frames>latest.frames){
            moving=true
            movedAt=Date.now()
          }else if(data.paused)movedAt=Date.now()
          if(Date.now()-movedAt>20000)return fail('Видео остановилось')
          latest=data
          setStatus(data)
          if(Date.now()-previousSave>4500){
            previousSave=Date.now()
            persist()
          }
        }
        timer=setTimeout(read,420)
      }catch{fail('Соединение с источником прервалось')}
    }
    setStatus(null)
    setError('')
    online('open',item.rezkaId).then(result=>{
      if(result?.status===403) fail('HDRezka отклонила подключение (403)')
      else if(!result?.loaded) fail('Источник недоступен')
      else read()
    }).catch(()=>fail('Источник недоступен'))
    return ()=>{
      active=false
      clearTimeout(timeout)
      clearTimeout(timer)
      unsubscribe()
      offRegion()
      persist()
      online('close')

    }
  },[item.id,attempt,episode])
  return <section className="player onlinePlayer">
    <div className="playerTop">
      <Icon title="Вернуться" onClick={collapse}><ArrowLeft/></Icon>
      <button className="now titleLink" onClick={openDetails}>{item.title}<small>HDRezka · управление у поставщика</small></button>
      {selector}
    </div>
    {mini&&status&&<Icon className="miniPause" title={status.paused?'Продолжить':'Пауза'} onClick={()=>send(status.paused?'play':'pause')}>{status.paused?<Play size={18}/>:<Pause size={18}/>}</Icon>}
    {error?<div className="error">
      <h2>{item.title}</h2><p>{error}</p>
      {api?.online && <button className="glass" onClick={()=>retry(attempt+1)}><RotateCcw size={18}/>Повторить</button>}
      <VideoChoices item={item} stop={stop} episode={episode}/>
    </div>:!status?<span className="loader"/>:<div className="playerBottom">
      <input type="range" min="0" max={status.duration||1} value={status.time||0} step="0.1" onChange={e=>send('seek',Number(e.target.value))} aria-label="Перемотка"/>
      <div className="controls">
        <Icon title={status.paused?'Смотреть':'Пауза'} onClick={()=>send(status.paused?'play':'pause')}>{status.paused?<Play/>:<Pause/>}</Icon>
        <span>{timeLabel(status.time)} / {timeLabel(status.duration)}</span>
        <Icon title="Звук" onClick={()=>send('volume',status.volume?0:0.85)}>{status.volume?<Volume2/>:<VolumeX/>}</Icon>
        <input aria-label="Громкость" type="range" min="0" max="1" step="0.01" value={status.volume} onChange={e=>send('volume',Number(e.target.value))}/>
        <Icon title={full?'Выйти из полноэкранного режима':'Во весь экран'} onClick={()=>api.fullscreen(!full)}>{full?<Minimize/>:<Maximize/>}</Icon>
      </div>
    </div>}
  </section>
}
