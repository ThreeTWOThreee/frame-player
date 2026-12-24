export const themes={
  frame:{name:'Frame',bg:'#0b0b0d',panel:'#18181d',ink:'#f6f6f8',muted:'#b2b2bd',accent:'#ff503c',edge:'#ffffff22'},
  theatre:{name:'Кинозал',bg:'#060605',panel:'#191713',ink:'#fff7ed',muted:'#c3b9ab',accent:'#e3ae63',edge:'#f5d3a32b'},
  north:{name:'Север',bg:'#0c151c',panel:'#162631',ink:'#ecf8ff',muted:'#adc6d2',accent:'#75e5d6',edge:'#97c8dd52'},
  day:{name:'Дневная',bg:'#f4f4f5',panel:'#ffffff',ink:'#18181c',muted:'#53545d',accent:'#c81e36',edge:'#17182329'}
}
export const groups={
  look:{theme:'frame',accent:'',wall:'',dark:64,blur:2,poster:'normal',reduce:false},
  watch:{quality:'auto',speed:1,voice:'auto',rememberVolume:true,volume:0.85,next:true,resume:true,language:'off',size:22,backing:true},
  keys:{step:10,delay:3,rewind:'ArrowLeft',forward:'ArrowRight',fullscreen:'KeyF'},
  sources:{preferred:'auto',fallback:['hls','rutube','youtube','direct','animevost','vk'],showUnavailable:true,minimum:0}
}
export const defaults=Object.assign({},...Object.values(groups))
export function effectiveHeight(pref,levels){
  if(pref==='auto'||!levels.length)return 0
  const sorted=[...new Set(levels.map(q=>q.height).filter(Boolean))].sort((a,b)=>a-b)
  return pref==='max'?sorted.at(-1):sorted.filter(n=>n<=Number(pref)).at(-1)||sorted[0]
}
export const qualityNames={auto:'Авто',max:'Максимальное доступное',480:'480p',720:'720p',1080:'1080p',1440:'1440p',2160:'2160p'}
export const usableKey=code=>/^(Key[A-Z]|Digit[0-9]|Arrow(Left|Right|Up|Down)|Comma|Period|BracketLeft|BracketRight|Minus|Equal)$/.test(code)
export function sanitizePrefs(input){
  const result={}
  if(!input||typeof input!=='object')return result
  for(const [key,value] of Object.entries(input)){
    if(!Object.hasOwn(defaults,key))continue
    if(key==='fallback'){
      if(Array.isArray(value)&&value.length===defaults.fallback.length&&defaults.fallback.every(x=>value.includes(x)))result[key]=value
      continue
    }
    if(typeof value!==typeof defaults[key])continue
    if(typeof value==='string' && value.length>48)continue
    if(typeof value==='number'&&!Number.isFinite(value))continue
    result[key]=value
  }
  return result
}
