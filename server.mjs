import {sanitizePrefs} from './preferences.js'
import {episodeAt,episodeList,editionKey,episodic,releasesFor,variants} from './media.js'
import {migrate,recordPosition,rebind} from './positions.mjs'
import { createServer } from 'node:http'
import { createServer as createTLS } from 'node:https'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { writeFileSync,createWriteStream, mkdirSync, readFileSync, rmSync, renameSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import path from 'node:path'
import os from 'node:os'
import express from 'express'
import { Server } from 'socket.io'
import { avatars, catalog, recommend,normalize } from './catalog.js'
import { mountRutube } from './rutube.mjs'

const lan = process.argv.includes('--lan')
const port = Number(process.env.PORT || 5173)
const host = process.env.HOST || (lan ? '0.0.0.0' : '127.0.0.1')
const app = express()
const server = process.env.TLS_CERT && process.env.TLS_KEY
  ? createTLS({cert: readFileSync(process.env.TLS_CERT), key: readFileSync(process.env.TLS_KEY)}, app)
  : createServer(app)
const io = new Server(server, { maxHttpBufferSize: 400000 })
const root = path.resolve(process.env.FRAME_DATA || 'storage')
mkdirSync(root, {recursive:true})
const db = new DatabaseSync(path.join(root, 'frame.db'))
db.exec('CREATE TABLE IF NOT EXISTS groups (id TEXT PRIMARY KEY, data TEXT NOT NULL)')
const readGroup = db.prepare('SELECT data FROM groups WHERE id = ?')
const writeGroup = db.prepare('INSERT OR REPLACE INTO groups VALUES (?, ?)')
const groups = new Map()
const transfers = new Map()
const isId = value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value)
const clean = value => typeof value === 'string' ? value.trim().slice(0,32) : ''

function findGroup(id) {
  if (!isId(id)) return
  if (!groups.has(id)) {
    const row = readGroup.get(id)
    if(row){
      const group={...JSON.parse(row.data),room:null}
      migrate(group,itemId=>inGroup(group,itemId))
      if(group.round){
        group.round.deck=group.round.deck.filter(key=>inGroup(group,key))
        if(!group.round.deck.length || group.round.match&&!inGroup(group,group.round.match))group.round=null
      }
      groups.set(id,group)
    }
  }
  return groups.get(id)
}

function save(group) {
  writeGroup.run(group.id, JSON.stringify(group))
}

function users(group) {
  return [...(io.sockets.adapter.rooms.get(group.id) || [])].map(id => io.sockets.sockets.get(id))
}

function update(group, persist = true) {
  if (persist) save(group)
  const connections = users(group)
  const members = group.members.map(({id,name,avatar,tastes,banner,favorite,bio,accent}) => ({
    id, name, avatar, tastes, banner, favorite, bio, accent, online: connections.some(s => s.data.user.id === id)
  }))
  const watching = connections.filter(s => s.data.watching).map(s => ({
    socket: s.id, id: s.data.user.id, voice: s.data.voice || false
  }))
  const {saved, files, round, room, events} = group
  for (const socket of connections) {
    const {id,progress,positions,last} = socket.data.user
    socket.emit('state', {updatedAt:updateIndex.at,updates:updateIndex.items,resolutions:socket.data.user.resolutions||{},preferences:socket.data.user.preferences||{},members, saved, files, round, room, events, id, progress,positions,last, watching,watched:socket.data.user.watched||[]})
  }
}

function log(group, user, message) {
  group.events.unshift({name:user.name, avatar:user.avatar, message, at:Date.now()})
  group.events.length = Math.min(20, group.events.length)
}

function library(group) {
  const local = group.files.filter(item => !item.link)
  return [...local, ...catalog]
}

function checkMatch(group) {
  const round = group.round
  if (round.members.length < 2) return
  round.match = round.deck.find(id => round.members.every(uid => round.votes[uid]?.[id])) || null
}

const lanAddresses = Object.values(os.networkInterfaces()).flat()
  .filter(entry => entry.family === 'IPv4' && !entry.internal)
  .map(entry => entry.address)
