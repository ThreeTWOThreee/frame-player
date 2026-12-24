import content from './content.json' with {type:'json'}
import {keyed} from './media.js'
import films from './library.json' with {type:'json'}
import anime from './anime.json' with {type:'json'}
import cinema from './cinema.json' with {type:'json'}
import classics from './classics.json' with {type:'json'}
import hunter from './hunter.json' with {type:'json'}

const records = [
  ['space', 'Интерстеллар', 'Фантастика', 2014, 8.7, '2 ч 49 мин', '12+', 'Группа исследователей отправляется сквозь червоточину в поисках нового дома для человечества.'],
  ['dune', 'Дюна: Часть вторая', 'Фантастика', 2024, 8.4, '2 ч 46 мин', '12+', 'Пол Атрейдес объединяется с Чани и фременами. Ему предстоит выбрать между любовью и судьбой вселенной.'],
  ['sever', 'Разделение', 'Триллер', 2022, 8.7, '2 сезона', '18+', 'В корпорации Lumon воспоминания сотрудников разделены между работой и домом. Марк начинает искать связь между двумя жизнями.'],
  ['arcane', 'Аркейн', 'Фэнтези', 2021, 9.0, '2 сезона', '16+', 'Две сестры оказываются по разные стороны конфликта между процветающим Пилтовером и подземным Зауном.'],
  ['blade', 'Бегущий по лезвию 2049', 'Фантастика', 2017, 8.0, '2 ч 44 мин', '18+', 'В Лос-Анджелесе будущего офицер Кей раскрывает тайну, которая может изменить судьбу людей и репликантов.'],
  ['shogun', 'Сёгун', 'Драма', 2024, 8.6, '1 сезон', '18+', 'У берегов Японии терпит крушение голландское судно. Английский штурман попадает в центр борьбы за власть.'],
  ['batman', 'Бэтмен', 'Детектив', 2022, 7.8, '2 ч 56 мин', '16+', 'Брюс Уэйн идёт по следу загадочного преступника, который раскрывает секреты влиятельных жителей Готэма.'],
  ['last', 'Одни из нас', 'Драма', 2023, 8.6, '2 сезона', '18+', 'После глобальной эпидемии Джоэл берётся провести девочку Элли через опустевшие города Америки.'],
  ['oppen', 'Оппенгеймер', 'Драма', 2023, 8.3, '3 ч', '18+'],
  ['frieren', 'Провожающая в последний путь Фрирен', 'Фэнтези', 2023, 8.9, '28 серий', '16+'],
  ['spider', 'Человек-паук: Паутина вселенных', 'Приключения', 2023, 8.6, '2 ч 20 мин', '12+'],
  ['bear', 'Медведь', 'Драма', 2022, 8.5, '4 сезона', '18+'],
  ['drive', 'Драйв', 'Триллер', 2011, 7.8, '1 ч 40 мин', '18+'],
  ['arrival', 'Прибытие', 'Фантастика', 2016, 7.9, '1 ч 56 мин', '16+'],
  ['cyber', 'Киберпанк: Бегущие по краю', 'Фантастика', 2022, 8.3, '10 серий', '18+'],
  ['grand', 'Отель «Гранд Будапешт»', 'Комедия', 2014, 8.1, '1 ч 39 мин', '16+'],
  ['whiplash', 'Одержимость', 'Драма', 2014, 8.5, '1 ч 46 мин', '16+'],
  ['attack', 'Атака титанов', 'Фэнтези', 2013, 9.1, '4 сезона', '18+'],
  ['fallout', 'Фоллаут', 'Фантастика', 2024, 8.3, '2 сезона', '18+'],
  ['chihiro', 'Унесённые призраками', 'Фэнтези', 2001, 8.6, '2 ч 5 мин', '6+'],
  ['inception', 'Начало', 'Фантастика', 2010, 8.8, '2 ч 28 мин', '12+'],
  ['mad', 'Безумный Макс: Дорога ярости', 'Боевик', 2015, 8.1, '2 ч', '16+'],
  ['alien', 'Чужой: Ромул', 'Ужасы', 2024, 7.1, '1 ч 59 мин', '18+'],
  ['her', 'Она', 'Драма', 2013, 8.0, '2 ч 6 мин', '18+'],
  ['basterds', 'Бесславные ублюдки', 'Боевик', 2009, 8.4, '2 ч 33 мин', '18+'],
  ['stranger', 'Очень странные дела', 'Фантастика', 2016, 8.6, '5 сезонов', '16+'],
  ['parasite', 'Паразиты', 'Триллер', 2019, 8.5, '2 ч 12 мин', '18+'],
  ['furiosa', 'Фуриоса: Хроники Безумного Макса', 'Боевик', 2024, 7.5, '2 ч 28 мин', '18+'],
  ['martian', 'Марсианин', 'Фантастика', 2015, 8.0, '2 ч 24 мин', '12+'],
  ['tron', 'Трон: Наследие', 'Фантастика', 2010, 6.8, '2 ч 5 мин', '12+'],
  ['sintel', 'Синтел', 'Фэнтези', 2010, 7.4, '15 мин', '12+', 'Девушка отправляется в горы на поиски пропавшего дракона. © Blender Foundation, durian.blender.org, CC BY 3.0.'],
  ['bbb', 'Большой Бак', 'Комедия', 2008, 6.4, '10 мин', '6+', 'Беззаботный день на лесной полянке нарушает компания хулиганов. © Blender Foundation, peach.blender.org, CC BY 3.0.']
]

