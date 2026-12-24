import React,{useEffect,useRef,useState} from 'react'
import {ArrowLeft, Maximize, Mic, MicOff, Pause, Play, RotateCcw, RotateCw, X, Volume2, VolumeX,Settings2,Check,Minimize} from 'lucide-react'
import {VideoChoices} from './VideoChoices'
import {RezkaPlayer} from './RezkaPlayer'
import {Avatar,Icon,Invite,useFrame} from './ui'
import {effectiveHeight} from '../preferences'
import {useVoice} from './voice'
import {useRelease} from './anime'
import {SeasonSelect,EpisodeSelect,SourceSelect} from './Selectors'
import {defaultEpisode,editionKey,episodeAt,episodeList,episodic,isPart,numberOf,selectVariant,variants} from '../media'

function qualityName(height){
  if(height===2160)return '4K · 2160p'
  if(height===1440)return '2K · 1440p'
  if(height===1080)return 'Full HD · 1080p'
  return height?height+'p':'Авто'
}

let yt
function loadYouTube(){
  if(window.YT?.Player)return Promise.resolve(window.YT)
  if(yt)return yt
  yt=new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    const clear=()=>{
      clearTimeout(timer)
      script.onerror=null
      delete window.onYouTubeIframeAPIReady
    }
    const fail=()=>{
      clear()
      script.remove()
      yt=null
      reject(Error('Не удалось загрузить YouTube'))
    }
    const timer=setTimeout(fail,14000)
    window.onYouTubeIframeAPIReady=()=>{clear();resolve(window.YT)}
    script.src='https://www.youtube.com/iframe_api'
    script.onerror=fail
    document.head.appendChild(script)
  })
  return yt
}

function format(seconds){
  const n=Math.floor(seconds||0)
  return [n>=3600?Math.floor(n/3600):null,Math.floor(n/60)%60,n%60].filter(v=>v!==null)
    .map((v,i)=>i===0?String(v):String(v).padStart(2,'0')).join(':')
}

function Studio({episode,fail}){
  const [loaded,setLoaded]=useState(false)
  useEffect(()=>{
    const key=crypto.randomUUID()
    let active=true
    const timeout=setTimeout(()=>fail('START не отвечает'),20000)
    window.frameWindow.online(key,'start',episode).then(result=>{
      if(!active)return
      clearTimeout(timeout)
      if(!result?.loaded)fail('START недоступен')
      else setLoaded(true)
    }).catch(()=>{if(active)fail('Ошибка START')})
    return ()=>{active=false;clearTimeout(timeout);window.frameWindow.online(key,'close')}
  },[])
  return loaded?null:<span className="loader"/>
}

function Embedded({source,item,fail}){
  const [loaded,show]=useState(false)
  useEffect(()=>{
    if(loaded)return
    const timer=setTimeout(()=>fail('Страница плеера не ответила'),27000)
    return ()=>clearTimeout(timer)
  },[loaded])
  return <div className="providerFrame">
    <iframe sandbox="allow-scripts allow-same-origin allow-presentation" title={item.title}
      src={source.value} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen
      onLoad={()=>show(true)} onError={()=>fail('Плеер недоступен')}/>
    {!loaded && <span className="loader"/>}
    {loaded && <small className="frameStatus">Управление у поставщика · {source.label}</small>}
  </div>
}

