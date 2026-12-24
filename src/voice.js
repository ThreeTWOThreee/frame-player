import {useEffect,useRef,useState} from 'react'
import {useFrame} from './ui'

export function useVoice(active){
  const {state,socket,notify}=useFrame()
  const [mic,setMic]=useState(null)
  const [speaking,setSpeaking]=useState([])
  const micRef=useRef()
  const links=useRef(new Map())
  const audio=useRef(null)
  const meters=useRef(new Map())
  const mounted=useRef(true)

  function measure(id,stream){
    const ctx=audio.current ||= new AudioContext()
    ctx.resume().catch(()=>{})
    const meter=ctx.createAnalyser()
    meter.fftSize=1024
    ctx.createMediaStreamSource(stream).connect(meter)
    meters.current.set(id,{meter,buf:new Uint8Array(meter.fftSize),last:0})
  }
  async function toggleMic(){
    if(micRef.current){
      micRef.current.getTracks().forEach(track=>track.stop())
      micRef.current=null
      meters.current.delete(socket.id)
      socket.emit('voice',false)
      setMic(null)
      return
    }
    if(!navigator.mediaDevices?.getUserMedia) return notify('Для микрофона нужен HTTPS или localhost')
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
      if(!mounted.current || micRef.current){
        stream.getTracks().forEach(t=>t.stop())
        return
      }
      measure(socket.id,stream)
      micRef.current=stream
      setMic(stream)
      socket.emit('voice',true)
    }catch{notify('Проверьте доступ к микрофону в браузере')}
  }
  function drop(id){
    const link=links.current.get(id)
    if(!link) return
    link.pc.close()
    if(link.player) link.player.srcObject=null
    links.current.delete(id)
    meters.current.delete(id)
  }
  function connect(id){
    if(links.current.has(id)) return links.current.get(id)
    const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]})
    const link={pc,waiting:[]}
    links.current.set(id,link)
    if(micRef.current) pc.addTrack(micRef.current.getAudioTracks()[0],micRef.current)
    else pc.addTransceiver('audio',{direction:'recvonly'})
    pc.onicecandidate=({candidate})=>{
      if(candidate) socket.emit('signal',{to:id,candidate})
    }
    pc.ontrack=({track})=>{
      const stream=new MediaStream([track])
      link.player=new Audio()
      link.player.srcObject=stream
      link.player.play().catch(()=>notify('Нажмите на плеер для звука'))
      measure(id,stream)
    }
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState==='failed') notify('Голосовая связь недоступна')
    }
    return link
  }
  useEffect(()=>{
    if(!active) return
    async function signal({from,description,candidate}){
      try{
        const {pc,waiting}=connect(from)
        if(candidate){
          if(!pc.remoteDescription) waiting.push(candidate)
          else await pc.addIceCandidate(candidate)
          return
        }
        await pc.setRemoteDescription(description)
        for(const entry of waiting.splice(0)) await pc.addIceCandidate(entry)
        if(description.type==='offer'){
          await pc.setLocalDescription(await pc.createAnswer())
          socket.emit('signal',{to:from,description:pc.localDescription})
        }
      }catch{if(links.current.has(from)) notify('Не удалось подключить собеседника')}
    }
    function resume(){
      audio.current?.resume()
      for(const {player} of links.current.values()) if(player?.paused) player.play().catch(()=>{})
    }
    function reconnect(){
      for(const id of links.current.keys()) drop(id)
      if(micRef.current) socket.emit('voice',true)
    }
    socket.on('connect',reconnect)
    socket.on('signal',signal)
    document.addEventListener('pointerdown',resume)
    const timer=setInterval(()=>{
      const voices=[]
      for(const [id,entry] of meters.current){
        entry.meter.getByteTimeDomainData(entry.buf)
        let power=0
        for(const sample of entry.buf) power+=(sample-128)**2
        if(Math.sqrt(power/entry.buf.length)>4) entry.last=Date.now()
        if(Date.now()-entry.last<480) voices.push(id)
      }
      setSpeaking(prev=>prev.join()===voices.join()?prev:voices)
    },75)
    return ()=>{
      mounted.current=false
      socket.off('signal',signal)
      socket.off('connect',reconnect)
      document.removeEventListener('pointerdown',resume)
      clearInterval(timer)
      for(const id of links.current.keys()) drop(id)
      micRef.current?.getTracks().forEach(track=>track.stop())
      audio.current?.close()
    }
  },[active])

  useEffect(()=>{
    if(!active) return
    const self=state.watching.find(p=>p.socket===socket.id)
    if(!self || self.voice!==!!mic) return
    const others=state.watching.filter(p=>p!==self && (self.voice||p.voice))
    for(const id of links.current.keys()){
      if(!others.some(p=>p.socket===id)) drop(id)
    }
    for(const peer of others) {
      const id=peer.socket
      const {pc}=connect(id)
      const sender=pc.getTransceivers()[0].sender
      if(sender.track!==mic?.getAudioTracks()[0] && (sender.track || mic)){
        sender.replaceTrack(mic?.getAudioTracks()[0]||null).catch(()=>{})
        pc.getTransceivers()[0].direction=mic?'sendrecv':'recvonly'
      }
      const signature=String(self.voice)+peer.voice
      const link=links.current.get(id)
      if(link.signature===signature) continue
      link.signature=signature
      if(socket.id<id && pc.signalingState==='stable'){
        pc.createOffer().then(offer=>pc.setLocalDescription(offer)).then(()=>{
          socket.emit('signal',{to:id,description:pc.localDescription})
        }).catch(()=>{})
      }
    }
  },[state.watching,mic,active])
  return {mic,toggleMic,speaking}
}