const localNetwork = lanAddresses.find(ip => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip))
app.use('/api', express.json({limit:'400kb'}))
mountRutube(app)
const animeReleases=new Set(catalog.map(item=>item.animeId).filter(Boolean))
const releases=new Map()
const requests=new Map()
const itemsById=new Map(catalog.map(item=>[item.id,item]))

const updateFile=path.join(root,'catalog-update.json')
let updateIndex={at:null,items:[]}
try{
  const snapshot=JSON.parse(readFileSync(updateFile,'utf8'))
  if(snapshot.at && Array.isArray(snapshot.items))updateIndex=snapshot
}catch(error){if(error.code!=='ENOENT')console.warn('Каталог обновлений недоступен')}
function mergeIndex(){
  for(const entry of updateIndex.items){
    animeReleases.add(entry.animeId)
    if(!itemsById.has(entry.id))catalog.push(entry)
    else Object.assign(itemsById.get(entry.id),entry)
    itemsById.set(entry.id,entry)
  }
}
mergeIndex()
let updating
async function refreshIndex(){
  const response=await fetch('https://aniliberty.top/api/v1/anime/catalog/releases?limit=50&page=1',{signal:AbortSignal.timeout(14000)})
  if(!response.ok)throw Error('AniLibria · HTTP '+response.status)
  const {data,meta}=await response.json()
  if(!Array.isArray(data)||data.length!==meta?.pagination?.count||!data.length)throw Error('Неполный ответ каталога')
  const rows=new Map(updateIndex.items.map(entry=>[entry.id,entry]))
  const base=new Map(catalog.map(item=>[item.animeId,item]))
  for(const release of data){
    if(release.is_blocked_by_geo||release.is_blocked_by_copyrights)continue
    if(!Number.isInteger(release.id)||!release.name?.main||!release.poster?.src)throw Error('Недостаточно данных о релизе')
    const animeId=String(release.id)
    const previous=base.get(animeId)
    const id=previous?.id||'al-'+animeId
    const poster='https://aniliberty.top'+release.poster.src
    const count=release.episodes_total||0
    const title=release.name.main
    const english=release.name.english||''
    const genre=release.genres?.[0]?.name||'Аниме'
    rows.set(id,{id,animeId,title,english,year:release.year,genre,poster,wide:poster,
      provider:'AniLibria',type:'Аниме',episodeCount:count,duration:count?count+' эп.':'',
      titleId:previous?.titleId||id,season:previous?.season||1,seasons:previous?.seasons||[id],
      normalizedTitle:normalize(title),searchText:normalize([title,english,genre,release.year].join(' '))})
  }
  const next={at:Date.now(),items:[...rows.values()]}
  writeFileSync(updateFile+'.tmp',JSON.stringify(next))
  renameSync(updateFile+'.tmp',updateFile)
  updateIndex=next
  mergeIndex()
  io.emit('catalog',next)
  return data.length
}
app.post('/api/catalog',async(req,res)=>{
  if(!authenticated(req))return res.sendStatus(403)
  try{
    if(!updating)updating=refreshIndex().finally(()=>{updating=null})
    res.json({count:await updating})
  }catch(error){res.status(503).json({error:error.name==='TimeoutError'?'Тайм-аут AniLibria':error.message})}
})
async function getRelease(id,refresh=false){
  const cached=releases.get(id)
  if(!refresh && cached?.expires>Date.now())return cached.data
  if(requests.has(id))return requests.get(id)
  const task=(async()=>{
    const result=await fetch('https://aniliberty.top/api/v1/anime/releases/'+id,{signal:AbortSignal.timeout(14000)})
    if(!result.ok)throw Object.assign(Error('provider'),{status:result.status})
    const release=await result.json()
    if(release.is_blocked_by_geo || release.is_blocked_by_copyrights)throw Object.assign(Error('restricted'),{status:403})
    const episodes=release.episodes.map(entry=>{
      const streams=[1080,720,480].map(height=>({height,url:entry['hls_'+height]}))
        .filter(stream=>stream.url?.startsWith('https://'))
      return {number:entry.ordinal,name:entry.name,streams}
    }).sort((a,b)=>a.number-b.number)
    const data={episodes,description:release.description}
    releases.set(id,{data,expires:Date.now()+120000})
    return data
  })()
  requests.set(id,task)
  try{return await task}finally{requests.delete(id)}
}