function typeOf(id) {
  if (['frieren','attack','chihiro','cyber'].includes(id)) return 'Аниме'
  if (['sever','arcane','shogun','last','bear','fallout','stranger'].includes(id)) return 'Сериалы'
  return 'Фильмы'
}

export const catalog = records.map(([id, title, genre, year, rating, duration, age, description]) => ({
  id, title, genre, year, rating, duration, age, description, type: typeOf(id),
  wide: '/art/' + id + '-wide.jpg', poster: '/art/' + id + '.jpg',
  trailer: !['sintel','bbb'].includes(id)
})).concat(films.map(item=>({
  ...item, trailer:false,
  poster:item.type==='Аниме'?'/art/'+item.id+'-vertical.jpg':item.poster,
  duration:item.episodes.length>1 ? item.episodes.length+' эп.' : undefined
})))

export function normalize(text){
  return text.toLowerCase().replaceAll('ё','е').replace(/[×х]/g,'x').replace(/[^a-zа-я0-9]+/g,' ').trim()
}

function filmKey(item){
  return item.type+' '+normalize(item.title)+' '+item.year
}

const existing=new Map(catalog.map(item=>[filmKey(item),item]))
for(const {image,alias,...entry} of anime){
  const poster='https://aniliberty.top'+image
  const item={...entry,type:'Аниме',provider:'AniLibria',poster,wide:poster,
    external:'https://aniliberty.top/anime/releases/'+alias,animeId:entry.id.slice(3),
    duration:entry.episodeCount?entry.episodeCount+' эп.':undefined}
  const previous=existing.get(filmKey(item))
  if(previous?.trailer){
    Object.assign(previous,item,{id:previous.id,wide:previous.wide,poster:previous.poster,trailer:false})
  }else{
    catalog.push(item)
    existing.set(filmKey(item),item)
  }
}
for(const {href,...entry} of cinema){
  const link='https://hdrezka.ag'+href
  const previous=existing.get(filmKey(entry))
  if(previous) {
    previous.rezka=link
    previous.rezkaId=entry.id
  }
  else{
    const item={...entry,provider:'HDRezka',wide:entry.poster,rezka:link,rezkaId:entry.id,externalOnly:true}
    existing.set(filmKey(item),item)
    catalog.push(item)
  }
}
for(const entry of classics){
  if(existing.has(filmKey({...entry,type:'Фильмы'}))) continue
  const item={...entry,type:'Фильмы',genre:'Кино',wide:entry.poster,externalOnly:true}
  catalog.push(item)
  existing.set(filmKey(item),item)
}
const byRelease=new Map(catalog.filter(x=>x.animeId).map(item=>[item.animeId,item]))
for(const item of content.extra){
  const previous=existing.get(filmKey(item))
  if(previous){
    if(item.streams)Object.assign(previous,{streams:item.streams,english:item.english,provider:item.provider,genre:item.genre,externalOnly:false})
    if(item.episodes)Object.assign(previous,{episodes:item.episodes,provider:item.provider,externalOnly:false})
  }else catalog.push(item)
}
const kitchenIds=content.shows.map(s=>s.id)
for(const entry of content.shows){
  const previous=catalog.find(item=>item.id===entry.id)
  if(previous)Object.assign(previous,entry,{externalOnly:false})
  else catalog.push(entry)
  keyed.set(entry.id,{titleId:kitchenIds[0],season:entry.season,seasons:kitchenIds})
}
for(const {releases} of content.franchises){
  const items=releases.map(id=>byRelease.get(id))
  if(items.some(item=>!item||keyed.has(item.id)))continue
  const seasons=items.map(x=>x.id)
  items.forEach((item,index)=>keyed.set(item.id,{season:index+1,titleId:seasons[0],seasons}))
}
const sintel=catalog.find(item=>item.id==='sintel')
sintel.streams=[{service:'Blender Studio',url:content.backup}]
for(const item of catalog){
  if(item.animeId==='10294'){
    item.animeVost=hunter
    item.english+=' Охотник х Охотник'
  }
  if(item.id==='rz-93689'){
    item.duration='8 серий'
    item.episodeCount=8
    item.episodes=Array.from({length:8},(_,index)=>({number:index+1,start:true}))
    item.english='Ayda Aida'
    item.provider='START'
    item.description='Казань, конец 1970-х. После переезда из Волгограда Гриша оказывается в центре противостояния уличных группировок.'
  }
  Object.assign(item,keyed.get(item.id)||{titleId:item.id,season:1,seasons:[item.id]})
  item.normalizedTitle=normalize(item.title)
  item.searchText=normalize([item.title,item.english,item.genre,item.year].join(' '))
}

export function matches(item,query){
  const value=normalize(query)
  return !value || (item.searchText || normalize(item.title)).includes(value)
}

export const avatars = [12, 47, 60, 16, 33, 68, 51, 25, 11]

export function recommend(items, friends, saved) {
  const byId=new Map(items.map(item=>[item.id,item]))
  const bookmarks=new Set(saved)
  const score = new Map(items.map(item => [item.id, bookmarks.has(item.id) ? 1 : 0]))
  for (const friend of friends) {
    const tastes = Object.entries(friend.tastes||{})
    for (const item of items) {
      for (const [id, liked] of tastes) {
        const voted = byId.get(id)
        if (!voted) continue
        const weight = liked ? 1 : -1
        const similarity = (item.genre === voted.genre ? 2 : 0) + (item.type === voted.type ? 0.5 : 0)
        score.set(item.id, score.get(item.id) + weight * (id === item.id ? 4 : similarity) / tastes.length)
      }
    }
  }
  return [...items].sort((a,b) => score.get(b.id) - score.get(a.id))
}
