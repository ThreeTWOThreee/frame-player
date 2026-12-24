const { app, BrowserWindow, session, dialog, ipcMain } = require('electron')
const path = require('node:path')

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  let window
  app.setAppUserModelId('cinema.frame.desktop')
  app.on('second-instance',()=>{
    if(window?.isMinimized()) window.restore()
    window?.focus()
  })
  app.whenReady().then(async()=>{
    process.env.FRAME_DATA ||= path.join(app.getPath('userData'),'cinema')
    process.env.PORT ||= app.isPackaged ? '5189' : '0'
    process.env.HOST = '127.0.0.1'
    const backend=import('./server.mjs')
    session.defaultSession.setPermissionRequestHandler((contents,permission,done,details)=>{
      const trusted = details.isMainFrame && contents?.getURL().startsWith(url+'/')
      done(!!trusted && (['clipboard-sanitized-write','fullscreen'].includes(permission) ||
        (permission==='media' && details.mediaTypes?.every(type=>type==='audio'))))
    })
    window = new BrowserWindow({
      width:1420,height:940,minWidth:850,minHeight:620,titleBarStyle:'hidden',
      titleBarOverlay:{color:'#151519',symbolColor:'#f6f6f7',height:46},
      backgroundColor:'#0b0b0d',autoHideMenuBar:true,show:false,
      title:'Frame',webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,autoplayPolicy:'no-user-gesture-required'}
    })
    const {listening}=await backend
    const url='http://127.0.0.1:'+await listening
    let closing=false
    let closeApproved=false
    let wasMaximized=false
    const trusted=event=>event.sender===window.webContents && event.senderFrame===window.webContents.mainFrame
    function finishClose(){
      if(closeApproved || !closing || window.isDestroyed())return
      closeApproved=true
      window.close()
    }
    window.on('close',event=>{
      if(closeApproved || window.webContents.isDestroyed())return
      event.preventDefault()
      if(closing)return
      closing=true
      window.webContents.send('frame:flush')
      setTimeout(finishClose,1300).unref()
    })
    ipcMain.on('frame:flushed',event=>{if(trusted(event))finishClose()})
    ipcMain.handle('frame:window-state',event=>trusted(event)?{
      full:window.isFullScreen(),maximized:window.isMaximized()
    }:null)
    ipcMain.on('frame:caption',(event,day)=>{
      if(trusted(event))window.setTitleBarOverlay({color:day?'#ffffff':'#151519',symbolColor:day?'#18181c':'#f6f6f7'})
    })
    ipcMain.handle('frame:fullscreen',(event,enabled)=>{
      if(!trusted(event))return false
      if(enabled && !window.isFullScreen())wasMaximized=window.isMaximized()
      window.setFullScreen(enabled===true)
      return window.isFullScreen()
    })
    const updateFull=()=>window.webContents.send('frame:fullscreen',window.isFullScreen())
    window.on('enter-full-screen',updateFull)
    window.on('leave-full-screen',()=>{
      if(wasMaximized && !window.isMaximized())window.maximize()
      wasMaximized=false
      updateFull()
    })
    window.webContents.on('before-input-event',(event,input)=>{
      if(input.key==='Escape' && window.isFullScreen()){
        event.preventDefault()
        if(input.type==='keyDown' && !input.isAutoRepeat)window.webContents.send('frame:escape')
      }
    })
    window.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    require('./online.cjs')(window)
    window.webContents.on('will-navigate',(event,link)=>{
      if(!link.startsWith(url+'/')) event.preventDefault()
    })
    window.once('ready-to-show',()=>window.show())
    await window.loadURL(url)
  }).catch(error=>{
    dialog.showErrorBox('Не удалось запустить Frame',error.message)
    app.quit()
  })
  app.on('window-all-closed',()=>app.quit())
}
