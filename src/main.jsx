import React, {useEffect, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {io} from 'socket.io-client'
import {ArrowRight} from 'lucide-react'
import '@fontsource-variable/manrope'
import {catalog,recommend} from '../catalog'
import {defaultEpisode,releasesFor,selectVariant} from '../media'
import {Frame} from './ui'
import {Header,Home,Library} from './Home'
import {Friends,Panels} from './Panels'
import {Player} from './Player'
import './style.css'
import './profile.css'
import {gsap} from 'gsap'
import './cinema.css'
import {defaults,themes} from '../preferences'
import './finish.css'
import {Settings} from './Settings'
import {playable} from '../media'

if(window.frameWindow)document.documentElement.classList.add('desktopFrame')
const params = new URLSearchParams(location.hash.slice(1))
const invite = params.get('invite')
const transfer = params.get('transfer')
const stored = localStorage.getItem('frame.'+(invite||localStorage.getItem('frame.active')))
const root=createRoot(document.getElementById('root'))

function Gate({invalid=false}){
  const [name,setName]=useState('')
  return <form className="gate" onSubmit={e=>{e.preventDefault(); if(name.trim()) start(name)}}>
    <img alt="" width="58" src="/frame.svg"/>
    <h2>{invalid?'Ссылка недоступна':'Войти в компанию'}</h2>
    {invalid ? <a href="/">На главную</a> : <>
      <input className="field" placeholder="Ваше имя" autoFocus maxLength="32" value={name} onChange={e=>setName(e.target.value)}/>
      <button className="primary" disabled={!name.trim()}>Войти в Frame<ArrowRight size={18}/></button>
    </>}
  </form>
}

async function start(name){
  try{
    let auth
    if(stored && !transfer) auth=JSON.parse(stored)
    else {
      const result=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,invite,transfer})})
      if(!result.ok) throw new Error()
      auth=await result.json()
    }
    history.replaceState(null,'','/')
    localStorage.setItem('frame.'+auth.group,JSON.stringify(auth))
    localStorage.setItem('frame.active',auth.group)
    const socket=io({auth,autoConnect:false})
    root.render(<App socket={socket} auth={auth}/>)
  }catch{root.render(<Gate invalid/>)}
}

