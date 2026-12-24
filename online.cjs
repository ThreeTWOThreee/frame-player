const {WebContentsView,ipcMain,session}=require('electron')
const titles=new Map(require('./cinema.json').map(item=>[item.id,item.href]))
const aidaEpisodes=[142407,142405,142404,142409,142406,142411,142410,152280]

function allowed(link){
  const u=new URL(link)
  return u.protocol==='https:' && ['hdrezka.ag','hdrezka-home.tv'].includes(u.hostname)
}

function probePlayer(){
  const container=document.querySelector('#oframeplayer,#cdnplayer,#player,.b-player')
  if(/в вашем регионе|в вашей стране|по требованию правообладателя/i.test(document.body?.innerText||'')){
    return {blocked:true}
  }
  const video=container?container.querySelector('video'):document.querySelector('video')
  if(!video){
    return {present:false}
  }
  if(!video.dataset.frameMedia){
    video.dataset.frameMedia='active'
    // Keep the site's media element in its own document, with Frame's controls outside it.
    const host=video.closest('#oframeplayer,#cdnplayer,#player')||video.parentElement
    for(let node=host.parentElement;node;node=node.parentElement){
      node.style.setProperty('transform','none','important')
      node.style.setProperty('overflow','visible','important')
    }
    host.style.cssText+=';position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483647!important;background:black'
    video.style.cssText+=';width:100%!important;height:100%!important;object-fit:contain!important'
    document.documentElement.style.overflow='hidden'
  }
  return {present:true,mediaError:!!video.error,frames:video.getVideoPlaybackQuality().totalVideoFrames,time:video.currentTime,duration:video.duration,paused:video.paused,volume:video.volume}
}

function operate(action,value){
  const video=document.querySelector('video[data-frame-media]')
  if(!video) return
  if(action==='play') video.play().catch(()=>{})
  if(action==='pause') video.pause()
  if(action==='seek') video.currentTime=Math.max(0,Math.min(video.duration||0,value))
  if(action==='volume'){
    video.volume=Math.min(1,Math.max(value,0))
    video.muted=value===0
  }
}

function registerPlayer(window){
  let active
  let mini=false
  ipcMain.on('frame:mini',(event,enabled)=>{
    if(event.sender!==window.webContents||event.senderFrame!==window.webContents.mainFrame)return
    mini=enabled===true
    resize()
  })
  ipcMain.on('frame:provider-stage',(event,stage)=>{
    if(active && !active.start && active.view.webContents===event.sender && event.senderFrame===event.sender.mainFrame){
      window.webContents.send('frame:provider-stage',active.key,stage)
    }
  })
  const isolated=session.fromPartition('frame-online')
  isolated.setPermissionCheckHandler(()=>false)
  isolated.setPermissionRequestHandler((web,permission,done)=>done(false))
  isolated.on('will-download',event=>event.preventDefault())
  function close(){
    if(!active) return
    const {view}=active
    active=null
    if(!window.isDestroyed()) window.contentView.removeChildView(view)
    if(!view.webContents.isDestroyed()) view.webContents.close()
  }
  function resize(){
    if(!active||window.isDestroyed())return
    const [width,height]=window.getContentSize()
    if(mini){
      const w=Math.min(360,Math.round(width*0.36))
      const h=Math.round(w*9/16)
      active.view.setBounds({x:width-w-22,y:height-h-106,width:w,height:h-42})
      return
    }
    active.view.setBounds({x:0,y:68,width,height:Math.max(height-(active.start?68:152),1)})
  }
  window.on('resize',resize)
  window.on('closed',close)
  ipcMain.handle('frame:online',async(event,key,action,value)=>{
    if(event.sender!==window.webContents || event.senderFrame!==window.webContents.mainFrame) return
    if(action==='start'){
      const id=Number.isInteger(value) && aidaEpisodes[value]
      if(!id)return {error:true}
      close()
      const studio=session.fromPartition('persist:frame-start')
      studio.setPermissionRequestHandler((web,permission,done)=>done(permission==='fullscreen'))
      studio.setPermissionCheckHandler((web,permission)=>permission==='fullscreen')
      const view=new WebContentsView({webPreferences:{session:studio,contextIsolation:true,nodeIntegration:false,sandbox:true}})
      const wc=view.webContents
      active={key,view,start:true}
      wc.setWindowOpenHandler(()=>({action:'deny'}))
      const guard=(evt,href)=>{
        const url=new URL(href)
        if(url.protocol!=='https:' || !/(^|\.)start\.ru$/.test(url.hostname))evt.preventDefault()
      }
      wc.on('will-navigate',guard)
      wc.on('will-redirect',guard)
      resize()
      window.contentView.addChildView(view)
      try{
        await wc.loadURL('https://start.ru/watch/ayda/'+id)
        return {loaded:true}
      }catch{
        if(active?.view===view)close()
        return {error:true}
      }
    }
    if(action==='open'){
      close()
      const path=titles.get(value)
      if(!path) return {error:true}
      const view=new WebContentsView({webPreferences:{
        session:isolated,contextIsolation:true,nodeIntegration:false,sandbox:true,
        preload:require('node:path').join(__dirname,'provider-status.cjs'),
        webSecurity:true,autoplayPolicy:'no-user-gesture-required'
      }})
      const wc=view.webContents
      active={key,view}
      wc.setWindowOpenHandler(()=>({action:'deny'}))
      wc.on('will-navigate',e=>e.preventDefault())
      wc.on('will-redirect',(e,href)=>{if(!allowed(href)) e.preventDefault()})
      wc.on('before-input-event',(e,input)=>{
        if(input.key==='Escape' && window.isFullScreen()) window.setFullScreen(false)
      })
      try{
        const ready=new Promise(resolve=>wc.once('dom-ready',()=>resolve(200)))
        const denied=new Promise(resolve=>wc.on('did-navigate',(_,url,status)=>{
          if(status>=400)resolve(status)
        }))
        const status=await Promise.race([ready,denied,wc.loadURL('https://hdrezka.ag'+path).then(()=>200)])
        if(status>=400)return {error:true,status}
        if(active?.view!==view || !allowed(wc.getURL()))return {error:true}
        return {loaded:true}
      }catch{return {error:true}}
    }
    if(!active||active.key!==key) return
    if(action==='close') return close()
    const {view}=active
    if(!allowed(view.webContents.getURL()))return {error:true}
    if(action==='status'){
      const state=await view.webContents.executeJavaScriptInIsolatedWorld(101,[{code:'('+probePlayer.toString()+')()'}])
      if(active?.view===view && state.present && !active.attached){
        active.attached=true
        resize()
        window.contentView.addChildView(view)
      }
      return state
    }
    if(['play','pause','seek','volume'].includes(action) && Number.isFinite(value)){
      const args=JSON.stringify([action,value])
      await view.webContents.executeJavaScriptInIsolatedWorld(101,[{code:'('+operate.toString()+')(...'+args+')'}],true)
    }
  })
}
module.exports=registerPlayer