export function Player({item:record,view,stop}){
  const {state,socket,find,play,notify,open,prefs,showTitle,panel,mini,setMini,minimizePlayer}=useFrame()
  const [attempt,retry]=useState(0)
  const [error,setError]=useState('')
  const [full,setFull]=useState(false)
  const [preferences]=useState(()=>({speed:prefs.speed,volume:prefs.rememberVolume?prefs.volume:0.85,height:prefs.quality}))
  const container=useRef()
  const navigation=useRef(null)
  const voice=useVoice(!!view.room)
  const item=useRelease(record,attempt)
  const episode=view.episode
  const room=view.room?state.room:null
  const entry=episodeAt(item,episode)
  const options=variants(item,episode,view.source,!!window.frameWindow).filter(s=>!room||s.controlled)
  const choice=selectVariant(item,episode,view.source,state,!!room,!!window.frameWindow)
  const source=choice?.id
  const key=[item.id,episode,source,attempt,view.revision].join('/')
  useEffect(()=>{
    if(episode!=='legacy' && entry && !choice?.controlled){
      localStorage.setItem('frame.episode.'+state.id+'.'+item.id,String(episode))
    }
  },[episode,item.id,source,state.id,entry,choice?.controlled])
  const failed=error?.key===key?error.message:''
  const fail=message=>setError({key,message})
  const active=item.episodes?.findIndex((ep,i)=>(ep.index??i)===episode)??-1
  const season=(item.season||1)-1
  function openDetails(){
    if(full||document.fullscreenElement)toggleFull()
    showTitle(item,episode,source)
  }
  function navigate(target,index,variant,auto=false){
    navigation.current?.abort()
    if(!target)return
    play(target,!!room,index,variant,auto)
  }
  async function switchSeason(id,edge,auto=false){
    const target=find(id)
    if(!target)return notify('Сезон недоступен')
    navigation.current?.abort()
    const controller=navigation.current=new AbortController()
    try{
      const response=await fetch('/api/anime/'+target.animeId,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(17000)])})
      if(!response.ok)throw Error()
      const episodes=episodeList(target,await response.json())
      if(controller.signal.aborted)return
      const next={...target,episodes}
      const normal=episodes.filter(ep=>ep.number>0&&Number.isInteger(ep.number))
      const first=normal[0]||episodes[0]
      if(!first)return notify('В сезоне нет доступных выпусков')
      const last=normal.at(-1)||episodes.at(-1)
      const saved=defaultEpisode(next,state)
      const index=edge===1?first.index:edge===-1?last.index:episodeAt(next,saved)?saved:first.index
      if(edge===1&&first.number>1)notify('Начальные серии сезона недоступны')
      navigate(next,index,undefined,auto)
    }catch{if(!controller.signal.aborted)notify('Не удалось загрузить сезон. Повторите выбор.')}
  }
  function step(direction,auto=false){
    const list=item.episodes||[]
    let index=active+direction
    if(auto)while(list[index]&&!Number.isInteger(list[index].number??index+1))index++
    if(!list[index]){
      const next=item.seasons?.[season+direction]
      if(next)return switchSeason(next,direction,auto)
      return
    }
    const target=list[index].index??index
    if(Math.abs(numberOf(target)-numberOf(episode))>1)notify('Пропущенные выпуски недоступны')
    navigate(item,target,undefined,auto)
  }
  function afterEnd(){
    if(!entry||episode==='legacy'||!prefs.next)return
    if(room && state.watching[0]?.socket!==socket.id)return
    step(1,true)
  }
  useEffect(()=>{
    const changed=()=>setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange',changed)
    const unsubscribe=window.frameWindow?.onFullscreen(setFull)
    return ()=>{
      navigation.current?.abort()
      document.removeEventListener('fullscreenchange',changed)
      unsubscribe?.()
      window.frameWindow?.fullscreen(false)
    }
  },[])
  useEffect(()=>()=>navigation.current?.abort(),[view.id,view.episode,view.source])
  async function toggleFull(){
    try{
      if(window.frameWindow)setFull(await window.frameWindow.fullscreen(!full))
      else if(document.fullscreenElement)await document.exitFullscreen()
      else await container.current.requestFullscreen()
    }catch{
      setFull(!!document.fullscreenElement)
      notify('Полный экран недоступен')
    }
  }
  const adjacent={
    previous:active>0 || item.seasons?.[season-1]?()=>step(-1):null,
    next:active>=0&&active+1<item.episodes.length || item.seasons?.[season+1]?()=>step(1):null
  }
  const selector=<div className="viewerMenu">
    {episode!=='legacy' && <SeasonSelect item={item} onChange={id=>switchSeason(id)}/>}
    <EpisodeSelect item={item} index={episode} onChange={i=>navigate(item,i)} adjacent={adjacent}/>
    <SourceSelect options={options} selected={source} onChange={id=>navigate(item,episode,id)}/>
  </div>
  const control=choice?.controlled && choice.available && !failed
  const problem=failed||(!choice?(item.releaseError?'Не удалось получить выпуск · '+item.releaseError:'Выпуск или выбранный источник недоступен'):!choice.available?'Этот источник доступен в Frame для Windows':'')
  useEffect(()=>{
    if(control||panel)return
    const escape=e=>{if(e.key==='Escape')full?toggleFull():mini?stop():minimizePlayer()}
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  })
  useEffect(()=>{
    const api=window.frameWindow
    if(!api?.setMini)return
    api.setMini(mini)
    return ()=>api.setMini(false)
  },[mini])
  const collapse=()=>problem||source==='search'?stop():minimizePlayer()
  useEffect(()=>{
    const back=()=>{
      if(panel)return
      if(mini)stop()
      else if(full)toggleFull()
      else collapse()
    }
    window.addEventListener('frame:back',back)
    return ()=>window.removeEventListener('frame:back',back)
  })
  const restart=()=>{
    setError('')
    retry(n=>n+1)
  }
  const label=episode==='legacy'?'Файл без номера':entry?.name||choice?.label
  const header=<div className="playerTop">
    <Icon title="Вернуться" onClick={collapse}><ArrowLeft/></Icon>
    <button className="now titleLink" onClick={openDetails} title={item.title}>{item.title}<small>{source==='start'?'START · Premium · управление у поставщика':label}</small></button>
    {selector}
    {choice && !control && !problem && source!=='search' && <Icon title="Повторить" onClick={restart}><RotateCcw/></Icon>}
  </div>
  let content
  if(item.loading && choice?.type!=='file')content=<>{header}<span className="loader"/></>
  else if(problem||source==='search')content=<>{header}<div className="error" role="alert">
    <h2>{item.title}</h2><p>{problem||'Выберите запись'}</p>
    {problem && <button className="glass" onClick={restart}>Повторить</button>}
    {options.some(s=>s.available&&s.id!==source)&&<button className="glass" onClick={()=>navigate(item,episode,options.find(s=>s.available&&s.id!==source).id)}>Другой источник</button>}
    {!room && <VideoChoices item={item} stop={stop} episode={episode} choose={id=>navigate(item,episode,id)}/>}
    {room && <button className="plain" onClick={()=>{stop();open('upload',item,episode)}}>Добавить свой файл</button>}
  </div></>
  else if(source==='start')content=<>{header}<Studio key={key} episode={episode} fail={fail}/></>
  else if(source==='rezka')content=<RezkaPlayer key={key} item={item} episode={episode} stop={stop} selector={selector} openDetails={openDetails} collapse={collapse}/>
  else if(!control)content=<>{header}<Embedded key={key} source={choice} item={item} fail={fail}/></>
  else{
    const stream=choice.type==='rutube'?'/api/rutube/'+choice.value+'/master.m3u8':choice.value
    content=<Playback key={key} {...{item,view,stop,selector,episode,stream,choice,voice,preferences,full,toggleFull,fail,afterEnd,openDetails,collapse,mini}}/>
  }
  return <div className={'cinemaRoot'+(mini?' mini':'')} ref={container}>
    {source==='rezka'||control&&!item.loading?content:<div className="player onlinePlayer">{content}</div>}
    {mini && <>
      <button className="miniRestore" title="Вернуться к просмотру" onClick={()=>setMini(false)}><span>{item.title}</span><Maximize size={17}/></button>
      <Icon className="miniClose" title="Закрыть мини-плеер" onClick={stop}><X size={18}/></Icon>
    </>}
  </div>
}

