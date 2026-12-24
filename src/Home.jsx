import {latestByTitle,numberOf,collapseSeasons,playable} from '../media'
import React,{useEffect,useRef,useState} from 'react'
import {matches,normalize} from '../catalog'
import { ArrowRight, Bell, ChevronDown, ChevronLeft, ChevronRight, Film, Heart, House, Search, Sparkles, Users, Bookmark, Play, MonitorPlay, Plus, Settings, Clapperboard, Tv, LibraryBig, UserRound } from 'lucide-react'
import {Actions,Art,Avatar,BookmarkButton,Icon,Meta,useFrame} from './ui'

const links = [
  ['home','Главная',House],['library','Библиотека',LibraryBig],['films','Фильмы',Clapperboard],
  ['series','Сериалы',Tv],['anime','Аниме',Sparkles],['saved','Посмотрим потом',Bookmark],
  ['friends','Друзья',Users],['profile','Профиль',UserRound]
]
const heroStories={
  'mf-solyaris':'Психолог Крис Кельвин прибывает на орбитальную станцию, где океан далёкой планеты оживляет воспоминания людей.',
  'mf-stalker':'Проводник ведёт двух путников через Зону к комнате, которая исполняет самые сокровенные желания.',
  'mf-ivan-vasilevich-menyaet-professiyu':'Машина времени соединяет квартиру инженера с палатами Ивана Грозного.',
  'mf-kurer':'После школы Иван устраивается курьером и знакомится с дочерью профессора. Впереди лето, первая любовь и взрослая жизнь.',
  'mf-kin-dza-dza':'Случайная встреча в Москве отправляет прораба и студента на пустынную планету Плюк.'
}
const featuredIds = ['mf-solyaris','mf-stalker','mf-ivan-vasilevich-menyaet-professiyu','mf-kurer','mf-kin-dza-dza']

export function Header() {
  const {page,go,me,open,state,auth} = useFrame()
  const [lastRead,setLastRead]=useState(Number(localStorage.getItem('frame.read.'+auth.group)))
  return <header>
    <div className="topline wrap">
      <button className="brand" onClick={()=>go('home')}><img src="/frame.svg" alt=""/>Frame</button>
      <nav aria-label="Разделы">{links.map(([key,title,Symbol])=><button key={key} title={title} aria-label={title} className={page===key?'current':''} onClick={()=>key==='profile'?open('profile'):go(key)}>
        <Symbol size={21}/><span>{key==='saved'?'Позже':title}</span>
      </button>)}</nav>
      <div className="tools">
        <Icon title="Настройки" onClick={()=>go('settings')}><Settings/></Icon>
        <Icon title="Поиск" onClick={()=>open('search')}><Search/></Icon>
        <Icon title="Уведомления" className={state.events[0]?.at>lastRead?'unread':''} onClick={()=>{
          const time = state.events[0]?.at || Date.now()
          localStorage.setItem('frame.read.'+auth.group,time)
          setLastRead(time)
          open('events')
        }}><Bell/></Icon>
        <span className="divider"/>
        <button aria-label="Мой профиль" title={me.name} className="profile" onClick={()=>open('profile')}>
          <Avatar person={me}/><ChevronDown size={16}/>
        </button>
      </div>
    </div>
  </header>
}

function Hero() {
  const {find,open} = useFrame()
  const [index,select]=useState(0)
  const touch=useRef(0)
  const features=featuredIds.filter(id=>find(id))
  if(!features.length)return null
  const item = find(features[index]||features[0])
  const change = step => select((index+step+features.length)%features.length)
  return <section className={'hero slide-'+item.id}
    onTouchStart={e=>{touch.current=e.touches[0].clientX}}
    onTouchEnd={e=>{
      const dx = e.changedTouches[0].clientX-touch.current
      if(Math.abs(dx)>65) change(dx<0?1:-1)
    }}>
    <div className="backdrop"><Art key={item.id} item={item} wide fetchPriority="high"/></div>
    <div className="wrap heroContent">
      <div key={item.id} className="heroText">
        <div className="pick"><Sparkles size={17} fill="currentColor"/>Выбор Frame · Полный фильм</div>
        <h1 className={item.title.length>20?'long':''}><button onClick={()=>open('details',item)}>{item.title}</button></h1>
        <Meta item={item}/>
        <p>{item.description||heroStories[item.id]}</p>
        <Actions item={item}/>
      </div>
      <div className="carousel">
        <Icon title="Предыдущий фильм" onClick={()=>change(-1)}><ChevronLeft/></Icon>
        <div className="dots">
          {features.map((id,i)=><button key={id} aria-label={find(id).title} aria-pressed={index===i} onClick={()=>select(i)}/>)}
        </div>
        <Icon title="Следующий фильм" onClick={()=>change(1)}><ChevronRight/></Icon>
      </div>
    </div>
  </section>
}

