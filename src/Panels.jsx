import {defaultEpisode,episodeAt,filesFor,selectVariant,variants,numberOf,canShare,isPart} from '../media'
import {EpisodeSelect,SeasonSelect,SourceSelect} from './Selectors'
import React,{useEffect,useRef,useState} from 'react'
import {ArrowRight, Check, ChevronRight, Film, FileVideo, Heart, MonitorSmartphone, Play, RotateCcw, Search, Upload, X} from 'lucide-react'
import {avatars,matches as matchesQuery,normalize} from '../catalog'
import {useRelease} from './anime'
import {Camera, Plus, UserRoundPlus, ImagePlus} from 'lucide-react'
import {VideoChoices} from './VideoChoices'
import {Actions,Art,Avatar,Icon,Invite,Meta,Modal,useFrame} from './ui'

export function Friends(){
  const {state,me,join,find,play}=useFrame()
  const room=state.watching.length && state.room ? find(state.room.item) : null
  return <section className="wrap subpage friends">
    <div className="rowTitle"><h1>Друзья</h1><Invite/></div>
    {room && <button className="roomBar" onClick={()=>play(room,true)}><Play size={18}/>{room.title}<span>Войти в комнату</span><ArrowRight/></button>}
    <div className="friendList">
      {state.members.map(member=><div key={member.id} className="friend">
        <Avatar person={member} size={48}/>
        <div><b>{member.name}{member.id===me.id?' (вы)':''}</b>
          <small className={member.online?'online':''}>{state.watching.some(w=>w.id===member.id)?'Смотрит '+room?.title:member.online?'В сети':'Не в сети'}</small>
        </div>
      </div>)}
    </div>
    <button className="primary" onClick={()=>join()}><Heart size={18}/>Что смотрим сегодня?</button>
  </section>
}

function SearchPanel(){
  const {items,open}=useFrame()
  const [query,search]=useState('')
  const [limit,more]=useState(24)
  const needle=normalize(query)
  const results=React.useMemo(()=>{
    if(!needle)return items
    const exact=[]
    const other=[]
    for(const item of items){
      if(item.normalizedTitle===needle)exact.push(item)
      else if(item.searchText?.includes(needle)||(!item.searchText&&matchesQuery(item,needle)))other.push(item)
    }
    return [...exact,...other]
  },[items,needle])
  return <div className="pad">
    <label className="searchField"><Search size={20}/><input autoFocus aria-label="Поиск" placeholder="Название, жанр или год" value={query} onChange={e=>search(e.target.value)}/></label>
    <div className="results">{results.slice(0,limit).map(item=><button key={item.id} data-title-id={item.id} onClick={()=>open('details',item)}>
      <Art item={item} wide loading="lazy"/><div>{item.title}<small>{[item.genre,item.year,item.provider].filter(Boolean).join(' · ')}</small></div><ChevronRight size={17}/>
    </button>)}
    {results.length>limit && <button onClick={()=>more(limit+24)}>Показать ещё</button>}
    {!results.length && <p>Ничего не найдено</p>}</div>
  </div>
}

function imagePicker(file,banner,done,fail){
  if(!file) return
  const img=new Image()
  img.onload=()=>{
    URL.revokeObjectURL(img.src)
    const canvas=document.createElement('canvas')
    canvas.width=banner?1000:240
    canvas.height=banner?320:240
    const scale=Math.max(canvas.width/img.width,canvas.height/img.height)
    const width=img.width*scale
    const height=img.height*scale
    canvas.getContext('2d').drawImage(img,(canvas.width-width)/2,(canvas.height-height)/2,width,height)
    const result=canvas.toDataURL('image/jpeg',0.79)
    if(result.length>=230000) fail('Выберите изображение меньшего размера')
    else done(result)
  }
  img.onerror=()=>{URL.revokeObjectURL(img.src);fail('Не удалось открыть изображение')}
  img.src=URL.createObjectURL(file)
}

