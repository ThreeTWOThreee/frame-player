import React,{useEffect,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,ChevronDown,Check} from 'lucide-react'
import {episodeAt,isPart,numberOf} from '../media'
import {Icon} from './ui'

function Choice({label,compact,value,options,onChange}){
  const [expanded,expand]=useState(false)
  const box=useRef()
  useEffect(()=>{
    if(!expanded)return
    const hide=e=>{if(!box.current.contains(e.target))expand(false)}
    const key=e=>{
      if(e.key==='Escape'){
        e.preventDefault()
        e.stopPropagation()
        expand(false)
        box.current.querySelector('select').focus()
      }
    }
    document.addEventListener('pointerdown',hide,true)
    window.addEventListener('keydown',key,true)
    box.current.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'})
    return ()=>{
      document.removeEventListener('pointerdown',hide,true)
      window.removeEventListener('keydown',key,true)
    }
  },[expanded])
  const entries=options.map(o=><option key={o.id} value={o.id} disabled={o.disabled}>{o.text}</option>)
  return <div ref={box} className={'choice '+(expanded?'expanded':'')}>
    <span className="choiceLabel">{label}</span>
    <div className="choiceField">
      <select aria-label={label} value={value} onChange={event=>{expand(false);onChange(event.target.value)}}
        onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();expand(!expanded)}}}>
        {entries.length<=20?entries:Array.from({length:Math.ceil(entries.length/20)},(_,i)=>{
          const start=i*20,end=Math.min(entries.length,start+20)
          return <optgroup key={i} label={options[start].range+'–'+options[end-1].range}>{entries.slice(start,end)}</optgroup>
        })}
      </select>
      <span className="compact">{compact}</span>
      <button type="button" className="choiceArrow" aria-expanded={expanded} title={'Открыть список · '+label}
        onClick={()=>expand(!expanded)}><ChevronDown size={16}/></button>
    </div>
    {expanded && <div className="choices" role="listbox" aria-label={label}>
      {options.map(o=><button type="button" role="option" key={o.id} disabled={o.disabled} aria-selected={String(o.id)===String(value)}
        onClick={()=>{expand(false);onChange(String(o.id))}}>{o.text}{String(o.id)===String(value)&&<Check size={16}/>}</button>)}
    </div>}
  </div>
}

export function SeasonSelect({item,onChange}){
  if(item.seasons?.length<2||!item.seasons)return null
  return <Choice label="Сезон" value={item.id} compact={'Сезон '+item.season} onChange={onChange}
    options={item.seasons.map((id,i)=>({id,text:'Сезон '+(i+1)}))}/>
}

export function EpisodeSelect({item,index,onChange,adjacent}){
  const list=item.episodes||[]
  if(list.length<2||index==='legacy')return null
  const label=isPart(item)?'Часть':'Серия'
  const selected=episodeAt(item,index)
  const options=list.map((ep,i)=>({id:ep.index??i,range:ep.number??i+1,text:label+' '+(ep.number??i+1)+(ep.name?' · '+ep.name:'')}))
  if(!selected)options.unshift({id:index,text:'Недоступно',disabled:true})
  return <>
    {adjacent && <Icon title="Предыдущая" disabled={!adjacent.previous} onClick={adjacent.previous}><ChevronLeft/></Icon>}
    <Choice label={label} compact={label+' '+(selected?.number??numberOf(index))} value={index} options={options}
      onChange={value=>onChange(value.startsWith('n:')?value:Number(value))}/>
    {adjacent && <Icon title="Следующая" disabled={!adjacent.next} onClick={adjacent.next}><ChevronRight/></Icon>}
  </>
}

export function SourceSelect({options,selected,onChange}){
  if(!options.length)return null
  const current=options.find(s=>s.id===selected)||options[0]
  const voice=options.length>1&&options.every(s=>s.voice)&&new Set(options.map(s=>s.voice)).size===options.length
  if(options.length===1)return <span className="onlySource">{current.label}{current.heights?.length?' · до '+Math.max(...current.heights)+'p':''}</span>
  return <Choice label={voice?'Озвучка':'Источник'} compact={voice?current.voice:current.label} value={current.id} onChange={onChange}
    options={options.map(s=>({id:s.id,disabled:!s.available,text:[s.label,s.voice!==s.label?s.voice:null,
      s.heights?.length?'до '+Math.max(...s.heights)+'p':null,s.available?null:'Windows'].filter(Boolean).join(' · ')}))}/>
}
