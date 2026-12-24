const {ipcRenderer}=require('electron')

if(process.isMainFrame){
  let previous=''
  function inspect(){
    const area=document.querySelector('#oframeplayer,#cdnplayer,#player,.b-player')
    const text=area?.innerText||document.body?.innerText||''
    const v=area?.querySelector('video')||document.querySelector('video')
    let phase='page'
    if(/в вашем регионе|в вашей стране|по требованию правообладателя/i.test(text))phase='region'
    else if(/ошибка доступа 403|доступ запрещен|доступ запрещён/i.test(text))phase='restricted'
    else if(v?.error)phase='error'
    else if(v?.readyState>=2)phase='ready'
    else if(v)phase='media'
    else if(area)phase='container'
    if(phase!==previous){
      previous=phase
      ipcRenderer.send('frame:provider-stage',phase)
    }
  }
  const timer=setInterval(inspect,500)
  window.addEventListener('DOMContentLoaded',inspect,{once:true})
  window.addEventListener('pagehide',()=>clearInterval(timer),{once:true})
}