function MovieChoice({films,value,onChange}){
  const [query,search]=useState('')
  const [expanded,expand]=useState(false)
  const selected=films.find(f=>f.id===value)
  const normalized=query.trim().toLowerCase().replaceAll('ё','е')
  const matches=films.filter(f=>(f.title+' '+f.year).toLowerCase().replaceAll('ё','е').includes(normalized)).slice(0,20)
  return <div className="movieChoice" onBlur={event=>{
    if(!event.currentTarget.contains(event.relatedTarget)) expand(false)
  }}>
    <span>Любимый фильм</span>
    <div className="field">
      {selected && !expanded?<Art item={selected}/>:<Search size={16}/>}
      <input aria-label="Любимый фильм" autoComplete="off" placeholder="Поиск фильма или сериала"
        value={expanded?query:selected?.title||''}
        onFocus={()=>{expand(true);search('')}}
        onChange={event=>{search(event.target.value);expand(true)}}
        onKeyDown={event=>{
          if(event.key==='Enter'){
            event.preventDefault()
            if(matches[0]){onChange(matches[0].id);expand(false);event.target.blur()}
          }
          if(event.key==='Escape'){event.preventDefault();event.target.blur()}
        }}/>
      {value && <button type="button" aria-label="Убрать любимый фильм" onClick={()=>{onChange('');search('');expand(false)}}><X size={16}/></button>}
    </div>
    {expanded && <div className="choiceMenu">
      {matches.map(f=><button type="button" key={f.id} onMouseDown={e=>e.preventDefault()} onClick={()=>{onChange(f.id);expand(false)}}>
        <Art item={f} loading="lazy"/><div>{f.title}<small>{f.year} · {f.genre}</small></div>
        {f.id===value && <Check size={17}/>}
      </button>)}
      {!matches.length && <span>Ничего не найдено</span>}
    </div>}
  </div>
}