app.get('/api/anime/:id', async (req,res)=>{
  const id=req.params.id
  if(!animeReleases.has(id)) return res.sendStatus(404)
  try{
    res.set('Cache-Control','no-store').json(await getRelease(id,!!req.query.refresh))
  }catch(error){res.sendStatus(error.status||502)}
})

function inGroup(group,id){
  return itemsById.get(id)||group.files.find(file=>file.id===id&&!file.link)
}

function resolved(group,id){
  const original=inGroup(group,id)
  if(!original)return
  const item=releasesFor(original,group.files)
  if(item.animeId)item.episodes=episodeList(item,releases.get(item.animeId)?.data)
  return item
}

function validEpisode(item,index){
  if(!item)return false
  if(index==='legacy')return item.files.some(file=>file.episode==='legacy')
  return (!episodic(item)&&index===0)||!!episodeAt(item,index)||item.files.some(file=>file.episode===index)
}

function allowedSource(item,index,sourceId,shared=false){
  if(typeof sourceId!=='string'||!validEpisode(item,index))return false
  return variants(item,index,sourceId).some(s=>s.id===sourceId&&(!shared||s.controlled))
}
function configureUser(user,data,group){
  const picture = value=>typeof value==='string' && value.length<230000 && /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(value)
  if (!clean(data?.name) || !(avatars.includes(data.avatar)||picture(data.avatar))) return false
  user.name = clean(data.name)
  user.avatar = data.avatar
  user.bio = typeof data.bio==='string'?data.bio.trim().slice(0,120):''
  user.banner = picture(data.banner)||catalog.some(f=>f.id===data.banner) ? data.banner:'space'
  user.favorite = library(group).find(f=>f.id===data.favorite)?.id
  user.accent = /^#[a-fA-F0-9]{6}$/.test(data.accent)?data.accent:'#ff503c'
  return true
}

app.post('/api/session', (req,res) => {
  const {invite, transfer, name} = req.body || {}
  if (transfer) {
    const link = transfers.get(transfer)
    if (!link || link.expires < Date.now()) return res.sendStatus(410)
    transfers.delete(transfer)
    return res.json(link.auth)
  }
  const group = invite ? findGroup(invite) : {
    id: randomUUID(), members:[], files:[], saved:[], round:null, room:null, events:[]
  }
  if (!group) return res.sendStatus(404)
  if (group.members.length >= 24) return res.sendStatus(409)
  const user = {
    id:randomUUID(), token:randomUUID(), avatar:avatars[group.members.length % avatars.length],
    last:{},positions:{},name:clean(name) || (invite ? 'Гость ' + group.members.length : 'Арчи'), progress:{}, tastes:{}
  }
  if(req.body.profile && !configureUser(user,req.body.profile,group)) return res.sendStatus(400)
  group.members.push(user)
  groups.set(group.id,group)
  if (invite) log(group,user,'теперь в компании')
  update(group)
  res.json({group:group.id,token:user.token})
})

function authenticated(req){
  const group=findGroup(req.headers['x-group'])
  return group?.members.some(m=>m.token===req.headers['x-token'])?group:null
}

app.post('/api/media-session',(req,res)=>{
  const group=authenticated(req)
  if(!group)return res.sendStatus(403)
  res.cookie('frameMedia',req.headers['x-token'],{path:'/media/'+group.id,httpOnly:true,sameSite:'strict'})
  res.sendStatus(204)
})

function duplicate(group,link,episode){
  return link&&group.files.some(f=>f.link===link.id && (f.episode??(episodic(link)?'legacy':0))===episode)
}