function Playback({item,view,stop,selector,episode,stream,choice,voice,preferences,full,toggleFull,fail,afterEnd,openDetails,collapse,mini}){
  const {auth,socket,state,clock,notify,prefs,savePrefs,panel}=useFrame()
  const {mic,speaking,toggleMic}=voice
  const file=choice.type==='file'
  const hls=['hls','rutube'].includes(choice.type)
  const url=file?'/media/'+auth.group+'/'+choice.value:stream
  const embed=choice.type==='youtube'
  const [phase,setPhase]=useState('Загрузка')
  const onEnd=useRef(afterEnd)
  onEnd.current=afterEnd
  const [focused,focus]=useState(false)
  const playId=useRef(crypto.randomUUID())
  const revision={room:view.room,revision:view.revision}
  const screen=useRef()
  const media=useRef()
  const desired=useRef()
  const room=view.room?state.room:null
  const [time,setTime]=useState(0)
  const [duration,setDuration]=useState(0)
  const [playing,setPlaying]=useState(false)
  const [volume,setVolume]=useState(preferences.volume)

  const [idle,setIdle]=useState(false)
  const [settings,showSettings]=useState(false)
  const [youtubeMenu,setYoutubeMenu]=useState(embed)
  
  const [qualityLabel,setQualityLabel]=useState('')
  const nativeControls=useRef(embed)
  const [resolution,setResolution]=useState(0)
  useEffect(()=>{
    if(resolution>0)socket.emit('resolution',{id:item.id,height:resolution})
  },[resolution,item.id])
  const [qualities,setQualities]=useState([])
  const [quality,setQuality]=useState(preferences.height)
  const [speed,setSpeed]=useState(view.room?1:preferences.speed)
  const adaptive=useRef()
  const autoNext=prefs.next
  function chooseQuality(pref){
    preferences.height=pref
    savePrefs({quality:pref})
    setQuality(pref)
    const adapter=adaptive.current
    if(!adapter)return
    const height=effectiveHeight(pref,qualities)
    const level=qualities.find(q=>q.height===height)
    if(hls)adapter.currentLevel=level?Number(level.id):-1
    else{
      adapter.updateSettings({streaming:{abr:{autoSwitchBitrate:{video:!level}}}})
      if(level)adapter.setRepresentationForTypeById('video',level.id,true)
    }
  }
  const hideTimer=useRef()
  const level=useRef(volume)

  const [feedback,setFeedback]=useState(null)
  const pendingSeek=useRef(null)
  const feedbackTimer=useRef()
  const held=useRef(false)
  const playingRef=useRef(false)
  playingRef.current=playing
  const flush=useRef(null)
  const panelOpen=!!panel
  function wake(){
    clearTimeout(hideTimer.current)
    setIdle(false)
    if(prefs.delay && !settings && !panelOpen && !held.current && !focused){
      hideTimer.current=setTimeout(()=>{if(playingRef.current&&!held.current)setIdle(true)},prefs.delay*1000)
    }
  }
  useEffect(()=>{
    wake()
    const activity=()=>{held.current=false;wake()}
    const pointer=event=>{
      held.current=!!event.target?.closest?.('.playerTop,.playerBottom,.bigPlay')
      wake()
    }
    window.addEventListener('pointermove',pointer,true)
    window.addEventListener('pointerdown',pointer,true)
    window.addEventListener('pointerenter',activity,true)
    window.addEventListener('focus',wake)
    return ()=>{
      clearTimeout(hideTimer.current)
      window.removeEventListener('pointermove',pointer,true)
      window.removeEventListener('pointerdown',pointer,true)
      window.removeEventListener('pointerenter',activity,true)
      window.removeEventListener('focus',wake)
    }
  },[playing,settings,focused,prefs.delay,panelOpen])
  function skip(direction){
    const shift=direction*prefs.step
    const api=media.current
    const now=performance.now()
    const last=pendingSeek.current
    const base=last && now-last.at<850?last.time:api?.time()??desired.current?.time??time
    const target=Math.min(duration||Infinity,Math.max(0,base+shift))
    pendingSeek.current={time:target,at:now}
    if(api && duration)control(target,playing)
    else desired.current={time:target,playing:desired.current?.playing??true}
    setFeedback({shift,time:target})
    clearTimeout(feedbackTimer.current)
    feedbackTimer.current=setTimeout(()=>setFeedback(null),950)
    wake()
  }
  function titleClick(){
    if(!view.room)media.current?.pause()
    flush.current?.()
    openDetails()
  }
  function position(target){
    const elapsed=target.at && target.playing?(Date.now()+clock.current-target.at)/1000:0
    return Math.max(0,target.time+elapsed)
  }
  function apply(target,force=false){
    desired.current=target
    const api=media.current
    if(!api) return
    const positionNow=position(target)
    if(force || Math.abs(api.time()-positionNow)>0.6) api.seek(positionNow)
    if(target.playing) api.play()
    else api.pause()
    setPlaying(target.playing)
    setTime(positionNow)
  }
  function control(t,run){
    if(!media.current) return
    const next={time:Math.min(duration,Math.max(0,t)),playing:run}
    apply(next,true)
    if(view.room) socket.emit('control',{...next,...revision})
    wake()
  }
  function toggle(){
    if(!media.current) return
    const now=media.current.time()
    control(now>=duration-0.2?0:now,!playing)
  }
  useEffect(()=>{
    if(room?.id===view.room && room && room.revision===view.revision) apply(room)
  },[room])

  useEffect(()=>{
    const key=e=>{
      if(panelOpen || e.defaultPrevented)return
      if(e.key==='Escape'){
        e.preventDefault()
        if(settings){showSettings(false);return}
        if(full || document.fullscreenElement)return toggleFull()
        return mini?stop():collapse()
      }
      if(e.ctrlKey||e.altKey||e.metaKey||e.target?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName))return
      if(e.code==='Space'||e.key===' '){
        if(e.target?.closest?.('.choices,.settingsPanel,.choiceArrow'))return
        e.preventDefault()
        if(!e.repeat)toggle()
        return
      }
      const direction=e.code===prefs.forward?1:e.code===prefs.rewind?-1:0
      if(direction){
        e.preventDefault()
        skip(direction)
      }
      if(!mini && e.code===prefs.fullscreen&&!e.repeat){e.preventDefault();toggleFull()}
      if(e.code==='Tab')wake()
    }
    window.addEventListener('keydown',key,true)
    return ()=>window.removeEventListener('keydown',key,true)
  })
  useEffect(()=>{
    const el=screen.current
    let disposed=false
    let ytPlayer
    let native
    let previous=-1
    let previousSave=-1
    let endedOnce=false
    let confirmed=false
    let lastMovement=performance.now()
    let lastFrames=0
    const begin=()=>socket.emit('begin',{...revision,id:item.id,episode,sourceId:choice.id,playId:playId.current})
    begin()
    socket.on('connect',begin)
    function persist(completed=false){
      const api=media.current
      if(!api||!confirmed||disposed||!Number.isFinite(api.duration())||api.duration()<=0)return
      if(completed!==true && Math.abs(api.time()-previousSave)<0.05)return
      previousSave=api.time()
      socket.emit('progress',{playId:playId.current,time:completed===true?api.duration():api.time(),duration:api.duration(),completed:completed===true})
    }
    flush.current=persist
    window.addEventListener('frame:persist',persist)
    function ready(api){
      if(disposed) return
      lastMovement=performance.now()
      clearTimeout(slow)
      media.current=api
      api.volume(level.current)
      api.rate(speed)
      setDuration(api.duration())
      const progress=state.positions?.[editionKey(item,episode,choice.id)]
      const time=prefs.resume&&progress&&!progress.completed?progress.time:0
      apply(desired.current || {time,playing:true},true)
      wake()
    }
    function ended(){
      if(disposed||endedOnce||!media.current)return
      endedOnce=true
      persist(true)
      setPlaying(false)
      setPhase('Завершено')
      if(view.room)socket.emit('control',{...revision,time:media.current.duration(),playing:false})
      onEnd.current()
    }
    function failure(event){
      if(disposed)return
      const code=event?.data||event?.response?.code||native?.error?.code
      const reason=({101:'Встраивание отключено автором',150:'Встраивание отключено автором',100:'Видео удалено',153:'YouTube отклонил запрос',403:'Доступ ограничен',404:'Видео не найдено',410:'Срок действия ссылки истёк',429:'Сервис ограничил частоту запросов',4:'Неподдерживаемый формат или кодек',3:'Ошибка декодирования'})[code]
      fail(reason||event?.message||'Видео недоступно. Проверьте соединение')
    }
    const slow=setTimeout(()=>failure(Error('Истекло время загрузки')),hls?30000:16000)
    if(embed){
      const host=document.createElement('div')
      el.append(host)
      loadYouTube().then(YT=>{
        if(disposed)return
        ytPlayer=new YT.Player(host,{videoId:url,playerVars:{controls:1,playsinline:1,rel:0,fs:0},events:{
          onReady:()=>ready({
            time:()=>ytPlayer.getCurrentTime()||0,duration:()=>ytPlayer.getDuration()||0,
            rate:value=>ytPlayer.setPlaybackRate(value),
            seek:value=>ytPlayer.seekTo(value,true),play:()=>ytPlayer.playVideo(),pause:()=>ytPlayer.pauseVideo(),
            volume:value=>{ytPlayer.setVolume(value*100);if(value>0 && ytPlayer.isMuted()) ytPlayer.unMute()}
          }),
          onError:failure,
          onAutoplayBlocked:()=>{setPlaying(false);setPhase('Нажмите воспроизведение')},
          onPlaybackQualityChange:e=>setQualityLabel(({hd2160:'2160p',hd1440:'1440p',hd1080:'1080p',hd720:'720p',large:'480p',medium:'360p',small:'240p'})[e.data]||''),
          onStateChange:e=>{
            if(!media.current || disposed) return
            if(e.data===0) return ended()
            if(![1,2].includes(e.data)) return
            const run=e.data===1
            setPlaying(run)
            if(view.room && nativeControls.current && desired.current?.playing!==run){
              const next={...revision,playing:run,time:media.current.time()}
              desired.current=next
              socket.emit('control',next)
            }
          }
        }})
      }).catch(failure)
    }else{
      native=document.createElement('video')
      native.playsInline=true
      function configureCaptions(){
        for(const track of native.textTracks){
          track.mode=track.language===prefs.language?'showing':'disabled'
        }
      }
      native.textTracks.onaddtrack=configureCaptions
      native.style.setProperty('--subtitle-size',prefs.size+'px')
      native.style.setProperty('--subtitle-bg',prefs.backing?'#000c':'transparent')
      native.onresize=()=>setResolution(native.videoHeight)
      native.onloadedmetadata=()=>ready({
        rate:value=>{native.playbackRate=value},
        time:()=>native.currentTime,duration:()=>native.duration,seek:value=>{native.currentTime=value},
        volume:value=>{native.volume=value},pause:()=>native.pause(),
        play:()=>native.play().catch(err=>{
          if(!disposed && err.name!=='AbortError'){
            setPlaying(false)
            setPhase('Нажмите воспроизведение')
          }
        })
      })
      native.onerror=failure
      native.onended=ended
      el.append(native)
      if(hls){
        import('hls.js').then(({default:Hls})=>{
          if(disposed) return
          if(!Hls.isSupported()){
            native.src=Array.isArray(stream)?stream[0].url:stream
            return
          }
          const client=new Hls({maxBufferLength:25})
          adaptive.current=client
          let master=stream
          if(Array.isArray(stream)){
            const manifest=['#EXTM3U','#EXT-X-VERSION:3']
            for(const {height,url:link} of [...stream].reverse()){
              const width={480:854,720:1280,1080:1920}[height]
              const bitrate={480:900000,720:2300000,1080:4800000}[height]
              manifest.push('#EXT-X-STREAM-INF:BANDWIDTH='+bitrate+',RESOLUTION='+width+'x'+height,link)
            }
            master=URL.createObjectURL(new Blob([manifest.join('\n')+'\n'],{type:'application/vnd.apple.mpegurl'}))
            client.on(Hls.Events.DESTROYING,()=>URL.revokeObjectURL(master))
          }
          client.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal)failure(data)})
          client.on(Hls.Events.MANIFEST_PARSED,()=>{
            if(disposed)return
            const wanted=effectiveHeight(preferences.height,client.levels)
            const index=client.levels.findIndex(q=>q.height===wanted)
            if(index>=0)client.currentLevel=index
            setQualities(client.levels.map((q,i)=>({height:q.height,id:String(i)})).reverse())
          })
          client.attachMedia(native)
          client.loadSource(master)
        }).catch(failure)
      }else if(url.endsWith('.mpd')){
        import('dashjs').then(({MediaPlayer})=>{
          if(disposed) return
          const dash=MediaPlayer().create()
          adaptive.current=dash
          dash.on(MediaPlayer.events.STREAM_INITIALIZED,()=>{
            if(disposed)return
            const options=dash.getRepresentationsByType('video').sort((a,b)=>b.bandwidth-a.bandwidth)
            const wanted=effectiveHeight(preferences.height,options)
            const preferred=options.find(q=>q.height===wanted)
            if(preferred){
              dash.updateSettings({streaming:{abr:{autoSwitchBitrate:{video:false}}}})
              dash.setRepresentationForTypeById('video',preferred.id,true)
            }
            setQualities(options.filter((r,i)=>options.findIndex(other=>other.height===r.height)===i))
          })
          dash.on(MediaPlayer.events.ERROR,()=>{failure()})
          dash.initialize(native,url,false)
        }).catch(failure)
      }else if(file){
        fetch('/api/media-session',{method:'POST',headers:{'x-group':auth.group,'x-token':auth.token}})
          .then(r=>{
            if(!r.ok)throw Error('Нет доступа к файлу')
            if(!disposed)native.src=url
          }).catch(failure)
      }else native.src=url
    }
    const sample=setInterval(()=>{
      const api=media.current
      if(!api) return
      const now=api.time()
      const target=desired.current
      if(view.room && target?.playing && now!==previous && Math.abs(now-position(target))>1.3){
        api.seek(Math.min(api.duration(),position(target)))
      }
      const frames=native?.getVideoPlaybackQuality?.().totalVideoFrames||0
      const moving=previous>=0 && now>previous && (embed||frames>lastFrames)
      const elapsed=performance.now()-lastMovement
      if(endedOnce && moving && now<api.duration()-1)endedOnce=false
      if(moving && !native?.ended && !endedOnce){
        confirmed=true
        endedOnce=false
        lastMovement=performance.now()
        setPhase('Воспроизведение')
      }else if(endedOnce||native?.ended){
        setPhase('Завершено')
      }else if(!desired.current?.playing || native?.paused || ytPlayer?.getPlayerState?.()===2){
        lastMovement=performance.now()
        setPhase(!confirmed&&desired.current?.playing?'Нажмите воспроизведение':'Пауза')
      }else if(elapsed>18000){
        failure(Error('Воспроизведение остановилось. Проверьте сеть'))
      }else if(elapsed>1200)setPhase(native?.seeking?'Перемотка':'Буферизация')
      lastFrames=frames
      previous=now
      setTime(now)
      setDuration(api.duration())
    },350)
    const save=setInterval(persist,3500)
    window.addEventListener('pagehide',persist)
    return ()=>{
      persist()
      disposed=true
      socket.off('connect',begin)
      media.current=null
      clearInterval(save)
      clearInterval(sample)
      clearTimeout(slow)
      clearTimeout(hideTimer.current)
      window.removeEventListener('pagehide',persist)
      window.removeEventListener('frame:persist',persist)
      flush.current=null
      clearTimeout(feedbackTimer.current)
      ytPlayer?.destroy()
      if(hls) adaptive.current?.destroy()
      else adaptive.current?.reset()
      if(native){
        native.onended=native.onerror=native.onloadedmetadata=native.onresize=null
        native.pause()
        native.removeAttribute('src')
        native.load()
      }
      el.replaceChildren()
      media.current=null
    }
  },[])
  useEffect(()=>{
    preferences.volume=volume
    if(prefs.rememberVolume && prefs.volume!==volume)savePrefs({volume})
    const target=volume*(speaking.length?0.21:1)
    const timer=setInterval(()=>{
      level.current+=(target-level.current)*0.25
      if(Math.abs(target-level.current)<0.005){
        level.current=target
        clearInterval(timer)
      }
      media.current?.volume(level.current)
    },25)
    return ()=>clearInterval(timer)
  },[volume,!!speaking.length])

  return <section data-phase={phase} data-source={choice.id} onFocus={e=>focus(e.target.tagName==='SELECT'||e.target.matches(':focus-visible')||!!e.target.closest('.choice'))} onBlur={()=>focus(false)} className={'player'+(youtubeMenu?' youtubeMenu':'')+(playing && idle && !focused && !settings && !youtubeMenu?' idle':'')} >
    {mini && <Icon className="miniPause" title={playing?'Пауза':'Продолжить'} onClick={toggle}>{playing?<Pause size={18}/>:<Play size={18}/>}</Icon>}
    <div ref={screen} className="screen" onClick={e=>{
      if(settings) showSettings(false)
      else if(!idle || !matchMedia('(pointer:coarse)').matches) toggle()
    }}/>
    <div className="playerTop">
      <Icon title="Вернуться" onClick={collapse}><ArrowLeft/></Icon>
      <button className="now titleLink" onClick={titleClick} title={item.title}>{item.title}<small>{episodeAt(item,episode)?.name||(!file && item.trailer?'Трейлер':view.room?'Общая комната':choice.label)}</small></button>
      {selector}
      {view.room && <div className="people">
        {state.watching.map(w=><span className={speaking.includes(w.socket)?'speaking':''} key={w.socket}>
          <Avatar person={state.members.find(m=>m.id===w.id)} size={32}/>
        </span>)}
        <Invite mode="room" compact/>
        <Icon className={mic?'live':''} title={mic?'Выключить микрофон':'Включить микрофон'} onClick={toggleMic}>{mic?<Mic/>:<MicOff/>}</Icon>
      </div>}
    </div>
    {feedback && <div className="seekFeedback" role="status">{feedback.shift>0?'+':''}{feedback.shift} с · {format(feedback.time)}</div>}
    {['Буферизация','Перемотка','Загрузка'].includes(phase)&&<span className="loader" aria-label={phase}/>}
    {!!duration&&!playing&&<Icon className="bigPlay" title="Воспроизвести" onClick={toggle}><Play fill="currentColor" size={32}/></Icon>}
    {<div className="playerBottom">
      <input type="range" min="0" max={duration} value={Math.min(time,duration)} step="0.1" onChange={e=>control(+e.target.value,playing)} aria-label="Перемотка"/>
      <div className="controls">
        <Icon title={playing?'Пауза':'Смотреть'} onClick={toggle}>{playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</Icon>
        <Icon title={'Назад на '+prefs.step+' секунд'} className="skip" onClick={()=>skip(-1)}><RotateCcw/><b>{prefs.step}</b></Icon>
        <Icon title={'Вперёд на '+prefs.step+' секунд'} className="skip" onClick={()=>skip(1)}><RotateCw/><b>{prefs.step}</b></Icon>
        <span>{format(time)} / {format(duration)}</span>
        <Icon title="Звук" onClick={()=>setVolume(volume?0:0.85)}>{volume?<Volume2/>:<VolumeX/>}</Icon>
        <input aria-label="Громкость" type="range" min="0" max="1" step="0.01" value={volume} onChange={e=>setVolume(+e.target.value)}/>
        <Icon title="Настройки плеера" aria-expanded={settings} onClick={()=>showSettings(!settings)}><Settings2/></Icon>
        <Icon title={full?'Выйти из полноэкранного режима':'Во весь экран'} onClick={toggleFull}>{full?<Minimize/>:<Maximize/>}</Icon>
      </div>
      {settings && <section className="settingsPanel">
        <b>Качество</b>
        {qualities.length?<div className="qualities">
          {['auto','max',...new Set(qualities.map(q=>String(q.height)).filter(n=>Number(n)>0))].map(pref=><button key={pref} aria-pressed={quality===pref} onClick={()=>chooseQuality(pref)}>
            {pref==='auto'?'Авто · '+qualityName(resolution):pref==='max'?'Максимальное доступное':qualityName(Number(pref))}{quality===pref && <Check size={16}/>}
          </button>)}
          <small>Сейчас · {qualityName(resolution)}{Number(quality)&&!qualities.some(q=>q.height===Number(quality))?' · выбранный уровень недоступен':''}</small>
        </div>:embed?<button className="glass youtubeGear" onClick={()=>{
          nativeControls.current=!youtubeMenu
          setYoutubeMenu(!youtubeMenu)
          showSettings(false)
        }}>{youtubeMenu?'Скрыть меню YouTube':'Показать меню YouTube'} {qualityLabel}</button>:<span>{qualityName(resolution)}</span>}
        <label>Шаг перемотки<select value={prefs.step} onChange={e=>savePrefs({step:Number(e.target.value)})}>{[5,10,15,30].map(n=><option key={n} value={n}>{n} с</option>)}</select></label>
        {!view.room && <label>Скорость<select value={speed} onChange={event=>{
          const rate=Number(event.target.value)
          media.current?.rate(rate)
          preferences.speed=rate
          savePrefs({speed:rate})
          setSpeed(rate)
        }}>{[0.5,0.75,1,1.25,1.5,2].map(n=><option key={n} value={n}>{n}×</option>)}</select></label>}
        {!view.room && item.episodes?.length>1 && <label>Следующая серия<input type="checkbox" checked={autoNext} onChange={event=>{
          savePrefs({next:event.target.checked})
        }}/></label>}
      </section>}
    </div>}
  </section>
}