function Profile(){
  const {socket,me,close,notify,origin,auth,items,find,state,activate}=useFrame()
  const [create,newProfile]=useState(false)
  const [form,setForm]=useState(me)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const profiles=JSON.parse(localStorage.getItem('frame.profiles.'+auth.group)||'{}')
  const {name,avatar,bio='',favorite='',banner='space',accent='#ff503c'}=form
  const change=part=>setForm(old=>({...old,...part}))
  const bannerUrl=banner.startsWith('data:')?banner:find(banner)?.wide
  const films=items.filter(item=>item.poster)
  const recent=[...new Set([...(state.watched||[]),...Object.keys(state.progress)])].map(find).filter(f=>f?.wide && !f.trailer)
  const [showRecent,setRecent]=useState(recent.length>0)
  const backgrounds=showRecent?recent.map(f=>f.id):[...new Set([favorite,'space','dune','arcane','blade','drive','chihiro','sever','batman'].filter(Boolean))]
  const [transfer,setTransfer]=useState('')
  useEffect(()=>{
    function receive(code){setTransfer(origin+'/#transfer='+code)}
    socket.on('transfer',receive)
    return ()=>socket.off('transfer',receive)
  },[socket,origin])
  async function submit(e){
    e.preventDefault()
    if(!name.trim() || busy) return
    setBusy(true)
    try {
      const profile={name:name.trim(),avatar,banner,bio,accent,favorite}
      if(create){
        const response=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,invite:auth.group,profile})})
        if(!response.ok) throw Error()
        activate(await response.json())
      }else{
        await socket.timeout(6000).emitWithAck('profile',profile)
        notify('Профиль обновлён')
        close()
      }
    }catch{setError('Профиль не сохранён. Проверьте соединение и имя.');setBusy(false)}
  }
  const pick=(key,icon,title)=><label className="photoPick" title={title}>{icon}
    <input type="file" accept="image/png,image/jpeg,image/webp" aria-label={title} onChange={e=>imagePicker(e.target.files[0],key==='banner',value=>{setError('');change({[key]:value})},setError)}/>
  </label>
  return <form className="profileForm" style={{'--profile':accent}} onSubmit={submit}>
    <div className="cover" style={{backgroundImage:'linear-gradient(transparent 8%,#18181d 100%),url("'+bannerUrl+'")'}}>
      <div className="profileIdentity">
        <Avatar person={{avatar,name}} size={82}/>
        {pick('avatar',<Camera size={17}/>,'Загрузить аватар')}
        <div><h2>{name||'Новый профиль'}</h2><small>{find(favorite)?.title||bio||'Frame'}</small></div>
      </div>
      {pick('banner',<ImagePlus size={19}/>,'Загрузить баннер')}
    </div>
    <div className="pad editProfile">
      <div className="switchProfiles">
        {state.members.filter(m=>profiles[m.id]).map(m=>
          <button type="button" key={m.id} aria-pressed={!create && m.id===me.id} onClick={()=>{
            if(m.id!==me.id) return activate(profiles[m.id])
            newProfile(false);setForm(me)
          }}><Avatar person={m} size={26}/>{m.name}</button>)}
        <button type="button" aria-pressed={create} onClick={()=>{newProfile(true);setForm({name:'',avatar:avatars[state.members.length%avatars.length]})}}><Plus size={17}/>Новый профиль</button>
      </div>
      <div className="fields">
        <label>Имя<input required className="field" maxLength="32" value={name} onChange={e=>change({name:e.target.value})}/></label>
        <MovieChoice films={films} value={favorite} onChange={id=>change({favorite:id})}/>
      </div>
      <label>О себе<input className="field" maxLength="120" placeholder="Что любите смотреть?" value={bio} onChange={e=>change({bio:e.target.value})}/></label>
      Аватар
      <div className="avatars">{avatars.map(id=><button aria-label={'Аватар '+id} aria-pressed={id===avatar} type="button" key={id} onClick={()=>change({avatar:id})}>
        <Avatar person={{avatar:id,name:''}} size={42}/>
      </button>)}</div>
      <div className="bannerTabs">Баннер
        <button type="button" aria-pressed={!showRecent} onClick={()=>setRecent(false)}>Коллекция</button>
        <button type="button" aria-pressed={showRecent} disabled={!recent.length} onClick={()=>setRecent(true)}>Из истории · {recent.length}</button>
      </div>
      <div className="bannerChoices">{backgrounds.filter(id=>find(id)).map(id=><button type="button" key={id} title={find(id).title} aria-pressed={banner===id} onClick={()=>change({banner:id})}><Art item={find(id)} wide loading="lazy"/></button>)}</div>
      <div className="colorChoices">Цвет
        {['#ff503c','#ffbe55','#68dfbc','#56b3fa','#ab90ff','#fa83ac'].map(color=><button key={color} type="button" aria-pressed={accent===color} aria-label={'Цвет '+color} style={{background:color}} onClick={()=>change({accent:color})}/>)}
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy || !name.trim()}>{create?<UserRoundPlus size={18}/>:<Check size={18}/>}{create?'Создать профиль':'Сохранить'}</button>
      {!create && <button className="plain" type="button" onClick={()=>socket.emit('transfer')}><MonitorSmartphone size={19}/>Подключить устройство</button>}
    {transfer && <div>
      <p>Личная одноразовая ссылка для входа в профиль действует 10 минут.</p>
      <input className="field" value={transfer} readOnly onFocus={e=>e.target.select()}/>
    </div>}
    </div>
  </form>
}