function Tonight(){
  const {join,state,find,me,play} = useFrame()
  const round = state.round
  const match=round?.match && find(round.match)
  const room = state.watching.length && state.room ? find(state.room.item) : null
  return <>
    <button className="tonight" onClick={()=>join()}>
      <div className="fan" aria-hidden="true">
        <img src="/art/drive.jpg" alt=""/>
        <img src="/art/grand.jpg" alt=""/>
        <img src="/art/dune.jpg" alt=""/>
        <i><Heart fill="currentColor" size={23}/></i>
      </div>
      <div className="tonightText">
        <h2>Что смотрим сегодня?</h2>
        <span>{match?'Совпадение! '+match.title:round?'В подборе · '+round.members.length:'Совместный подбор фильмов с друзьями'}</span>
      </div>
      <div className="cta">{match?'К совпадению':round?round.members.includes(me.id)?'Продолжить':'Присоединиться':'Начать подбор'}<ArrowRight size={19}/></div>
    </button>
    {room && <button className="roomBar" onClick={()=>play(room,true)}>
      <MonitorPlay/> В комнате · {room.title}<span>Войти</span><ArrowRight size={18}/>
    </button>}
  </>
}

export function Tile({item,wide=false,progress}) {
  const {open,play}=useFrame()
  return <article className={'tile '+(wide?'wide':'')}>
    <button className="poster" onClick={()=>progress?play(item,false,progress.episode,progress.sourceId):open('details',item)} aria-label={item.title}>
      <Art item={item} wide={wide} loading="lazy"/>
      {item.rating && !wide && <b className="rating">{item.rating.toFixed(1)}</b>}
      <span className="tilePlay"><Play fill="currentColor" size={21}/></span>
      {progress && <span className="bar"><span style={{width:progress.time/progress.duration*100+'%'}}/></span>}
    </button>
    <BookmarkButton item={item}/>
    <button className="tileTitle" onClick={()=>open('details',item)}>{item.title}</button>
    <small>{[item.year,progress?.rutube?'Rutube':item.trailer?'Трейлер':item.externalOnly?item.genre:item.provider||item.genre,progress && (item.episodes?.length>1||item.animeId)?(item.seasons?.length>1?'Сезон '+item.season+' · ':'')+'Серия '+numberOf(progress.episode):item.duration].filter(Boolean).join(' · ')}</small>
  </article>
}

function Shelf({title,list,history=false,wide=false,all}) {
  const {state,go} = useFrame()
  const ref=useRef()
  const [edge,setEdge]=useState({start:true,end:false})
  function check() {
    const el=ref.current
    if(!el)return
    setEdge({start:el.scrollLeft<2,end:el.scrollLeft+el.clientWidth>=el.scrollWidth-2})
  }
  useEffect(()=>{
    const observer=new ResizeObserver(check)
    observer.observe(ref.current)
    return ()=>observer.disconnect()
  },[list.length])
  function move(direction) {
    const el=ref.current
    if(!el?.firstElementChild)return
    const width=el.firstElementChild.offsetWidth + parseFloat(getComputedStyle(el).gap)
    el.scrollBy({left:width*Math.round(el.clientWidth/width)*direction})
  }
  return <section className="shelf">
    <div className="rowTitle"><h2>{title}</h2>
      {all && <button className="openShelf" onClick={()=>go('library',{title,ids:all.map(f=>f.id)})}>Все <ChevronRight size={17}/></button>}
      {!(edge.start && edge.end) && <div className="arrows">
        <Icon title="Назад" disabled={edge.start} onClick={()=>move(-1)}><ChevronLeft size={20}/></Icon>
        <Icon title="Вперёд" disabled={edge.end} onClick={()=>move(1)}><ChevronRight size={20}/></Icon>
      </div>}
    </div>
    <div ref={ref} onScroll={check} className={'rail '+(wide?'panorama':'')}>
      {list.map(item=><Tile key={item.id} item={item} wide={wide} progress={history && state.progress[item.id]}/>)}
    </div>
  </section>
}

