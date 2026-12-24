import {mountRutube} from '../rutube.mjs'
import {server} from './helpers.mjs'
import {once} from 'node:events'
import {io} from 'socket.io-client'
import assert from 'node:assert/strict'
import express from 'express'
import {createServer} from 'node:http'

const savedFetch=globalThis.fetch
const app=express()
mountRutube(app)
const test=createServer(app)
test.listen(0,'127.0.0.1')
await once(test,'listening')
const host='http://127.0.0.1:'+test.address().port
const upstream='https://test.rtbcdn.ru/video/master.m3u8'
const candidate='a'.repeat(32)
const path='/api/rutube/'+candidate+'/master.m3u8'
const queries=[]
let poisoned=false
const start=Date.now
try{
  globalThis.fetch=async input=>{
    const url=new URL(input)
    if(url.pathname.includes('search')){
      queries.push(url.searchParams.get('query'))
      return Response.json({results:[]})
    }
    if(url.pathname.includes('/play/options/'))return Response.json({video_balancer:{m3u8:upstream}})
    if(url.href===upstream)return new Response(poisoned?'#EXTM3U\nhttps://unrelated.invalid/x':'#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=400000\n720/index.m3u8')
    if(url.pathname==='/video/720/index.m3u8')return new Response('#EXTM3U\n#EXT-X-MAP:URI="../init.mp4"\n#EXTINF:4\npart.ts')
    if(!['/video/init.mp4','/video/720/part.ts'].includes(url.pathname))throw Error('wrong path')
    return new Response(new Uint8Array([5,6,7]))
  }
  await savedFetch(host+'/api/rutube/search?title=sample&year=2000&season=2&episode=3')
  assert.deepEqual(queries,['sample 2000 2 сезон 3 серия','sample 2 сезон 3 серия'])
  const playlist=await (await savedFetch(host+path)).text()
  const nested=playlist.split('\n').at(-1)
  const data=await (await savedFetch(host+nested)).text()
  const init=data.match(/URI="([^"]+)"/)[1]
  assert(!data.includes('rtbcdn'))
  for(const segment of [init,data.split('\n').at(-1)]){
    assert.equal((await (await savedFetch(host+segment)).arrayBuffer()).byteLength,3)
  }
  Date.now=()=>start()+7*3600*1000
  assert.equal((await savedFetch(host+init)).status,410)
  Date.now=start
  poisoned=true
  assert.equal((await savedFetch(host+path)).status,502)
  console.log('PASS nested playlists, segment, init, expiry, rejected host, year retry')
}finally{
  Date.now=start
  globalThis.fetch=savedFetch
  test.close()
}

const s=await server()
const clients=[]
try{
  async function connect(invite){
    const auth=await (await fetch(s.base+'/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({invite})})).json()
    const socket=io(s.base,{auth})
    clients.push(socket)
    const [state]=await once(socket,'state')
    return {socket,auth,state}
  }
  const owner=await connect()
  const friend=await connect(owner.auth.group)
  const offline=await connect(owner.auth.group)
  const players=[owner,friend,offline]
  let current
  for(const who of players){
    const pending=once(owner.socket,'state')
    who.socket.emit('joinRound')
    ;[current]=await pending
  }
  assert.equal(current.round.members.length,3)
  for(const who of [friend,owner]){
    const pending=once(owner.socket,'state')
    who.socket.emit('vote',{round:current.round.id,id:current.round.deck[0],like:true})
    ;[current]=await pending
  }
  assert.equal(current.round.match,null)
  const match=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('disconnected vote timeout')),19000)
    owner.socket.on('state',state=>{
      if(!state.round?.match)return
      clearTimeout(timer)
      resolve(state.round)
    })
  })
  offline.socket.close()
  assert.equal((await match).match,current.round.deck[0])
  console.log('PASS match after disconnect')
}finally{
  clients.forEach(socket=>socket.close())
  await s.close()
}