function App({socket,auth}){
  const [state,setState]=useState(null)
  const [collection,setCollection]=useState(null)
  const [catalogStatus,setStatus]=useState('')
  async function refreshCatalog(){
    setStatus('Загрузка…')
    try{
      const response=await fetch('/api/catalog',{method:'POST',headers:{'x-group':auth.group,'x-token':auth.token}})
      const result=await response.json()
      setStatus(response.ok?'AniLibria · проверено релизов: '+result.count:result.error)
    }catch{setStatus('Сервер каталога недоступен')}
  }
  const [page,setPage]=useState('home')
  const [panel,setPanel]=useState(null)
  const [mini,setMini]=useState(false)
  const [view,setView]=useState(null)
  const [toast,setToast]=useState('')
  const [offline,setOffline]=useState(false)
  const [origin,setOrigin]=useState(location.origin)
  const [preview,setPreview]=useState(null)
  const prefs=React.useMemo(()=>({...defaults,next:localStorage.getItem('frame.next')!=='off',...state?.preferences,...preview}),[state?.preferences,preview])
  function savePrefs(patch){
    setState(old=>({...old,preferences:{...old.preferences,...patch}}))
    socket.emit('preferences',patch)
  }
  useEffect(()=>{
    const root=document.documentElement
    const theme=themes[prefs.theme]||themes.frame
    root.dataset.theme=prefs.theme
    window.frameWindow?.caption(prefs.theme==='day')
    root.dataset.poster=prefs.poster
    root.classList.toggle('reduce',prefs.reduce)
    for(const [k,v] of Object.entries(theme))root.style.setProperty('--'+k,v)
    const accent=prefs.accent||theme.accent
    root.style.setProperty('--accent',accent)
    const rgb=accent.slice(1).match(/../g)?.map(x=>parseInt(x,16))||[]
    root.style.setProperty('--on-accent',rgb[0]*.299+rgb[1]*.587+rgb[2]*.114>152?'#101418':'white')
    const wall=prefs.wall==='custom'?prefs.customPreview||localStorage.getItem('frame.wall.'+state?.id):prefs.wall?'/art/'+prefs.wall+'-wide.jpg':''
    root.style.setProperty('--wall',wall?'url("'+wall+'")':'none')
    root.style.setProperty('--dim-wall',String(prefs.dark/100))
    root.style.setProperty('--blur-wall',prefs.blur+'px')
    root.classList.toggle('wallpaper',!!wall)
  },[prefs,state?.id])
  const clock=useRef(0)
  const timeout=useRef()
  const restored=useRef(false)
  const watching=useRef()
  const lastMatch=useRef()
  useEffect(()=>{
    if(!state || prefs.reduce) return
    const motion=gsap.matchMedia()
    motion.add('(prefers-reduced-motion: no-preference)',()=>{
      const sections=gsap.utils.toArray('.shelf')
      const observer=new IntersectionObserver(entries=>{
        for(const entry of entries){
          if(!entry.isIntersecting) continue
          observer.unobserve(entry.target)
          gsap.fromTo(entry.target,{opacity:0.55,y:12},{opacity:1,y:0,duration:0.24,ease:'power2.out',clearProps:'transform,opacity'})
        }
      },{rootMargin:'60px'})
      sections.forEach(el=>observer.observe(el))
      return ()=>{observer.disconnect();gsap.killTweensOf(sections)}
    })
    return ()=>motion.revert()
  },[page,!!state,prefs.reduce])
  function notify(message){
    clearTimeout(timeout.current)
    setToast(message)
    timeout.current=setTimeout(()=>setToast(''),2700)
  }
  function open(kind,item,episode,source){setPanel({kind,id:item?.id,episode,source})}
  function showTitle(item,episode,source){
    setMini(false)
    if(!view?.room)setView(null)
    open('details',item,episode,source)
  }
  function close(){setPanel(null)}
  function go(tab,collection=null){
    setCollection(collection)
    close()
    setPage(tab)
    window.scrollTo(0,0)
  }
  function join(previous){
    socket.emit('joinRound',previous)
    open('pick')
  }
  function activate(profile){
    localStorage.setItem('frame.'+profile.group,JSON.stringify(profile))
    location.reload()
  }
  function play(item,shared=false,episode,source,autoplay=false){
    if(!item)return
    if(!autoplay)setMini(false)
    if(watching.current && !shared){socket.emit('leave');watching.current=null}
    const index=episode??defaultEpisode(item,state)
    const choice=selectVariant(item,index,source,{...state,preferences:prefs},shared,!!window.frameWindow)
    close()
    if(shared){
      const room=state.room
      if(room?.item===item.id && state.watching.length && !watching.current){
        socket.emit('watch',{id:item.id,join:room.id})
        return
      }
      if(item.animeId && !item.episodes && !choice?.controlled){
        open('details',item,index)
        return
      }
      if(!choice?.controlled){
        notify('Для совместного просмотра выберите управляемый источник')
        open('details',item,index)
        return
      }
      const data={id:item.id,episode:index,source:choice.id}
      if(watching.current && room){
        socket.emit('episode',{...data,room:room.id,revision:room.revision,autoplay})
      }else socket.emit('watch',data)
    }else{
      setView({id:item.id,episode:index,source:source||choice?.id})
    }
  }
  function minimizePlayer(){
    if(document.fullscreenElement) document.exitFullscreen().catch(()=>{})
    window.frameWindow?.fullscreen(false)
    setMini(true)
    go('home')
  }
  function stop(){
    setMini(false)
    if(watching.current) socket.emit('leave')
    watching.current=null
    setView(null)
  }

  useEffect(()=>{
    function calibrate(){
      const start=Date.now()
      socket.emit('clock',time=>{clock.current=time-(start+Date.now())/2})
    }
    socket.on('connect',()=>{
      setOffline(false)
      calibrate()
      if(watching.current) socket.emit('watch',watching.current)
    })
    socket.on('disconnect',()=>setOffline(true))
    socket.on('network',ip=>{
      if(['127.0.0.1','localhost'].includes(location.hostname)) {
        const url=new URL(location.origin)
        url.hostname=ip
        setOrigin(url.origin)
      }
    })
    socket.on('occupied',()=>{
      watching.current=null
      setView(null)
      go('friends')
      notify('Комната занята. Можно присоединиться к просмотру.')
    })
    socket.on('connect_error',err=>{
      setOffline(true)
      if(err.message==='Профиль недоступен'){
        localStorage.removeItem('frame.'+auth.group)
        location.replace('/')
      }
    })
    function receiveRoom({room,watching:members}){
      if(room && members.some(m=>m.socket===socket.id)){
        watching.current={id:room.item,join:room.id,episode:room.episode,source:room.source}
        setView(old=>old?.room===room.id && old.revision===room.revision?old:{
          id:room.item,room:room.id,revision:room.revision,episode:room.episode,source:room.source
        })
      }
    }
    socket.on('presence',data=>{
      setState(old=>old?{...old,...data}:old)
      receiveRoom(data)
    })
    socket.on('unavailable',message=>{
      if(!watching.current||message==='Комната уже закрыта'){
        watching.current=null
        setView(null)
      }
      notify(message)
    })
    socket.on('state',data=>{
      setState(old=>{
        if(old && old.id===data.id){
          for(const field of ['saved','files']){
            if(JSON.stringify(old[field])===JSON.stringify(data[field]))data[field]=old[field]
          }
        }
        return data
      })
      receiveRoom(data)
      if(!restored.current){
        restored.current=true
        const key='frame.profiles.'+auth.group
        const profiles=JSON.parse(localStorage.getItem(key)||'{}')
        profiles[data.id]=auth
        localStorage.setItem(key,JSON.stringify(profiles))
        if(params.get('open')==='pick') join()
        if(params.get('open')==='room'){
          const requested=params.get('room')
          if(data.room && data.watching.length && (!requested||requested===data.room.id)){
            socket.emit('watch',{id:data.room.item,join:data.room.id})
          }else notify('Комната уже закрыта')
        }
      }else if(data.round?.match && data.round.id!==lastMatch.current && data.round.members.includes(data.id)){
        open('pick')
      }
      lastMatch.current=data.round?.match && data.round.id
    })
    socket.on('sync',room=>setState(old=>old?.room?.id===room.id && old.room.revision===room.revision?{...old,room}:old))
    socket.on('resolution',resolutions=>setState(old=>({...old,resolutions})))
    socket.on('catalog',({at,items})=>setState(old=>({...old,updates:items,updatedAt:at})))
    socket.on('preferences',preferences=>setState(old=>({...old,preferences})))
    socket.on('position',({key,row,watched})=>setState(old=>{
      if(!old)return old
      const progress={...old.progress}
      if(row.completed)delete progress[row.id]
      else progress[row.id]=row
      return {...old,progress,watched:watched||old.watched,positions:{...old.positions,[key]:row},last:{...old.last,[row.id]:row}}
    }))
    const timer=setInterval(()=>{if(socket.connected) calibrate()},30000)
    const flush=()=>{
      window.dispatchEvent(new Event('frame:persist'))
      if(!socket.connected)return window.frameWindow?.flushed()
      socket.timeout(950).emit('flush',()=>window.frameWindow?.flushed())
    }
    window.addEventListener('frame:flush',flush)
    socket.connect()
    return ()=>{window.removeEventListener('frame:flush',flush);clearInterval(timer);socket.removeAllListeners();socket.disconnect()}
  },[])

  const items=React.useMemo(()=>{
    const files=state?.files||[]
    const attached=new Set(files.map(f=>f.link))
    const local=files.filter(file=>!file.link || !catalog.some(item=>item.id===file.link))
    const combined=new Map(catalog.map(entry=>[entry.id,entry]))
    for(const entry of state?.updates||[])combined.set(entry.id,{...combined.get(entry.id),...entry})
    return [...local,...combined.values()].map(entry=>entry.ext||attached.has(entry.id)?releasesFor(entry,files):entry)
  },[state?.files,state?.updates])
  const index=React.useMemo(()=>new Map(items.map(item=>[item.id,item])),[items])
  const tasteKey=React.useMemo(()=>JSON.stringify(state?.members.map(m=>m.tastes)),[state?.members])
  const ranked=React.useMemo(()=>state?recommend(items.filter(f=>!f.externalOnly),state.members,state.saved):[],
    [items,tasteKey,state?.saved])
  if(!state) return <div className="gate"><img src="/frame.svg" alt="Frame" width="56"/>{offline?'Подключаемся…':''}</div>
  const me=state.members.find(person=>person.id===state.id)
  const find=id=>index.get(id)
  const visible={...state,preferences:prefs,saved:state.saved.filter(id=>find(id))}
  const shown=items.filter(item=>(prefs.showUnavailable||playable(item))&&(!prefs.minimum||Number(state.resolutions?.[item.id])>=prefs.minimum))
  const ctx={mini,setMini,minimizePlayer,collection,catalogStatus,refreshCatalog,prefs,savePrefs,preview,setPreview,page,go,socket,auth,origin,showTitle,panel,view,state:visible,me,items:shown,find,ranked,play,join,open,close,notify,clock,activate}
  return <Frame.Provider value={ctx}>
    
    <Header/>
    <div id="frameScroll"><main id="frameContent" key={page}>
      {page==='settings'?<Settings/>:page==='home'?<Home/>:page==='friends'?<Friends/>:<Library saved={page==='saved'}/>}
    </main></div>
    {panel && <Panels panel={panel}/>}
    {view && find(view.id) && <Player item={find(view.id)} view={view} stop={stop}/>}
    {(offline || toast) && <div role="status" className="toast">{offline?'Восстанавливаем соединение…':toast}</div>}
  </Frame.Provider>
}

if(invite && !stored && !transfer) root.render(<Gate/>)
else start()
