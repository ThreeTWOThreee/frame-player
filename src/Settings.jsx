import React,{useEffect,useState} from 'react'
import {Palette,MonitorPlay,Keyboard,Library,Check,Plus,ChevronUp,ChevronDown,RefreshCw,RotateCcw,Play} from 'lucide-react'
import {groups,qualityNames,themes,usableKey} from '../preferences'
import {labels} from '../media'
import {useFrame,Icon} from './ui'

const tabs=[['look','Оформление',Palette],['watch','Воспроизведение',MonitorPlay],['keys','Управление',Keyboard],['sources','Каталог',Library]]
const gallery=[['','Однотонный'],['wall-city','Ночной город'],['wall-mountain','Горы'],['wall-forest','Холмы на рассвете'],['wall-sea','Побережье'],['wall-cinema','Кинозал']]
const iconNames={ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓'}
const keys={rewind:'Назад',forward:'Вперёд',fullscreen:'Полный экран'}
const names=Object.fromEntries(groups.sources.fallback.map(id=>[id,labels[id]]))

function ThemePreview({id,active,onClick}){
  const t=themes[id]
  return <button aria-label={t.name} className="themeCard" aria-pressed={active} onClick={onClick} style={{'--sample':t.accent}}>
    <div style={{background:t.bg,color:t.ink}}>
      <strong><img src="/frame.svg" alt=""/>Frame</strong>
      <div className="tinyHero"><b>Солярис</b><i style={{background:t.accent}}><Play size={8} fill="currentColor"/></i></div>
      <div className="tinyRail">{['drive','grand','blade','arcane'].map(n=><img key={n} alt="" src={'/art/'+n+'.jpg'}/>)}</div>
    </div>
    <span>{t.name}{active&&<Check size={17}/>}</span>
  </button>
}

export function Settings(){
  const {prefs,preview,setPreview,savePrefs,state,notify,refreshCatalog,catalogStatus}=useFrame()
  const [tab,setTab]=useState('look')
  const [editing,edit]=useState('')
  const [error,setError]=useState('')
  const [custom,setCustom]=useState(null)
  const wallKey='frame.wall.'+state.id
  function change(patch){setPreview(old=>({...old,...patch}))}
  function apply(){
    if(custom){
      try{localStorage.setItem(wallKey,custom)}
      catch{return setError('Недостаточно места для изображения')}
    }
    const {customPreview,...changes}=preview||{}
    savePrefs(changes)
    setPreview(null)
    setCustom(null)
    notify('Настройки сохранены')
  }
  function cancel(){
    setCustom(null)
    setPreview(null)
    setError('')
    edit('')
  }
  useEffect(()=>()=>setPreview(null),[])
  function upload(file){
    if(!file)return
    const img=new Image()
    const url=URL.createObjectURL(file)
    img.onload=()=>{
      URL.revokeObjectURL(url)
      const canvas=document.createElement('canvas')
      const scale=Math.min(1,1600/img.width,1000/img.height)
      canvas.width=img.width*scale
      canvas.height=img.height*scale
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
      const data=canvas.toDataURL('image/jpeg',.78)
      setCustom(data)
      change({wall:'custom',customPreview:data})
    }
    img.onerror=()=>{URL.revokeObjectURL(url);setError('Не удалось открыть изображение')}
    img.src=url
  }
  function select(key,label,values,asNumber=false){
    return <label className="prefRow">{label}<select aria-label={label} value={prefs[key]} onChange={event=>change({[key]:asNumber?Number(event.target.value):event.target.value})}>
      {Object.entries(values).map(([v,text])=><option key={v} value={v}>{text}</option>)}
    </select></label>
  }
  function check(key,label){
    return <label className="prefRow">{label}<input type="checkbox" checked={prefs[key]} onChange={e=>change({[key]:e.target.checked})}/></label>
  }
  function range(key,label,min,max,unit){
    return <label className="prefRow">{label}<span><input aria-label={label} type="range" min={min} max={max} value={prefs[key]} onChange={e=>change({[key]:Number(e.target.value)})}/><output>{prefs[key]}{unit}</output></span></label>
  }
  function bind(key,event){
    if(editing!==key)return
    event.preventDefault()
    if(event.code==='Escape'){edit('');setError('');return}
    if(!usableKey(event.code)||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return setError('Выберите букву, цифру или стрелку без модификаторов')
    const conflict=Object.keys(keys).find(k=>k!==key&&prefs[k]===event.code)
    if(conflict)return setError('Эта клавиша уже назначена на «'+keys[conflict]+'»')
    change({[key]:event.code})
    setError('')
    edit('')
  }
  function move(index,delta){
    const order=[...prefs.fallback]
    order.splice(index+delta,0,order.splice(index,1)[0])
    change({fallback:order})
  }
  return <section className="wrap subpage settingsPage">
    <h1>Настройки</h1>
    <div className="prefLayout">
      <aside>{tabs.map(([key,title,IconName])=><button key={key} aria-pressed={key===tab} onClick={()=>{setTab(key);edit('');setError('')}}><IconName size={19}/>{title}</button>)}</aside>
      <div className="prefBody">
        {tab==='look'&&<>
          <h2>Тема</h2>
          <div className="themeList">{Object.keys(themes).map(id=><ThemePreview key={id} id={id} active={prefs.theme===id} onClick={()=>change({theme:id,accent:''})}/>)}</div>
          <h2>Фон</h2>
          <div className="wallList">
            {gallery.map(([key,name])=><button key={key} title={name} aria-label={name} aria-pressed={prefs.wall===key} onClick={()=>change({wall:key})}>
              {key&&<img alt="" src={'/art/'+key+'-thumb.jpg'}/>}
              {prefs.wall===key&&<Check size={19}/>}
            </button>)}
            <label title="Своё изображение" className="customWall"><Plus size={23}/><input aria-label="Своё изображение" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>upload(e.target.files[0])}/></label>
          </div>
          {prefs.wall&&<div className="wallPreview"/>}
          {range('dark','Затемнение',0,95,'%')}
          {range('blur','Размытие',0,32,' px')}
          <label className="prefRow">Акцентный цвет<input type="color" value={prefs.accent||themes[prefs.theme].accent} onChange={e=>change({accent:e.target.value})}/></label>
          {select('poster','Размер постеров',{small:'Маленькие',normal:'Обычные',large:'Крупные'})}
          {check('reduce','Уменьшить движение')}
        </>}
        {tab==='watch'&&<>
          <h2>Воспроизведение</h2>
          {select('quality','Качество по умолчанию',qualityNames)}
          {select('voice','Озвучка',{auto:'Авто',AniLibria:'AniLibria',AnimeVost:'AnimeVost','Оригинал · русский':'Оригинал · русский'})}
          {select('speed','Скорость',{0.5:'0,5×',0.75:'0,75×',1:'1×',1.25:'1,25×',1.5:'1,5×',2:'2×'},true)}
          {check('rememberVolume','Запоминать громкость')}
          {check('next','Следующая серия автоматически')}
          {check('resume','Продолжать с последней позиции')}
          <h2>Субтитры</h2>
          {select('language','Язык субтитров',{off:'Выключены',ru:'Русский',en:'Английский',ja:'Японский'})}
          {range('size','Размер текста',14,42,' px')}
          {check('backing','Контрастная подложка')}
          <div className="cuePreview"><span style={{fontSize:prefs.size,background:prefs.backing?'#000c':'transparent'}}>Мы уже на орбите.</span></div>
        </>}
        {tab==='keys'&&<>
          <h2>Управление</h2>
          {select('step','Шаг перемотки',{5:'5 секунд',10:'10 секунд',15:'15 секунд',30:'30 секунд'},true)}
          {select('delay','Скрывать панель',{0:'Показывать всегда',2:'Через 2 секунды',3:'Через 3 секунды',5:'Через 5 секунд'},true)}
          <h2>Горячие клавиши</h2>
          {Object.entries(keys).map(([key,title])=><div key={key} className="prefRow">{title}<button className="keyBind" onClick={()=>edit(key)} onKeyDown={e=>bind(key,e)}>
            {editing===key?'Нажмите клавишу':iconNames[prefs[key]]||prefs[key].replace(/Key|Digit/,'')}
          </button></div>)}
        </>}
        {tab==='sources'&&<>
          <h2>Каталог и источники</h2>
          {select('preferred','Основной источник',{auto:'Авто',...names})}
          {check('showUnavailable','Показывать карточки без полного видео')}
          {select('minimum','Доступное качество',{0:'Любое',480:'От 480p',720:'От 720p',1080:'От 1080p',1440:'От 1440p',2160:'2160p'},true)}
          <h2>Приоритет источников</h2>
          {prefs.fallback.map((id,i)=><div className="prefRow" key={id}>{names[id]}<span>
            <Icon title={'Выше · '+names[id]} disabled={i===0} onClick={()=>move(i,-1)}><ChevronUp size={18}/></Icon>
            <Icon title={'Ниже · '+names[id]} disabled={i===prefs.fallback.length-1} onClick={()=>move(i,1)}><ChevronDown size={18}/></Icon>
          </span></div>)}
          <div className="prefRow"><div>Обновление каталога<small>{state.updatedAt?new Date(state.updatedAt).toLocaleString('ru-RU'):'Нет данных'}</small></div>
            <button className="glass" disabled={catalogStatus==='Загрузка…'} onClick={refreshCatalog}><RefreshCw size={17}/>Обновить</button>
          </div>
          {catalogStatus&&<p role="status">{catalogStatus}</p>}
        </>}
        {error&&<p role="alert">{error}</p>}
        <div className="prefActions">
          <button className="plain" onClick={()=>{change(groups[tab]);edit('');setError('')}}><RotateCcw size={16}/>Сбросить раздел</button>
          <button className="glass" disabled={!preview} onClick={cancel}>Отменить</button>
          <button className="primary" disabled={!preview||!!error} onClick={apply}><Check size={17}/>Сохранить</button>
        </div>
      </div>
    </div>
  </section>
}
