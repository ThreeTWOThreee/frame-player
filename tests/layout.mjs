import {_electron} from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import {dataDir,details,click,back} from './helpers.mjs'
const root=dataDir()
const before=process.argv.includes('--before')
const version=before?'1.5.0':'1.6.0'
const out='output/acceptance/'+(before?'before':'after')
fs.mkdirSync(out,{recursive:true})
const app=await _electron.launch({executablePath:path.resolve('release/'+version+'-test/win-unpacked/Frame.exe'),args:['--user-data-dir='+path.join(root,'user')],env:{...process.env,PORT:'0',FRAME_DATA:path.join(root,'data')},timeout:30000})
const p=await app.firstWindow()
p.setDefaultTimeout(12000)
const snap=async name=>{await p.waitForTimeout(500);await p.screenshot({path:out+'/'+name+'.jpg',quality:84})}
const info=()=>app.evaluate(({BrowserWindow,app})=>{
 const w=BrowserWindow.getAllWindows()[0]
 return {version:app.getVersion(),max:w.isMaximized(),min:w.isMinimized(),full:w.isFullScreen(),bounds:w.getBounds()}
})
try{
 await p.waitForSelector('.tonight')
 console.log(await info())
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].maximize())
 await p.waitForTimeout(370)
 console.log(await info())
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].unmaximize())
 await p.waitForTimeout(340)
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].minimize())
 await p.waitForTimeout(390)
 console.log('minimized',(await info()).min)
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].restore())
 await details(p,'Хантер х Хантер')
 await p.locator('.episodeGrid button').first().waitFor({timeout:26000})
 const dialog=p.locator('dialog')
 await dialog.evaluate(d=>d.style.maxHeight='95vh')
 for(const w of [360,494,680])for(const zoom of [100,125,150]){
   await dialog.evaluate((d,{w,zoom})=>{d.style.width=w+'px';d.style.zoom=zoom/100;d.scrollTop=d.querySelector('.viewerMenu').offsetTop-26},{w,zoom})
   await dialog.locator('[aria-label="Серия"]').first().focus()
   await p.waitForTimeout(140)
   console.log(w,zoom,await dialog.evaluate(d=>[d.clientWidth,d.scrollWidth]))
   if(!before && w===494 && zoom===100){
     await dialog.getByTitle('Открыть список · Серия').click()
     await dialog.screenshot({path:out+'/open-episode.png'})
     await p.keyboard.press('Escape')
   }
   await dialog.screenshot({path:out+'/card-'+w+'-'+zoom+'.png'})
 }
 await p.keyboard.press('Escape')
 if(before){
   await details(p,'Синтел')
   await p.locator('dialog .primary').click()
   await p.waitForFunction(()=>document.querySelector('video')?.currentTime>0.5,null,{timeout:25000})
   await p.mouse.move(400,300)
   await p.waitForTimeout(3800)
   console.log('idle before mouse',await p.locator('.player').getAttribute('class'))
   await p.mouse.move(540,370)
   console.log('mouse wake',await p.locator('.player').getAttribute('class'))
   await click(p,'Пауза')
   await p.locator('video').evaluate(v=>v.currentTime=60)
   await p.waitForTimeout(670)
   for(const key of ['ArrowRight','ArrowRight','ArrowLeft'])await p.keyboard.press(key)
   console.log('after arrows',await p.locator('video').evaluate(v=>[v.currentTime,v.paused,document.activeElement?.tagName]))
   await click(p,'Во весь экран')
   await p.waitForTimeout(520)
   await click(p,'Настройки плеера')
   await p.keyboard.press('Escape')
   await p.waitForTimeout(470)
   console.log('Esc with menu',await info(),await p.locator('.settingsPanel').count())
   await back(p)
 }
}finally{await app.close()}
