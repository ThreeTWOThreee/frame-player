import sources from './sources.json' with {type:'json'}

// Verified TV entries in AniLiberty franchise order. Film 9313 is a separate work.
export const series = [
  {franchise:'a0da506a-7e60-460b-acb5-94f3bb22c8a7', ids:['frieren','al-10085'], releases:['9542','10085']},
  {franchise:'999048f1-42fd-4410-aa4f-2cd73b19c410', ids:['al-8789','al-9470','al-10088'], releases:['8789','9470','10088']}
]
export const keyed = new Map()
for(const {ids} of series) ids.forEach((id,index)=>keyed.set(id,{titleId:ids[0],season:index+1,seasons:ids}))

export const numberOf=index=>typeof index==='string'?Number(index.slice(2)):index+1
export const indexOfNumber=n=>Number.isInteger(n)&&n>0?n-1:'n:'+n
export const episodic=item=>!!(item.animeId || item.episodes?.length>1)
export const isPart=item=>item.type==='Фильмы' && item.episodes?.length>1
export function episodeList(item,release){
  if(!item.animeId)return item.episodes||[]
  const map=new Map()
  for(const ep of release?.episodes||[]){
    if(ep.number==null || !Number.isFinite(Number(ep.number)))continue
    const n=Number(ep.number)
    if(!map.has(n)) map.set(n,{...ep,number:n,index:indexOfNumber(n)})
  }
  for(const [number,player] of Object.entries(item.animeVost||{})){
    const n=Number(number)
    map.set(n,{number:n,index:indexOfNumber(n),streams:[],...map.get(n),animeVost:player})
  }
  return [...map.values()].filter(e=>e.streams?.length||e.animeVost).sort((a,b)=>a.number-b.number)
}

export function episodeAt(item,index){
  if(!item.episodes)return
  return item.episodes.find((episode,i)=>(episode.index??i)===index)
}

export function address(item,episode=0,source=''){
  const file=source.startsWith('file:')||item.ext
  let kind='film'
  if(episode==='legacy')kind='unbound'
  else if(item.trailer && !file && !source.startsWith('rutube:') && source!=='rezka' && source!=='search')kind='trailer'
  else if(isPart(item))kind='part'
  else if(episodic(item)&&item.id!=='al-9313')kind='episode'
  const number=episode==='legacy'?null:numberOf(episode)
  const episodeId=kind==='episode'||kind==='part'?kind+':'+number:kind
  const titleId=item.titleId||item.id
  const seasonId=item.id
  return {id:item.id,titleId,seasonId,episodeId,episode,kind,number,season:item.season||1,
    key:[titleId,seasonId,episodeId].join('/')}
}

export function filesFor(item,episode){
  return (item.files||[]).filter(f=>f.episode===episode)
}

export const labels={direct:'Видео',youtube:'YouTube',vk:'VK Видео',rutube:'Rutube',hls:'AniLibria',animevost:'AnimeVost',start:'START',rezka:'HDRezka',file:'Мой файл',search:'Поиск записей',dash:'DASH'}
export const managed=type=>['file','direct','hls','dash','youtube','rutube'].includes(type)
export function variants(item,index,manual='',desktop=true){
  const list=[]
  function add(type,value,id=type,label=labels[type]){
    if(!value)return
    const voice=type==='animevost'?'AnimeVost':type==='hls'?'AniLibria':item.voice||(
      item.provider==='Мосфильм'||item.provider==='СТС'||item.provider==='Маша и Медведь'?'Оригинал · русский':'')
    const heights=type==='hls'?value.map(level=>level.height):[]
    list.push({type,value,id,label,voice,heights,controlled:managed(type),available:desktop||!['start','rezka'].includes(type)})
  }
  if(item.ext)add('file',item.id,'file:'+item.id)
  for(const file of filesFor(item,index))add('file',file.id,'file:'+file.id)
  if(index==='legacy')return list
  const entry=episodeAt(item,index)
  if(entry){
    if(entry.streams?.length)add('hls',entry.streams)
    if(entry.animeVost)add('animevost','https://animevost.org/frame5.php?play='+entry.animeVost)
    if(entry.start)add('start',true)
    const rutube=entry.rutube?.match(/[0-9a-f]{32}/)?.[0]
    if(rutube)add('rutube',rutube,'rutube:'+rutube)
    add('youtube',entry.youtube)
    add('vk',entry.vk)
  }else if(!episodic(item)&&!item.ext && index===0){
    const src=sources[item.id]||item.src
    if(item.id==='bbb')add('youtube','aqz-KE-bpKQ')
    if(src?.startsWith('https://'))add(src.endsWith('.mpd')?'dash':'direct',src)
    else if(src)add('youtube',src)
    if(item.id==='space')add('youtube','zSWdZVtXT7E')
    if(item.externalOnly)add('search',true)
  }
  for(const entry of item.streams||[])add('direct',entry.url,'direct:'+entry.service,entry.service)
  if(item.rezkaId && !episodic(item))add('rezka',item.rezkaId)
  if(/^rutube:[a-f0-9]{32}$/.test(manual)&&!list.some(s=>s.id===manual)){
    add('rutube',manual.slice(7),manual,'Rutube · выбор зрителя')
  }
  return list
}

