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
async function shut(){
 const closed=app.waitForEvent('close',{timeout:15000})
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].close())
 await closed
 app=null
}
async function shot(name){
 await p.waitForTimeout(360)
 await p.screenshot({path:out+'/'+name+'.jpg',quality:90})
}
const current=()=>p.locator('video').evaluate(v=>v.currentTime)
const seek=async time=>{
 await p.locator('.playerBottom input').first().evaluate((el,n)=>{
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,n)
  el.dispatchEvent(new Event('input',{bubbles:true}))
 },time)
 await p.waitForTimeout(600)
}
const wake=async()=>{
 await p.mouse.move(260,340)
 await p.mouse.move(430,360)
}
const ready=()=>p.waitForFunction(()=>document.querySelector('.player')?.dataset.phase==='Воспроизведение',null,{timeout:35000})
const press=async()=>{
 for(const key of ['ArrowRight','ArrowRight','ArrowLeft'])await p.keyboard.press(key)
 await p.waitForTimeout(650)
}
const tool=async title=>{
 const action={'Развернуть':'maximize','Восстановить':'unmaximize','Свернуть':'minimize'}[title]
 if(action)await app.evaluate(({BrowserWindow},action)=>BrowserWindow.getAllWindows()[0][action](),action)
 else await p.getByTitle(title,{exact:true}).first().click()
 await p.waitForTimeout(470)
}
async function chooseSeason(id){
 await wake()
 await p.locator('.player select[aria-label="Сезон"]').selectOption(id)
 await p.waitForFunction(id=>document.querySelector('.player [aria-label="Сезон"]')?.value===id,id)
 await ready()
}
const frame=()=>p.locator('video').evaluate(v=>({time:v.currentTime,height:v.videoHeight,width:v.videoWidth,paused:v.paused,vol:v.volume,bytes:v.webkitVideoDecodedByteCount}))
try{
 await start()
 await details(p,'Провожающая в последний путь Фрирен')
 await p.locator('.episodeGrid button').first().waitFor()
 await p.getByTitle('Открыть список · Сезон').click()
 await shot('seasons')
 await p.keyboard.press('Escape')
 await click(p,'Серия 3')
 await ready()
 await wake()
 await tool('Настройки плеера')
 const levels=await p.locator('.qualities button').allTextContents()
 note(levels)
 await p.locator('.qualities button').filter({hasText:/^480p/}).click()
 await p.waitForFunction(()=>document.querySelector('video').videoHeight===480,null,{timeout:24000})
 note(await frame())
 await shot('quality480')
 await p.locator('.qualities button').filter({hasText:'Максимальное'}).click()
 await p.waitForFunction(()=>document.querySelector('video').videoHeight>=720,null,{timeout:24000})
 note(await frame())
 await shot('qualityMax')
 await p.locator('.qualities button').first().click()
 await p.waitForTimeout(1400)
 note(await frame())
 await p.keyboard.press('Escape')
 await wake()
 await tool('Пауза')
 await seek(33)
 await chooseSeason('al-10085')
 await wake()
 await p.locator('.player select[aria-label="Серия"]').selectOption('2')
 await ready()
 note(['S2E3',await frame()])
 await wake()
 await tool('Во весь экран')
 await tool('Пауза')
 await seek(60)
 await press()
 assert(Math.abs(await current()-70)<1)
 await p.locator('.titleLink').click()
 await p.waitForSelector('dialog .actions')
 assert.equal(await p.locator('dialog [aria-label="Сезон"]').inputValue(),'al-10085')
 assert.equal(await p.locator('dialog [aria-label="Серия"]').inputValue(),'2')
 await click(p,'Продолжить')
 await ready()
 note(['continued',await frame()])
 assert(Math.abs(await current()-70)<3)
 await wake()
 await tool('Пауза')
 await shut()
 await start()
 await p.locator('.wide .poster').first().click()
 await ready()
 note(['S2 after restart',await frame()])
 assert(Math.abs(await current()-70)<4)
 await chooseSeason('frieren')
 note(['S1 after restart',await frame()])
 assert(Math.abs(await current()-33)<3)
 await back(p)
 await details(p,'Хантер х Хантер')
 await click(p,'141–148')
 await shot('hunter-last')
 await click(p,'Серия 148')
 await p.waitForTimeout(4900)
 await tool('Развернуть')
 assert((await info()).max)
 await tool('Восстановить')
 await back(p)
 await shut()
}finally{
 if(app){await shot('journey-diagnostic').catch(()=>{});await app.close()}
 writeFileSync(out+'/journey.json',JSON.stringify(log,null,2))
}
