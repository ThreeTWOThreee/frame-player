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
try{
 await start()
 const normal=await info()
 for(let n=0;n<3;n++){
   await tool('Развернуть')
   assert((await info()).max)
   await tool('Восстановить')
   assert.deepEqual((await info()).bounds,normal.bounds)
 }
 await tool('Свернуть')
 assert((await info()).min)
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].restore())
 note('Windows 3 cycles and minimize passed')
 await details(p,'Синтел')
 await p.locator('dialog .primary').click()
 await ready()
 await wake()
 await shot('visible')
 await p.waitForTimeout(3500)
 await shot('hidden')
 assert(await p.locator('.player').evaluate(el=>el.classList.contains('idle')))
 await wake()
 await shot('awake')
 await tool('Пауза')
 await seek(60)
 await p.getByTitle('Воспроизвести').click()
 await tool('Пауза')
 await press()
 note(['arrows',await current()])
 assert(Math.abs(await current()-70)<2)
 assert(await p.locator('video').evaluate(v=>v.paused))
 await seek(3)
 await p.keyboard.press('ArrowLeft')
 assert(await current()<0.5)
 await tool('Во весь экран')
 await tool('Настройки плеера')
 await p.keyboard.press('Escape')
 assert(await p.locator('.settingsPanel').count()===0)
 assert((await info()).full)
 await p.keyboard.press('Escape')
 await p.waitForTimeout(480)
 assert(!(await info()).full)
 await tool('Развернуть')
 await tool('Во весь экран')
 await seek(60)
 await tool('Выйти из полноэкранного режима')
 assert((await info()).max)
 await tool('Восстановить')
 await tool('Во весь экран')
 await p.locator('.titleLink').click()
 await p.locator('.detailsDialog').waitFor()
 await p.waitForTimeout(600)
 assert(!(await info()).full)
 assert.equal(await p.locator('video').count(),0)
 await click(p,'Продолжить')
 await ready()
 note(['returned',await current()])
 assert(Math.abs(await current()-60)<3)
 await wake()
 await tool('Пауза')
 await seek(82)
 await shut()
 await start()
 await p.locator('.wide .poster').first().click()
 await ready()
 note(['restart',await current()])
 assert(Math.abs(await current()-82)<3)
 await back(p)
 await tool('Настройки')
 await shot('settings')
 await click(p,'Дневная')
 await shot('day')
 await click(p,'Кинозал')
 await shot('theatre')
 await click(p,'Север')
 await p.getByTitle('Горы').click()
 await p.locator('input[aria-label="Затемнение"]').focus()
 await p.keyboard.press('ArrowRight')
 await shot('north')
 await click(p,'Управление')
 await p.getByLabel('Шаг перемотки').selectOption('15')
 await p.getByLabel('Скрывать панель').selectOption('5')
 await click(p,'Сохранить')
 await p.waitForTimeout(500)
 await shut()
 await start()
 await p.waitForSelector('html[data-theme="north"]')
 await click(p,'Профиль')
 await click(p,'Новый профиль')
 await p.getByRole('textbox',{name:'Имя',exact:true}).fill('Тест тем')
 await click(p,'Создать профиль')
 await p.locator('.profile[title="Тест тем"]').waitFor()
 await p.waitForSelector('html[data-theme="frame"]')
 await click(p,'Профиль')
 await p.locator('.switchProfiles button').first().click()
 await p.waitForSelector('html[data-theme="north"]')
 await tool('Настройки')
 await click(p,'Управление')
 assert.equal(await p.getByLabel('Шаг перемотки').inputValue(),'15')
 assert.equal(await p.getByLabel('Скрывать панель').inputValue(),'5')
 await click(p,'Оформление')
 await click(p,'Сбросить раздел')
 await click(p,'Сохранить')
 await click(p,'Управление')
 assert.equal(await p.getByLabel('Шаг перемотки').inputValue(),'15')
 await click(p,'Главная')
 await p.locator('.wide .poster').first().click()
 await ready()
 await wake()
 await p.waitForTimeout(3750)
 assert.equal(await p.locator('.idle').count(),0)
 await p.waitForTimeout(1750)
 assert.equal(await p.locator('.idle').count(),1)
 await wake()
 await tool('Пауза')
 const from=await current()
 await press()
 assert(Math.abs(await current()-from-15)<1)
 note('Preferences restart, reset one group, 5s auto-hide and 15s seek passed')
 await shut()
}finally{
 if(app){
   await p?.screenshot({path:out+'/diagnostic.jpg'}).catch(()=>{})
   await app.close()
 }
 writeFileSync(out+'/window.json',JSON.stringify(log,null,2))
}
