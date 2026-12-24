import {server,dataDir} from './helpers.mjs'
import {DatabaseSync} from 'node:sqlite'
import {io} from 'socket.io-client'
import {randomUUID} from 'node:crypto'
import {join} from 'node:path'
import fs from 'node:fs'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {matchResult} from '../rutube.mjs'
import {publishIndex} from '../build/publish-index.mjs'
import {indexOfNumber,numberOf,variants,episodeList,episodeAt} from '../media.js'
import {catalog} from '../catalog.js'
import {request} from 'node:http'

const sparse={episodes:[{index:19,number:20},{index:21,number:22}]}
assert.equal(episodeAt(sparse,20),undefined)
assert.equal(episodeAt(sparse,21).number,22)
const folder=dataDir()
const file=join(folder,'sample.json')
const old=[{id:'one',title:'До',year:1990,poster:'https://example.test/a'}]
fs.writeFileSync(file,JSON.stringify(old))
const updated=[{...old[0],title:'После',poster:'https://example.test/b'}]
assert.equal((await publishIndex('sample',updated,{root:folder})).changed,1)
await assert.rejects(publishIndex('sample',old,{root:folder,complete:false}))
await assert.rejects(publishIndex('sample',[],{root:folder}))
assert.deepEqual(JSON.parse(fs.readFileSync(file)),updated)
const query={title:'Пример',year:2001,season:2,episode:3}
const test=(name,context=query)=>matchResult({id:'c'.repeat(32),title:'Пример '+name,duration:280},context)
for(const name of ['S02E03','2 сезон 3 серия','сезон 2 серия 3'])assert(test(name),name)
for(const name of ['S01E03','сезон 2 серия 1','сезон 2 серия 3 трейлер','2002 S02E03','S02E03 обзор'])assert(!test(name),name)
for(const number of [0,1.5,2,100])assert.equal(numberOf(indexOfNumber(number)),number)
assert.equal(variants({id:'x',episodes:[{name:'not a source',number:1}]},0).length,0)
assert.deepEqual(episodeList({animeId:'test'}, {episodes:[0,1.5,3].map(number=>({number,streams:[{}]}))}).map(e=>e.index),['n:0','n:1.5',2])
console.log('PASS transactional publication, identity, zero/fraction, search rules')
const id='mf-bolshaya-peremena'
const group=randomUUID(),token=randomUUID()
const auth={group,token}
const legacy={id:group,members:[{id:randomUUID(),token,name:'Тест',avatar:12,progress:{[id]:{time:13,duration:4900,episode:2,source:'web',at:10}},watched:[id],tastes:{},favorite:'gone'}],saved:['gone',id],events:[],files:[],round:{deck:['gone'],match:'gone',members:[]}}
const db=new DatabaseSync(join(folder,'frame.db'))
db.exec('CREATE TABLE groups (id TEXT PRIMARY KEY,data TEXT NOT NULL)')
db.prepare('INSERT INTO groups VALUES (?,?)').run(group,JSON.stringify(legacy))
db.close()
for(let round=0;round<2;round++){
  const s=await server(folder)
  const socket=io(s.base,{auth})
  try{
    const [state]=await once(socket,'state')
    assert.equal(state.progress[id].time,13)
    assert.equal(state.progress[id].episode,2)
    assert.equal(Object.keys(state.positions).length,1)
    assert.equal(state.round,null)
    assert(state.watched.includes(id)&&state.saved.includes(id))
    socket.emit('profile',{name:'Тест',avatar:12},()=>{})
    await once(socket,'state')
    if(round)continue
    const headers={'x-group':group,'x-token':token,'Content-Type':'video/mp4'}
    const url=s.base+'/api/video?link='+id+'&episode=1'
    const send=()=>fetch(url,{method:'POST',headers,body:Buffer.from('bad codec')})
    const responses=await Promise.all([send(),send()])
    assert.deepEqual(responses.map(r=>r.status).sort(),[200,409])
    const tooBig=request(url,{method:'POST',headers:{...headers,'Content-Length':21*1024**3}})
    tooBig.on('error',()=>{})
    tooBig.flushHeaders()
    const [res]=await once(tooBig,'response')
    assert.equal(res.statusCode,413)
    tooBig.destroy()
    const cancel=request(s.base+'/api/video',{method:'POST',headers:{...headers,'Content-Length':900000}})
    cancel.on('error',()=>{})
    cancel.write('partial')
    await new Promise(resolve=>setTimeout(resolve,80))
    cancel.destroy()
    await new Promise(resolve=>setTimeout(resolve,230))
    assert(!fs.readdirSync(folder).some(f=>f.endsWith('.part')))
    console.log('PASS concurrent upload, size limit, cancellation')
    socket.emit('watch',{id,episode:2,source:'youtube'})
    const [{room}]=await once(socket,'presence')
    socket.emit('episode',{room:room.id,revision:room.revision,id,episode:99,source:'youtube'})
    await once(socket,'unavailable')
    socket.emit('episode',{room:room.id,revision:room.revision,id,episode:3,source:'youtube'})
    const [next]=await once(socket,'presence')
    assert.equal(next.room.episode,3)
    let stale=false
    socket.on('sync',()=>{stale=true})
    socket.emit('control',{room:room.id,revision:room.revision,time:55,playing:true})
    await new Promise(resolve=>setTimeout(resolve,120))
    assert.equal(stale,false)
    console.log('PASS rejected old revision and nonexistent episode')
  }finally{socket.close();await s.close()}
}
console.log('PASS restarting with old database twice')