export function Home(){
  const {state,ranked,items,find}=useFrame()
  const history=latestByTitle(state.progress,find).map(p=>find(p.id)).filter(Boolean)
  const ids=new Set(items.map(item=>item.id))
  const other=collapseSeasons(ranked.filter(item=>ids.has(item.id)&&!item.trailer && !state.progress[item.id]))
  const classic=items.filter(entry=>entry.provider==='Мосфильм' && entry.type==='Фильмы')
  const shows=collapseSeasons(items.filter(entry=>entry.type==='Сериалы'))
  const animation=collapseSeasons(items.filter(entry=>entry.type==='Аниме'))
  return <>
    <Hero/>
    <div className="wrap homeBody">
      <Tonight/>
      {history.length>0 && <Shelf title="Продолжить просмотр" list={history} wide history/>}
      {other.length>0 && <Shelf title="Для вашей компании" list={other.slice(0,15)} all={other}/>}
      {state.saved.length>0 && <Shelf title="Посмотрим потом" list={state.saved.map(find).filter(Boolean)}/>}
      <Shelf title="Классика на русском" wide list={classic.slice(0,20)} all={classic}/>
      <Shelf title="Сериалы" wide list={shows.filter(playable).slice(0,18)} all={shows}/>
      <Shelf title="Аниме" list={animation.filter(playable).slice(0,18)} all={animation}/>
      <Shelf title="Трейлеры" list={items.filter(entry=>entry.trailer)}/>
    </div>
  </>
}

export function Library({saved}) {
  const {state,items,find,go,open,page,collection} = useFrame()
  const category=({films:'Фильмы',series:'Сериалы',anime:'Аниме'})[page]
  const [filter,setFilter]=useState('Все')
  const [query,search]=useState('')
  const [limit,show]=useState(48)
  useEffect(()=>show(48),[filter,query])
  const needle=normalize(query)
  const sorted=React.useMemo(()=>items.filter(item=>!category||item.type===category)
    .sort((a,b)=>Number(!!a.trailer)-Number(!!b.trailer)),[items,category])
  const source=saved?state.saved.map(find).filter(Boolean):sorted
  const list=collapseSeasons(source.filter(item=>(
    filter==='Все' || (filter==='Смотреть'&&playable(item)) || item.type===filter || (filter==='Локальные' && item.file) || (filter==='Полные' && (item.file||!item.trailer && !item.externalOnly)) ||
    (filter==='Трейлеры' && item.trailer) || (filter==='На русском' && ['Мосфильм','AniLibria'].includes(item.provider)) ||
    (filter==='HDRezka' && item.rezka) || (filter==='AniLibria' && item.animeId)
  ) && (!needle || (item.searchText?item.searchText.includes(needle):matches(item,needle)))))
  return <div className="wrap subpage">
    <div className="rowTitle"><h1>{saved?'Посмотрим потом':collection?.title||category||'Библиотека'} <small>{list.length}</small></h1>
      {!saved && <button className="primary" onClick={()=>open('upload')}><Plus size={19}/>Добавить видео</button>}
    </div>
    {source.length>0 && <div className="filters">
      <div className="tabs">{['Все','Полные','Смотреть','На русском',...(!category||category==='Аниме'?['AniLibria']:[]),...(category!=='Аниме'?['HDRezka']:[]),'Трейлеры','Локальные'].map(name=>
        <button key={name} onClick={()=>setFilter(name)} className={filter===name?'active':''}>{name}</button>)}</div>
      <label className="searchField"><Search size={18}/><input aria-label="Поиск по названию" placeholder="Поиск по названию" value={query} onChange={e=>search(e.target.value)}/></label>
    </div>}
    {list.length ? <><div className="grid">{list.slice(0,limit).map(item=><Tile key={item.id} item={item}/>)}</div>
      {list.length>limit && <button className="glass moreItems" onClick={()=>show(limit+48)}>Показать ещё</button>}</> :
      <div className="empty">
        {source.length===0 ? <><Bookmark size={36}/><h2>Ваш общий список пока пуст</h2><button className="glass" onClick={()=>go('library')}>К библиотеке</button></> :
          <><Film size={36}/><h2>{query?'Ничего не найдено':'Здесь пока нет видео'}</h2>
            <button className="glass" onClick={()=>{setFilter('Все'); search('')}}>Сбросить фильтры</button></>}
      </div>}
  </div>
}