app.post('/api/video/bind',(req,res)=>{
  const group=authenticated(req)
  if(!group)return res.sendStatus(403)
  const {fileId,episode}=req.body
  const file=group.files.find(f=>f.id===fileId)
  const item=resolved(group,file?.link)
  if(!file || (file.episode!=null && file.episode!=='legacy') || !item || !episodeAt(item,episode))return res.sendStatus(400)
  if(duplicate(group,item,episode))return res.sendStatus(409)
  rebind(group,item,file,episode)
  update(group)
  res.sendStatus(204)
})

app.post('/api/video', async (req,res) => {
  const group=authenticated(req)
  if(!group)return res.sendStatus(403)
  const user=group.members.find(m=>m.token===req.headers['x-token'])
  const types={'video/mp4':'mp4','video/webm':'webm','video/ogg':'ogv','video/quicktime':'mov'}
  const ext=types[req.headers['content-type']]
  const size=Number(req.headers['content-length'])
  if(!ext||!size)return res.sendStatus(415)
  if(size>20*1024**3)return res.sendStatus(413)
  const link=itemsById.get(req.query.link)
  if(req.query.link&&!link)return res.sendStatus(404)
  const raw=req.query.episode
  const episode=raw===undefined?'legacy':String(raw).startsWith('n:')?raw:Number(raw)
  if(link&&episode!=='legacy'&&(!validEpisode(resolved(group,link.id),episode)||raw===''))return res.sendStatus(400)
  const index=link&&episodic(link)?episode:0
  if(duplicate(group,link,index))return res.sendStatus(409)
  const id=randomUUID()
  const file=path.join(root,id+'.'+ext)
  const title=link?.title || (typeof req.query.title==='string' && req.query.title.trim().slice(0,95)) || 'Моё видео'
  const entry={id,link:link?.id,title,type:'Локальные',genre:link?.genre||'Видео',ext,episode:index}
  try{
    await pipeline(req,createWriteStream(file+'.part',{flags:'wx'}))
    if(!req.complete||duplicate(group,link,index))return res.sendStatus(409)
    renameSync(file+'.part',file)
    group.files.unshift(entry)
    log(group,user,'добавил(а) видео «'+title+'»')
    try{save(group)}catch(error){
      group.files.shift()
      group.events.shift()
      rmSync(file,{force:true})
      throw error
    }
    update(group,false)
    res.json({id:link?.id||id,fileId:id})
  }catch{
    if(!res.headersSent&&!res.destroyed)res.sendStatus(500)
  }finally{rmSync(file+'.part',{force:true})}
})

app.get('/media/:group/:id',(req,res)=>{
  const group=findGroup(req.params.group)
  const token=req.headers.cookie?.match(/(?:^|; *)frameMedia=([a-f0-9-]+)/)?.[1]
  if(!group?.members.some(m=>m.token===token))return res.sendStatus(403)
  const item=group.files.find(f=>f.id===req.params.id)
  if(!item)return res.sendStatus(404)
  res.set('Cache-Control','private')
  res.sendFile(path.join(root,item.id+'.'+item.ext))
})

io.use((socket,next) => {
  const {group:id,token} = socket.handshake.auth
  const group = findGroup(id)
  const user = group?.members.find(m => m.token === token)
  if (!user) return next(new Error('Профиль недоступен'))
  socket.data.user = user
  next()
})

