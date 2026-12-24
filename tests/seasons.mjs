import {server,chrome,click,details,back,enter,identity} from './helpers.mjs'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import path from 'node:path'
const s=await server()
const b=await chrome()
const errors=[]
async function make(){
  const p=await b.newPage()
  p.setDefaultTimeout(18000)
  p.on('pageerror',err=>errors.push(err.message))
  await p.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      const ctx=new AudioContext()
      const osc=ctx.createOscillator()
      const out=ctx.createMediaStreamDestination()
      osc.connect(out)
      osc.start()
      return out.stream
    }
  })
  return p
}
const p=await make()
const g=await make()
const title='Провожающая в последний путь Фрирен'
async function playing(page,season,episode){
  await page.waitForFunction(([s,e])=>document.querySelector('.player [aria-label="Сезон"]')?.value===s &&
    document.querySelector('.player [aria-label="Серия"]')?.value===e &&
    document.querySelector('video')?.readyState>=2,[season,String(episode-1)],{timeout:32000})
  assert.equal(await page.locator('video').count(),1)
}
async function wake(page){
  await page.mouse.move(90,250)
  await page.mouse.move(110,260)
}
async function selectSeason(page,id){
  await wake(page)
  await page.locator('.player [aria-label="Сезон"]').selectOption(id)
}
const time=p=>p.locator('video').evaluate(v=>v.currentTime)
try{
 await enter(p,s.base)
 await details(p,title)
 await click(p,'21–28')
 await click(p,'Серия 28')
 await playing(p,'frieren',28)
 await p.waitForTimeout(1400)
 await wake(p)
 await click(p,'Во весь экран')
 await click(p,'Пауза')
 await click(p,'Вперёд на 10 секунд')
 await p.waitForTimeout(1600)
 const saved=await time(p)
 await click(p,'Следующая')
 await playing(p,'al-10085',1)
 assert(await p.evaluate(()=>!!document.fullscreenElement))
 await p.waitForTimeout(1300)
 await wake(p)
 await click(p,'Предыдущая')
 await playing(p,'frieren',28)
 assert(Math.abs(await time(p)-saved)<=2)
 console.log('PASS S01E28 > S02E01 > S01E28, full screen, resume',saved,await time(p))
 await p.keyboard.press('Escape')
 await wake(p)
 await p.locator('video').evaluate(v=>{v.currentTime=v.duration-0.8})
 await playing(p,'al-10085',1)
 console.log('PASS auto-next across season')
 await back(p)
 await details(p,title)
 await p.locator('dialog [aria-label="Серия"]').selectOption('27')
 await p.locator('dialog .actions .glass').first().click()
 await playing(p,'frieren',28)
 await click(p,'Воспроизвести')
 const group=(await identity(p)).group
 await enter(g,s.base,group)
 await playing(g,'frieren',28)
 await wake(p)
 await click(p,'Включить микрофон')
 await g.locator('.speaking').first().waitFor()
 await selectSeason(p,'al-10085')
 await playing(p,'al-10085',1)
 await playing(g,'al-10085',1)
 await g.locator('.speaking').first().waitFor()
 await wake(g)
 const beforeDetails=await time(p)
 await g.locator('.titleLink').click()
 await g.locator('dialog .actions,dialog .episodeGrid').first().waitFor()
 await g.waitForTimeout(1400)
 assert((await time(p))>beforeDetails)
 await g.getByRole('dialog').getByRole('button',{name:'Вернуться в комнату'}).click()
 await playing(g,'al-10085',1)
 await wake(g)
 await click(g,'Настройки плеера')
 await g.locator('.qualities button').filter({hasText:/^480p/}).click()
 await g.keyboard.press('Escape')
 await wake(p)
 await click(p,'Настройки плеера')
 assert.equal(await p.locator('.qualities button').first().getAttribute('aria-pressed'),'true')
 await p.keyboard.press('Escape')
 await g.waitForTimeout(2000)
 console.log('PASS guest title, uninterrupted playback and individual quality')
 await wake(g)
 await click(g,'Пауза')
 await click(g,'Вперёд на 10 секунд')
 await p.waitForTimeout(2200)
 assert(Math.abs(await time(g)-await time(p))<2)
 console.log('PASS room voices, shared season, pause, seek')
 await back(g)
 await p.context().setOffline(true)
 await p.waitForTimeout(2200)
 await p.context().setOffline(false)
 await p.waitForTimeout(5000)
 await playing(p,'al-10085',1)
 await g.reload()
 await g.locator('.roomBar').first().waitFor()
 await g.locator('.roomBar').first().click()
 await playing(g,'al-10085',1)
 assert(Math.abs(await time(g)-await time(p))<2)
 console.log('PASS last viewer reconnect and join')
 assert.deepEqual(errors,[])
}finally{
 if(errors.length)console.log(errors)
 await p.screenshot({path:'output/tests/season.png'}).catch(()=>{})
 await b.close()
 await s.close()
}