export function editionKey(item,index,sourceId){
  // Independent provider versions may differ in length or cut.
  return address(item,index,sourceId).key+'/'+sourceId
}

export function defaultEpisode(item,state){
  const confirmed=state.progress[item.id]?.episode??state.last?.[item.id]?.episode
  if(confirmed!=null)return confirmed
  const legacy=globalThis.localStorage?.getItem('frame.episode.'+state.id+'.'+item.id)
  if(legacy!=null&&/^(?:\d+|n:\d+(?:\.\d+)?)$/.test(legacy))return legacy.startsWith('n:')?legacy:Number(legacy)
  if(item.animeId && item.episodes?.length)return item.episodes.find(e=>e.number>=1)?.index??item.episodes[0].index
  return 0
}

export function selectVariant(item,index,explicit,state,shared=false,desktop=true){
  const last=state.last?.[item.id]
  const progress=state.progress?.[item.id]
  const remembered=last?.episode===index?last:progress?.episode===index?progress:null
  const history=Object.values(state.positions||{}).filter(p=>p.id===item.id && p.episode===index)
    .sort((a,b)=>b.at-a.at)[0]
  const desired=explicit || history?.sourceId || remembered?.sourceId || (remembered?.rutube?'rutube:'+remembered.rutube:'')
  const options=variants(item,index,desired,desktop).filter(s=>!shared||s.controlled)
  const source=options.find(s=>s.id===desired)
  const prefs=state.preferences||{}
  if(explicit)return source
  if(source?.available)return source
  const usable=options.filter(s=>s.available)
  const voice=usable.find(s=>s.voice && s.voice===prefs.voice)
  const preferred=usable.find(s=>s.type===prefs.preferred)
  const fallback=prefs.fallback?.map(type=>usable.find(s=>s.type===type || (type==='direct'&&s.type==='dash'))).find(Boolean)
  const local=usable.find(s=>s.type==='file')
  return local||voice||preferred||fallback||usable[0]||options[0]
}

export function canShare(item,index,state,explicit){
  if(!item || index==='legacy'&&!filesFor(item,index).length)return false
  if(!explicit && item.animeId && !item.episodes)return true
  return !!selectVariant(item,index,explicit,state,true)?.controlled
}

export function releasesFor(item,files){
  const attached=files.filter(f=>f.link===item.id).map(f=>({
    ...f,episode:f.episode??(episodic(item)?'legacy':0)
  }))
  return {...item,files:attached,file:item.ext?item.id:attached[0]?.id}
}

export function latestByTitle(progress,find){
  const latest=new Map()
  for(const row of Object.values(progress)){
    const item=find(row.id)
    if(!item)continue
    const key=item.titleId||item.id
    if(!latest.has(key)||latest.get(key).at<row.at)latest.set(key,row)
  }
  return [...latest.values()].sort((a,b)=>b.at-a.at)
}

export function playable(item){
  if(item.file||item.ext)return true
  if(item.trailer||item.externalOnly)return false
  if(item.animeId)return !!(item.episodeCount||item.animeVost)
  return variants(item,0).some(option=>option.controlled||option.type==='vk')
}

export function collapseSeasons(list){
  const result=new Map()
  for(const item of list){
    const id=item.titleId||item.id
    if(!result.has(id)||item.id===id)result.set(id,item)
  }
  return [...result.values()]
}
