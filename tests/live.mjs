import fs from 'node:fs'
import path from 'node:path'
import {server,chrome,click,back,details,enter,dataDir} from './helpers.mjs'
import {catalog} from '../catalog.js'
import {indexOfNumber,series} from '../media.js'
import {_electron} from 'playwright-core'
import assert from 'node:assert/strict'

const dir='output/checks16'
fs.mkdirSync(dir,{recursive:true})
const file=dir+'/runs.jsonl'
const desktop=process.argv.includes('--electron')
const platform=desktop?'Electron':'Chrome'
const existing=fs.existsSync(file)?fs.readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)):[]
const defaultPlan=[
  ['av-2585',2,'animevost'],['spring-blender',0,'direct:Blender Studio'],['tm-775',0,'direct:Wikimedia Commons'],
  ['rz-1404',2,'youtube'],['kitchen-2',2,'youtube'],['al-10294',0,'hls'],['al-10294',140,'animevost'],
  ['mf-solyaris',0,'rutube'],['sintel',0,'direct'],['mf-bolshaya-peremena',2,'youtube'],
  ['frieren',0,'hls'],['frieren',27,'hls'],['al-10085',0,'hls'],
  ['al-10294',19,'animevost'],['al-10294',20,'animevost'],['al-10294',147,'animevost'],
  ['mf-ivan-vasilevich-menyaet-professiyu',0,'vk'],['sever',0,'rezka'],['rz-93689',0,'start'],['rz-93689',7,'start'],
  ['space',0,'direct'],['bbb',0,'youtube'],['al-8789',0,'hls'],['al-9470',0,'hls'],['al-10088',0,'hls']
]
const subset=process.argv.find(arg=>arg.startsWith('--ids='))?.slice(6).split(',')
const defaults=defaultPlan.filter(([id])=>!subset||subset.includes(id))
const exhaustive=process.argv.includes('--inventory')
const plan=exhaustive?JSON.parse(fs.readFileSync(dir+'/inventory.json')).filter(row=>
  row.platform===platform && !['dynamic','absent','search'].includes(row.sourceId) &&
  (!subset||subset.includes(row.seasonId))).map(row=>[row.seasonId,row.index,row.sourceId]):defaults