function UploadPanel({item:record,initial}){
  const {state,find}=useFrame()
  const [season,changeSeason]=useState(record?.id)
  const item=useRelease(find(season)||record)
  const [choice,choose]=useState(initial==='legacy'?undefined:initial)
  const savedIndex=item?defaultEpisode(item,state):0
  const index=choice??(savedIndex==='legacy'?0:savedIndex)
  const {auth,notify,close}=useFrame()
  const [file,setFile]=useState(null)
  const [progress,setProgress]=useState(null)
  const [error,setError]=useState('')
  const xhr=useRef()
  useEffect(()=>()=>xhr.current?.abort(),[])
  function submit(e){
    e.preventDefault()
    if(!file || progress!==null) return
    const params = new URLSearchParams({title:file.name.replace(/\.[^.]+$/,''),link:item?.id||''})
    if(item && index!=='legacy')params.set('episode',String(index))
    const req=xhr.current=new XMLHttpRequest()
    req.open('POST','/api/video?'+params)
    req.setRequestHeader('x-group',auth.group)
    req.setRequestHeader('x-token',auth.token)
    req.upload.onprogress=evt=>setProgress(Math.round(evt.loaded/file.size*100))
    function fail(){
      setProgress(null)
      setError(req.status===409?'К фильму уже добавлен файл':'Проверьте соединение и формат файла')
    }
    req.onerror=fail
    req.onload=()=>{
      if(req.status!==200) return fail()
      notify('Видео в общей библиотеке')
      close()
    }
    setProgress(0)
    setError('')
    req.send(file)
  }
  return <form className="pad upload" onSubmit={submit}>
    <h2>{item?item.title:'Добавить видео'}</h2>
    {item && <div className="viewerMenu detailChoices">
      <SeasonSelect item={item} onChange={id=>{changeSeason(id);choose(null)}}/>
      <EpisodeSelect item={item} index={index==='legacy'?0:index} onChange={choose}/>
    </div>}
    <label className="drop"><FileVideo size={40}/><strong>{file?.name||'Выберите видео'}</strong>
      <small>MP4, WebM, OGV, MOV · до 20 ГБ</small>
      <input type="file" aria-label="Выберите видео" disabled={progress!==null} accept="video/mp4,video/webm,video/ogg,video/quicktime" onChange={e=>setFile(e.target.files[0])}/>
    </label>
    <p>Файл сохранится на сервере Frame и будет доступен вашей компании.</p>
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={!file || progress!==null || item?.loading}><Upload size={19}/>{progress===null?'Загрузить':progress+'%'}</button>
  </form>
}

