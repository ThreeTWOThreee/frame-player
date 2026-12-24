import {canShare,defaultEpisode,editionKey,episodic,isPart,numberOf,selectVariant} from '../media'
import React, { createContext, useContext, useEffect, useRef } from 'react'
import { Bookmark, Users, Play, Star, X, Clapperboard, Link2, Check } from 'lucide-react'

export const Frame = createContext(null)
export const useFrame = () => useContext(Frame)

export function Icon({title,children,className='',...props}) {
  return <button aria-label={title} title={title} className={'icon '+className} {...props}>{children}</button>
}

export function Avatar({person, size=38}) {
  const src=typeof person.avatar==='number'?'/art/user'+person.avatar+'.jpg':person.avatar
  return <img className="avatar" width={size} height={size} alt={person.name} src={src} />
}

export function Art({item, wide=false, ...props}) {
  const src = wide ? item.wide : item.poster
  const [failed,setFailed]=React.useState(null)
  return src && failed!==src ? <img src={src} alt="" draggable="false" decoding="async" onError={()=>setFailed(src)} {...props}/> :
    <div className="missing"><Clapperboard size={42}/><strong>{item.title}</strong></div>
}

export function Meta({item}) {
  return <div className="meta">
    {item.rating && <b><Star size={17} fill="currentColor"/>{item.rating.toFixed(1)}</b>}
    {[item.year,item.genre,item.duration].filter(Boolean).map(val=><span key={val}>{val}</span>)}
    {item.age && <small>{item.age}</small>}
  </div>
}

export function BookmarkButton({item}) {
  const {state,socket,notify} = useFrame()
  const saved = state.saved.includes(item.id)
  return <Icon className={'save glass'+(saved?' saved':'')} title={saved?'Убрать из списка':'Посмотрим потом'} aria-pressed={saved}
    onClick={()=>{
      socket.emit('bookmark',{id:item.id,save:!saved})
      notify(saved?'Удалено из списка':'Добавлено в «Посмотрим потом»')
    }}>
    <Bookmark fill={saved?'currentColor':'none'}/>
  </Icon>
}

export function Actions({item,index,source,showType=false}){
  const {play,state,view,close}=useFrame()
  if(view?.room && showType)return <button className="primary" onClick={close}>Вернуться в комнату</button>
  const episode=index??defaultEpisode(item,state)
  const variant=selectVariant(item,episode,source,state,false,!!window.frameWindow)
  const saved=variant && state.positions?.[editionKey(item,episode,variant.id)]
  const title=variant?.type==='search'?'Найти запись':saved&&!saved.completed?'Продолжить':
    item.trailer&&variant?.type!=='file'?'Трейлер':episodic(item)&&episode!=='legacy'?
      (isPart(item)?'Часть ':'Серия ')+numberOf(episode):'Смотреть'
  return <div className="actions">
    <button className="primary" onClick={()=>play(item,false,episode,source)}><Play size={19} fill="currentColor"/>{title}</button>
    {canShare(item,episode,state,source) && <button className="glass" onClick={()=>play(item,true,episode,source)}>
      <Users size={20}/><span><span className="together">Смотреть </span>вместе</span>
    </button>}
    <BookmarkButton item={item}/>
  </div>
}

export function Modal({children,className='',onClose,title}) {
  const ref = useRef()
  useEffect(()=>{
    const dialog = ref.current
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog ref={ref} aria-label={title} className={className} onCancel={onClose}
    onClick={e=>{if(e.target === ref.current) onClose()}}>
    <div className="dialogBody">
      <Icon title="Закрыть" className="close" onClick={onClose}><X size={21}/></Icon>
      {children}
    </div>
  </dialog>
}

export function Invite({mode='', compact=false}) {
  const {auth,origin,notify,state} = useFrame()
  const [copied,setCopied] = React.useState(false)
  const [manual,setManual] = React.useState(false)
  const url = origin+'/#invite='+auth.group+(mode?'&open='+mode:'')+(mode==='room'&&state.room?'&room='+state.room.id:'')
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      notify('Ссылка-приглашение скопирована')
      setTimeout(()=>setCopied(false),2200)
    } catch {setManual(true)}
  }
  if(manual) return <input className="field" readOnly aria-label="Ссылка на приглашение" onFocus={e=>e.target.select()} autoFocus value={url}/>
  return <button onClick={copy} className={compact?'plain':'glass'}>
    {copied?<Check size={18}/>:<Link2 size={18}/>}{copied?'Скопировано':compact?'Пригласить':'Пригласить друзей'}
  </button>
}