const root=dataDir()
const packaged=process.argv.includes('--release')
const s=desktop?null:await server()
const app=desktop?await _electron.launch({
  executablePath:path.resolve(packaged?'release/1.6.0-test/win-unpacked/Frame.exe':'node_modules/electron/dist/electron.exe'),
  args:[...(packaged?[]:[path.resolve('.')]),'--user-data-dir='+path.join(root,'user')],
  env:{...process.env,PORT:'0',FRAME_DATA:path.join(root,'database')},timeout:30000
}):null
const browser=desktop?null:await chrome()
const p=desktop?await app.firstWindow():await browser.newPage()
const errors=[]
p.on('pageerror',e=>errors.push(e.name))
p.setDefaultTimeout(10500)
p.on('response',async response=>{
  const id=new URL(response.url()).pathname.match(/^\/api\/anime\/(\d+)$/)?.[1]
  if(!id||!response.ok())return
  try{
    const {episodes}=await response.json()
    const rows=episodes.map(e=>({number:e.number,index:indexOfNumber(e.number),
      valid:e.streams.every(s=>[480,720,1080].includes(s.height)&&s.url.startsWith('https://')),
      streams:e.streams.map(s=>({height:s.height}))}))
    fs.writeFileSync(dir+'/episodes-'+id+'.json',JSON.stringify({episodes:rows}))
  }catch{}
})
async function frameStats(){
  for(const frame of p.frames()){
    try{
      const data=await frame.evaluate(()=>{
        const v=document.querySelector('video')
        return v&&{height:v.videoHeight,width:v.videoWidth,time:v.currentTime,frames:v.getVideoPlaybackQuality().totalVideoFrames,duration:v.duration}
      })
      if(data?.duration>0 && Number.isFinite(data.duration))return data
    }catch{}
  }
}
async function check(row,item){
  row.stage='поиск'
  await click(p,'Поиск')
  await p.locator('.searchDialog input').fill(item.title)
  await p.locator('.results button').filter({hasText:item.title}).first().waitFor()
  const exact=p.locator('.results [data-title-id="'+item.id+'"]')
  if(await exact.count())await exact.click()
  else await p.locator('.results button').filter({hasText:item.title}).first().click()
  if(item.seasons.length>1)await p.locator('dialog [aria-label="Сезон"]').selectOption(item.id)
  const title=await p.locator('.detailsDialog h2').innerText()
  assert.equal(title,item.title)
  row.stage='выпуск'
  if(item.animeId)await p.locator('.detailsDialog .actions').waitFor({timeout:20000})
  const episodeSelect=p.locator('dialog select[aria-label="Серия"],dialog select[aria-label="Часть"]')
  if(await episodeSelect.count())await episodeSelect.selectOption(String(row.episode))
  const sources=p.locator('dialog select[aria-label="Источник"],dialog select[aria-label="Озвучка"]')
  if(await sources.count())await sources.selectOption(row.source)
  row.stage='запуск'
  await p.locator('.detailsDialog .actions .primary').click()
  if(row.source==='start'){
    await app.waitForEvent('window',{timeout:3000}).catch(()=>null)
    await p.waitForTimeout(5000)
    const page=app.windows().find(entry=>entry.url().includes('start.ru/watch/ayda/'))
    if(!page)throw Error('START')
    assert.equal(page.url().split('?')[0].split('/').at(-1),['142407','142405','142404','142409','142406','142411','142410','152280'][row.episode])
    row.result='требуется действие или подписка'
    row.reason='START Premium'
    row.page=page.url().split('/').at(-1).split('?')[0]
    row.stage='страница'
    return
  }
  if(row.source==='rezka'){
    await p.locator('.onlinePlayer .playerTop').first().waitFor()
    await p.waitForTimeout(500)
    await p.locator('.loader').first().waitFor({state:'hidden',timeout:22000})
    const t=await p.locator('.player').first().innerText()
    if(/403|регион/.test(t)){
      row.stage='доступ';row.result='ограничено провайдером';row.reason=t.includes('403')?'HTTP 403':'Регион';return
    }
    const error=p.locator('.player .error p')
    if(await error.count()){
      row.stage='ожидание видео'
      row.reason=(await error.first().innerText()).slice(0,100)
      return
    }
    row.result='страница открылась';row.reason='Кадры не подтверждены';return
  }
  row.stage='кадры'
  const started=Date.now()
  let previous
  let clicked=false
  while(Date.now()-started<28000){
    if(await p.locator('.player .error').count()){
      const message=(await p.locator('.player .error').innerText()).slice(0,130)
      if(/ограничен|отключено|403/.test(message))row.result='ограничено провайдером'
      row.reason=(await p.locator('.player .error p').first().innerText().catch(()=>message)).replace(/https?:\S+/g,'').slice(0,94)
      return
    }
    if(!clicked && Date.now()-started>3000){
      clicked=true
      for(const child of p.frames().slice(1))await child.evaluate(()=>{document.querySelector('video')?.play().catch(()=>{})}).catch(()=>{})
      const big=p.getByTitle('Воспроизвести')
      if(await big.count())await big.click({timeout:1000}).catch(()=>{})
    }
    const stats=await frameStats()
    if(stats && previous && stats.time>previous.time+0.2 && stats.frames>previous.frames){
      row.result='видео играет';row.reason='Растут время и кадры';row.samples=[previous,stats]
      if(await p.locator('.player[data-source]').count()){
        assert.equal(await p.locator('.player').getAttribute('data-source'),row.source)
        await p.mouse.move(350,150);await p.mouse.move(345,180)
        await p.getByTitle('Пауза').click()
        await p.waitForTimeout(500)
        const paused=await frameStats()
        await p.waitForTimeout(550)
        const pausedAgain=await frameStats()
        assert(Math.abs(pausedAgain.time-paused.time)<0.6)
        await p.getByTitle('Вперёд на 10 секунд').click()
        await p.waitForTimeout(1450)
        const seek=await frameStats()
        row.seekError=Math.abs(seek.time-paused.time-10)
        assert(row.seekError<2)
        row.controls='ok'
      }
      return
    }
    previous=stats
    await p.waitForTimeout(850)
  }
  if(p.frames().length>1){row.result='страница открылась';row.reason='Нет подтверждения кадров'}
  else row.reason='Тайм-аут видео'
}
try{
  if(!desktop)await enter(p,s.base)
  await p.locator('.tonight').waitFor()
  for(const [id,episode,key] of plan){
    const item=catalog.find(i=>i.id===id)
    const source=key==='rutube'?'rutube:'+item.episodes[0].rutube.match(/[a-f0-9]{32}/)[0]:key
    if(!desktop&&['start','rezka'].includes(source))continue
    if(process.env.CASES&&!process.env.CASES.split(',').includes(id))continue
    const old=existing.findLast(r=>r.id===id&&r.episode===episode&&r.source===source&&r.platform===platform)
    if(!process.argv.includes('--refresh') && old && !(process.argv.includes('--retry')&&old.result!=='видео играет'))continue
    const row={platform,id,episode,source,at:new Date().toISOString(),stage:'вход',result:'источник сломан',reason:'Тайм-аут'}
    try{await check(row,item)}
    catch(e){
      if(row.result==='видео играет')row.controls='ошибка'
      row.reason=e.name==='AssertionError'?'Ошибка проверки '+row.stage:e.message.split('\n')[0].replace(/https?:\S+/g,'').slice(0,90)
    }
    fs.appendFileSync(file,JSON.stringify(row)+'\n')
    console.log(id,episode,source.slice(0,7),row.result,row.reason,row.controls||'')
    if(await p.locator('.player').count())await back(p).catch(()=>{})
    if(await p.locator('dialog').count())await click(p,'Закрыть').catch(()=>{})
    if(await p.locator('.player,dialog').count())await p.reload()
    await p.waitForTimeout(400)
  }
  assert.deepEqual(errors,[])
}finally{
  if(app)await app.close()
  if(browser)await browser.close()
  if(s)await s.close()
}