const idleRooms=new Map()
io.on('connection', socket => {
  const group = findGroup(socket.handshake.auth.group)
  const user = socket.data.user
  const uid = user.id
  if (host === '0.0.0.0' && localNetwork) socket.emit('network',localNetwork)
  const itemById = id => inGroup(group,id)
  socket.join(group.id)
  update(group,false)

  socket.on('profile', (data,reply) => {
    if(!configureUser(user,data,group)) return
    update(group)
    if(typeof reply==='function') reply(true)
  })
  socket.on('transfer', () => {
    const code = randomUUID()
    transfers.set(code,{auth:{group:group.id,token:user.token}, expires:Date.now()+600000})
    setTimeout(() => transfers.delete(code),600000).unref()
    socket.emit('transfer',code)
  })
  socket.on('bookmark', data => {
    const item = itemById(data?.id)
    if (!item || group.saved.includes(item.id) === !!data.save) return
    if (data.save) group.saved.unshift(item.id)
    else group.saved = group.saved.filter(id => id !== item.id)
    log(group,user, (data.save ? 'в списке «Посмотрим потом»' : 'из списка удалено') + ' · ' + item.title)
    update(group)
  })
  socket.on('begin', data=>{
    if(!data || !isId(data.playId))return
    const item=resolved(group,data.id)
    if(!allowedSource(item,data.episode,data.sourceId))return
    if(data.room && (!current(data)||group.room.item!==data.id||group.room.episode!==data.episode||group.room.source!==data.sourceId))return
    socket.data.playing={id:item.id,episode:data.episode,sourceId:data.sourceId,playId:data.playId,room:data.room,revision:data.revision}
  })
  socket.on('progress',data=>{
    const active=socket.data.playing
    if(!active || data?.playId!==active.playId)return
    if(active.room && !current(active))return
    const item=resolved(group,active.id)
    if(!item)return
    const change=recordPosition(user,item,{...data,...active})
    if(!change)return
    save(group)
    for(const client of users(group)){
      if(client.data.user===user)client.emit('position',{...change,watched:user.watched})
    }
  })
  socket.on('joinRound', previous => {
    let round = group.round
    if (!round || (previous && previous === round.id)) {
      const items = recommend(library(group).filter(f=>!f.externalOnly),group.members,group.saved)
      const deck = items.slice(0,60).map(item => item.id)
      if (round) {
        for (let i=deck.length-1;i>0;i--) {
          const index = Math.floor(Math.random()*(i+1))
          ;[deck[i],deck[index]] = [deck[index],deck[i]]
        }
      }
      round = {id:randomUUID(), deck, members:[], votes:{}, match:null}
      group.round = round
      log(group,user,'начинает подбор фильма')
    }
    if (!round.match && !round.members.includes(uid)) {
      round.members.push(uid)
      round.votes[uid] = {}
    }
    update(group)
  })
  socket.on('leaveRound', id => {
    const round = group.round
    if (!round || id !== round.id || round.match) return
    round.members = round.members.filter(member => member !== uid)
    if (!round.members.length) group.round = null
    else checkMatch(group)
    update(group)
  })
  socket.on('vote',data => {
    const round = group.round
    if (!round || round.match || data?.round !== round.id || !round.members.includes(uid)) return
    if (!round.deck.includes(data.id) || typeof data.like !== 'boolean') return
    round.votes[uid][data.id] = data.like
    user.tastes[data.id] = data.like
    checkMatch(group)
    if (round.match) log(group,user,'совпадение · '+itemById(round.match).title)
    update(group)
  })

  function roomEvent(){
    const viewers=users(group).filter(s=>s.data.watching)
    const watching=viewers.map(s=>({socket:s.id,id:s.data.user.id,voice:!!s.data.voice}))
    io.to(group.id).emit('presence',{room:group.room,watching})
  }
  function changeRoom(data,create=false){
    const item=resolved(group,data?.id)
    const source=data?.source
    if(!item||!allowedSource(item,data.episode,source,true)){
      socket.emit('unavailable','Этот выпуск или источник недоступен для комнаты')
      return false
    }
    const resume=user.positions[editionKey(item,data.episode,source)]
    const room=group.room
    const previous=!!room && room.item===item.id && room.episode===data.episode && room.source===source
    const time=resume&&!resume.completed?resume.time:0
    group.room={
      id:create?randomUUID():room.id,item:item.id,source,episode:data.episode,
      revision:(room?.revision||0)+1,playing:!create && (data.autoplay||room.playing),
      time:previous?room.time:time,at:Date.now()
    }
    return true
  }
  socket.on('watch', data=>{
    if(!data || typeof data.id!=='string')return
    const room=group.room
    const occupied=users(group).some(s=>s.data.watching)
    if(data.join && room?.id!==data.join)return socket.emit('unavailable','Комната уже закрыта')
    if(room && (occupied || data.join)){
      if(room.item!==data.id && room.id!==data.join)return socket.emit('occupied',room.item)
    }else if(!changeRoom(data,true))return
    clearTimeout(idleRooms.get(group.id))
    idleRooms.delete(group.id)
    socket.data.watching=true
    if(!occupied)log(group,user,'открывает комнату · '+itemById(group.room.item).title)
    roomEvent()
  })
  function leave(disconnected=false){
    const watched=socket.data.watching
    socket.data.watching=false
    socket.data.voice=false
    if(!watched)return
    if(!users(group).some(s=>s.data.watching)){
      if(disconnected && group.room){
        const room=group.room
        if(room.playing)room.time+=Math.max(0,Date.now()-room.at)/1000
        room.playing=false
        idleRooms.set(group.id,setTimeout(()=>{
          if(group.room===room){group.room=null;roomEvent()}
          idleRooms.delete(group.id)
        },60000).unref())
      }else group.room=null
    }
    roomEvent()
  }
  const current=data=>socket.data.watching && group.room && group.room.id===data?.room && group.room.revision===data.revision
  socket.on('leave',()=>leave())
  socket.on('episode',data=>{
    if(!current(data))return
    if(data.autoplay && users(group).find(s=>s.data.watching)!==socket)return
    const from=itemById(group.room.item)
    if(data.id!==from.id && !from.seasons?.includes(data.id))return
    if(changeRoom(data))roomEvent()
  })
  socket.on('disconnect',()=>{
    leave(true)
    if(group.round?.members.includes(uid)){
      setTimeout(()=>{
        if(users(group).some(s=>s.data.user.id===uid))return
        const round=group.round
        if(!round || round.match || !round.members.includes(uid))return
        round.members=round.members.filter(m=>m!==uid)
        if(!round.members.length)group.round=null
        else checkMatch(group)
        update(group)
      },15000).unref()
    }
    update(group,false)
  })
  socket.on('control',data=>{
    if(!current(data) || !Number.isFinite(data.time))return
    Object.assign(group.room,{time:Math.max(0,data.time),playing:!!data.playing,at:Date.now()})
    io.to(group.id).emit('sync',group.room)
  })
  socket.on('resolution',({id,height})=>{
    if(!itemById(id)||!Number.isInteger(height)||height<120||height>8640)return
    const resolutions=user.resolutions||={}
    if((resolutions[id]||0)>=height)return
    resolutions[id]=height
    save(group)
    socket.emit('resolution',resolutions)
  })
  socket.on('preferences',patch=>{
    user.preferences={...user.preferences,...sanitizePrefs(patch)}
    save(group)
    for(const client of users(group)){
      if(client.data.user===user)client.emit('preferences',user.preferences)
    }
  })
  socket.on('flush',cb=>{if(typeof cb==='function')cb()})
  socket.on('clock', cb => { if (typeof cb === 'function') cb(Date.now()) })
  socket.on('voice', value => {
    if (!socket.data.watching) return
    socket.data.voice = !!value
    roomEvent()
  })
  socket.on('signal', data => {
    const peer = io.sockets.sockets.get(data?.to)
    if (socket.data.watching && peer?.data.watching && peer.rooms.has(group.id)) {
      peer.emit('signal',{from:socket.id, description:data.description,candidate:data.candidate})
    }
  })
})

if (process.argv.includes('--dev')) {
  const {createServer:createVite} = await import('vite')
  const vite = await createVite({
    server:{middlewareMode:true,hmr:{server},fs:{deny:['**/.env*','**/.git/**','**/.codex/**','**/storage/**','**/output/**','**/*.{db,key,pem,crt,part}']}}
  })
  app.use(vite.middlewares)
} else {
  app.use(express.static(path.join(import.meta.dirname,'dist')))
}

export const listening = new Promise((resolve,reject)=>{
  server.once('error',reject)
  server.listen(port,host,()=>{
  resolve(server.address().port)
  const protocol = process.env.TLS_CERT ? 'https' : 'http'
  console.log('Frame '+protocol+'://localhost:'+server.address().port)
  if (host === '0.0.0.0') {
    for (const address of lanAddresses) console.log(protocol+'://'+address+':'+port)
  }
  })
})
