import {_electron} from 'playwright-core'
import {join,resolve} from 'node:path'
import {dataDir,details,click,back} from './helpers.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const root=dataDir()
const out='output/acceptance/after'
mkdirSync(out,{recursive:true})
const log=[]
let app,p
let port='0'
const note=value=>{log.push(value);console.log(value)}
const info=()=>app.evaluate(({BrowserWindow})=>{
  const w=BrowserWindow.getAllWindows()[0]
  return {full:w.isFullScreen(),min:w.isMinimized(),max:w.isMaximized(),bounds:w.getBounds()}
})
async function start(){
 app=await _electron.launch({executablePath:resolve('release/1.6.0-test/win-unpacked/Frame.exe'),args:['--user-data-dir='+join(root,'windows')],env:{...process.env,PORT:port,FRAME_DATA:join(root,'data')},timeout:30000})
 p=await app.firstWindow()
 p.setDefaultTimeout(11500)
 p.on('pageerror',e=>note(e.message))
 await p.waitForSelector('.tonight')
 port=new URL(p.url()).port
}
try{
 await start()
 await details(p,'Синтел')
 await p.locator('dialog .primary').click()
 const video=p.locator('video')
 await p.waitForFunction(()=>document.querySelector('video')?.currentTime>1,null,{timeout:35000})
 await video.evaluate(v=>{v.dataset.original='true'})
 await p.mouse.move(360,270)
 await p.getByTitle('Пауза').click()
 await p.keyboard.press('Space')
 await p.waitForTimeout(600)
 assert(await video.evaluate(v=>!v.paused))
 await p.keyboard.press('Space')
 assert(await video.evaluate(v=>v.paused))
 await p.keyboard.press('Space')
 await p.getByTitle('Во весь экран').click()
 await p.waitForTimeout(460)
 assert((await info()).full)
 await p.getByTitle('Выйти из полноэкранного режима').click()
 await p.waitForTimeout(470)
 assert(!(await info()).full)
 const t=await video.evaluate(v=>v.currentTime)
 await p.getByTitle('Вернуться',{exact:true}).click()
 await p.waitForSelector('.miniRestore')
 await p.waitForTimeout(1600)
 assert(await video.evaluate((v,t)=>!v.paused&&v.currentTime>t+0.5,t))
 await p.screenshot({path:out+'/mini.jpg'})
 await p.keyboard.press('Space')
 assert(await video.evaluate(v=>v.paused))
 await p.locator('.miniPause').click()
 await p.locator('.miniRestore').click()
 assert.equal(await p.locator('video[data-original=true]').count(),1)
 assert.equal(await p.locator('video').count(),1)
 await p.getByTitle('Вернуться',{exact:true}).click()
 await p.getByTitle('Закрыть мини-плеер').click()
 assert.equal(await video.count(),0)
 const w=await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].getBounds())
 console.log('PASS space, fullscreen, minimize, return, close mini',w)
}finally{await app.close()}
