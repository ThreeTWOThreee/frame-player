const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('frameWindow',{
  state:()=>ipcRenderer.invoke('frame:window-state'),
  flushed:()=>ipcRenderer.send('frame:flushed'),
  nativeCaption:true,
  setMini:enabled=>ipcRenderer.send('frame:mini',enabled),
  caption:day=>ipcRenderer.send('frame:caption',day),
  onProviderStage:callback=>{
    const report=(_,key,stage)=>callback(key,stage)
    ipcRenderer.on('frame:provider-stage',report)
    return ()=>ipcRenderer.removeListener('frame:provider-stage',report)
  },
  onMaximized:handler=>{
    const update=(_,value)=>handler(value)
    ipcRenderer.on('frame:maximized',update)
    return ()=>ipcRenderer.removeListener('frame:maximized',update)
  },
  online:(key,action,value=0)=>ipcRenderer.invoke('frame:online',key,action,value),
  fullscreen:enabled=>ipcRenderer.invoke('frame:fullscreen',enabled),
  onFullscreen:handler=>{
    const update=(_,full)=>handler(full)
    ipcRenderer.on('frame:fullscreen',update)
    return ()=>ipcRenderer.removeListener('frame:fullscreen',update)
  }
})

ipcRenderer.on('frame:flush',()=>window.dispatchEvent(new Event('frame:flush')))
ipcRenderer.on('frame:escape',()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',cancelable:true})))