function Events(){
  const {state}=useFrame()
  return <div className="pad">
    <h2>Уведомления</h2>
    {!state.events.length && <p>Новых событий пока нет</p>}
    {state.events.map((event,i)=><div className="event" key={i}><Avatar person={event}/><div>
      <b>{event.name}</b> · {event.message}<small>{new Date(event.at).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'})}</small>
    </div></div>)}
  </div>
}

function EpisodePicker({item,current,source}){
  const {play,view,close}=useFrame()
  const episodes=item.episodes
  const count=episodes.length
  const size=20
  const [page,go]=useState(Math.floor(Math.max(0,episodes.findIndex((e,i)=>(e.index??i)===current))/size))
  useEffect(()=>{
    const at=episodes.findIndex((e,i)=>(e.index??i)===current)
    if(at>=0)go(Math.floor(at/size))
  },[current,episodes])
  const start=page*size
  return <section className="episodePicker">
    {count>size && <div className="episodeRanges">
      {Array.from({length:Math.ceil(count/size)},(_,index)=>{
        const first=index*size
        const last=Math.min(count-1,first+size-1)
        return <button key={index} aria-pressed={page===index} onClick={()=>go(index)}>
          {episodes[first].number??first+1}–{episodes[last].number??last+1}
        </button>
      })}
    </div>}
    <div className="episodeGrid">{episodes.slice(start,start+size).map((ep,i)=>{
      const index=ep.index??start+i
      return <button key={index} aria-pressed={current===index} title={ep.name||undefined} onClick={()=>view?.room?close():play(item,false,index,index===current?source:undefined)}>
        {isPart(item)?'Часть':'Серия'} {ep.number??index+1}
      </button>
    })}</div>
  </section>
}

function Details({item:record,initial,initialSource}){
  const {open,play,state,find,auth,notify}=useFrame()
  const [season,setSeason]=useState(record.id)
  const [choice,choose]=useState(initial??null)
  const [source,select]=useState(initialSource||'')
  const [attempt,retry]=useState(0)
  const item=useRelease(find(season)||record,attempt)
  const savedEpisode=defaultEpisode(item,state)
  const index=choice??(savedEpisode==='legacy'||item.episodes?.length&&!episodeAt(item,savedEpisode)?item.episodes?.[0]?.index??0:savedEpisode)
  const selected=selectVariant(item,index,source,state,false,!!window.frameWindow)
  const options=variants(item,index,selected?.id,!!window.frameWindow)
  const legacy=filesFor(item,'legacy')[0]
  function change(index){
    choose(index)
    select('')
  }
  async function bind(){
    const response=await fetch('/api/video/bind',{method:'POST',
      headers:{'Content-Type':'application/json','x-group':auth.group,'x-token':auth.token},
      body:JSON.stringify({fileId:legacy.id,episode:index})
    }).catch(()=>null)
    notify(response?.ok?'Файл привязан к выпуску':'Не удалось привязать файл')
  }
  const available=item.episodes?.length||0
  return <>
    <div className="detailArt"><Art item={item} wide/></div>
    <div className="pad">
      <h2>{item.title}</h2><Meta item={item}/>
      <p className="overview">{item.description}</p>
      {item.provider==='START' && <p className="provider">START · Нужна подписка Premium</p>}
      {item.provider && !item.externalOnly && <p className="provider">{item.loading?'Загрузка серий…':item.unavailable?'Серии недоступны':item.animeVost?
        'AnimeVost · '+available+' серий / AniLibria · '+item.episodes.filter(e=>e.streams.length).length:
        item.provider+(available>1?' · доступно '+available:'')}</p>}
      {item.type==='Сериалы'&&!available&&!item.loading && <p>Подтверждённого списка серий нет. {item.rezkaId?'Выбор выпуска доступен у поставщика.':''}</p>}
      <div className="viewerMenu detailChoices">
        <SeasonSelect item={item} onChange={id=>{setSeason(id);change(null)}}/>
        <EpisodeSelect item={item} index={index} onChange={change}/>
        <SourceSelect options={options} selected={selected?.id} onChange={select}/>
      </div>
      {item.unavailable && <button className="plain" onClick={()=>retry(attempt+1)}>Повторить загрузку серий</button>}
      {episodeAt(item,index)?.name && <p className="episodeName">{episodeAt(item,index).name}</p>}
      {available>1 && <EpisodePicker key={item.id} item={item} current={index} source={source}/>}
      {!item.loading && <Actions item={item} index={index} source={source} showType/>}
      {legacy && <div className="legacy">
        <button className="plain" onClick={()=>play(item,false,'legacy','file:'+legacy.id)}>Файл без номера</button>
        {index!=='legacy' && episodeAt(item,index) && <button className="plain" onClick={bind}>Привязать к выпуску {numberOf(index)}</button>}
      </div>}
      {!available && (item.externalOnly || item.trailer || item.unavailable) && <VideoChoices item={item} episode={index}/>}
      {!filesFor(item,index).length && !item.ext && <button className="plain" onClick={()=>open('upload',item,index)}><Upload size={17}/>Добавить свой файл</button>}
    </div>
  </>
}

function Swipe({item,next,onVote}){
  const ref = useRef()
  const pointer = useRef()
  const moving = useRef(false)
  const [side,setSide]=useState(0)
  function vote(like){
    if(moving.current) return
    moving.current=true
    const dir=like?1:-1
    setSide(dir)
    const el=ref.current
    const animation=el.animate([
      {transform:getComputedStyle(el).transform,opacity:1},
      {transform:'translateX('+dir*125+'%) rotate('+dir*18+'deg)',opacity:0}
    ],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:220,fill:'forwards',easing:'cubic-bezier(.4,0,.8,.55)'})
    animation.onfinish=()=>onVote(like)
  }
  useEffect(()=>{
    function key(e){
      if(e.key==='ArrowRight' || e.key==='ArrowLeft') vote(e.key==='ArrowRight')
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  function reset(){
    pointer.current=null
    ref.current.style.transform=''
    ref.current.style.transition=''
    setSide(0)
  }
  function drag(e){
    if(pointer.current==null || moving.current) return
    const dx=e.clientX-pointer.current
    ref.current.style.transform='translateX('+dx+'px) rotate('+dx/18+'deg)'
    setSide(Math.abs(dx)>25 ? Math.sign(dx) : 0)
  }
  return <>
    <div className="deck">
      {next && <div className="under"><Art item={next}/></div>}
      <div className="swipeCard" ref={ref}
        onPointerDown={e=>{
          if(moving.current) return
          e.currentTarget.setPointerCapture(e.pointerId)
          pointer.current=e.clientX
          ref.current.style.transition='none'
        }} onPointerMove={drag} onPointerCancel={reset}
        onPointerUp={e=>{
          if(pointer.current===null) return
          const dx=e.clientX-pointer.current
          if(Math.abs(dx)>60) vote(dx>0)
          else reset()
        }}>
        <Art item={item}/>
        <div className="swipeTitle"><h2>{item.title}</h2><Meta item={item}/></div>
        {!!side && <span className={'stamp '+(side>0?'like':'')}>{side>0?<Heart fill="currentColor"/>:<X/>}</span>}
      </div>
    </div>
    <div className="voteButtons">
      <Icon title="Пропустить" onClick={()=>vote(false)}><X size={29}/></Icon>
      <Icon title="Нравится" onClick={()=>vote(true)}><Heart fill="currentColor" size={27}/></Icon>
    </div>
  </>
}

function Picker(){
  const {state,me,socket,find,play,join,close,open}=useFrame()
  const r=state.round
  if(!r || (!r.match && !r.members.includes(me.id))) return <div className="pad">
    <h2>Что смотрим сегодня?</h2>
    <button className="primary" onClick={()=>join()}>Войти в подбор</button>
  </div>
  const match=find(r.match)
  const shared=match&&canShare(match,defaultEpisode(match,state),state)
  const votes=r.votes[me.id] || {}
  const queue=r.deck.filter(id=>find(id)&&!Object.hasOwn(votes,id))
  const complete=r.members.every(id=>Object.keys(r.votes[id]).length===r.deck.length)
  const members=state.members.filter(m=>r.members.includes(m.id))
  return <div className="picker">
    <h2>{match?'Есть совпадение!':'Что смотрим сегодня?'}</h2>
    <div className="participants">
      <div>{members.map(m=><Avatar key={m.id} person={m} size={29}/>)}</div>
      <Invite compact mode="pick"/>
    </div>
    {match?<div className="matched">
      <div className="matchPicture"><Art item={match} wide/><Heart size={46} fill="currentColor"/></div>
      <h2>{match.title}</h2><Meta item={match}/>
      <button className="primary" onClick={()=>play(match,shared)}><Play fill="currentColor" size={19}/>{match.trailer?'Смотреть трейлер вместе':!shared?'Открыть фильм':'Смотреть вместе'}</button>
      {match.trailer && <button className="plain" onClick={()=>open('upload',match)}><Upload size={17}/>Добавить свой файл</button>}
      <button className="plain" onClick={()=>join(r.id)}><RotateCcw size={17}/>Новый подбор</button>
    </div>:<>
      {queue.length?<Swipe key={r.id+queue[0]} item={find(queue[0])} next={find(queue[1])} onVote={like=>{
        socket.emit('vote',{round:r.id,id:queue[0],like})
      }}/>:<div className="finished">
        <Heart size={40}/>
        <h2>{members.length<2?'Ждём друзей':complete?'Пока без совпадений':'Ждём голоса друзей'}</h2>
        <p>Понравилось · {Object.values(votes).filter(Boolean).length}</p>
        <button className="glass" onClick={()=>join(r.id)}><RotateCcw size={17}/>Новый подбор</button>
      </div>}
      <div className="pickFoot">
        <span>{Math.min(r.deck.length,r.deck.length-queue.length+1)} из {r.deck.length}</span>
        <button onClick={()=>{socket.emit('leaveRound',r.id);close()}}>Выйти из подбора</button>
      </div>
    </>}
  </div>
}

export function Panels({panel}){
  const {close,find}=useFrame()
  const {kind,id}=panel
  const windows={
    profile:['Профиль',<Profile/>],events:['Уведомления',<Events/>],pick:['Подбор',<Picker/>],
    search:['Поиск',<SearchPanel/>],upload:['Добавление видео',<UploadPanel item={find(id)} initial={panel.episode}/>],
    details:['О фильме',<Details item={find(id)} initial={panel.episode} initialSource={panel.source}/>]
  }
  const [title,content]=windows[kind]
  return <Modal key={kind} title={title} className={kind+'Dialog'} onClose={close}>{content}</Modal>
}
