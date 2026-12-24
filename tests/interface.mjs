import {chrome,server,click,enter,details,back} from './helpers.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const service=process.env.FRAME_TEST_URL?{base:process.env.FRAME_TEST_URL,close(){}}:await server()
const b=await chrome()
const errors=[]
const stats=[]
try{
  for(const [width,height] of [[360,740],[390,844],[850,620]]){
    const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce',hasTouch:width<500})
    p.on('pageerror',err=>errors.push(err.message))
    const start=Date.now()
    await enter(p,service.base)
    const startup=Date.now()-start
    const timings=[]
    await click(p,'Поиск')
    for(const text of ['Ф','Фри','Фрирен','Хантер','Солярис','Большая перемена']){
      timings.push(await p.locator('.searchDialog input').evaluate(async(el,value)=>{
        const start=performance.now()
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value)
        el.dispatchEvent(new Event('input',{bubbles:true}))
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        return Math.round(performance.now()-start)
      },text))
    }
    await p.keyboard.press('Escape')
    await p.route('**/api/anime/*',r=>r.fulfill({json:{episodes:[1,2,3].map(number=>({number,name:'Тестовая серия',streams:[{height:720,url:'https://test.invalid/sample.m3u8'}]}))}}))
    await p.route('https://test.invalid/**',r=>r.fulfill({status:403}))
    await details(p,'Провожающая в последний путь Фрирен')
    await p.getByText('Серия 3',{exact:true}).last().waitFor()
    await p.screenshot({path:'output/tests/detail-'+width+'.png'})
    assert(await p.locator('dialog').evaluate(el=>el.clientWidth>=el.scrollWidth-1))
    await click(p,'Серия 3')
    const season=p.locator('.player [aria-label="Сезон"]')
    await season.waitFor()
    await season.focus()
    assert(await season.evaluate(el=>document.activeElement===el))
    await season.selectOption('al-10085')
    await p.waitForFunction(()=>document.querySelector('.player [aria-label="Сезон"]')?.value==='al-10085')
    await p.waitForTimeout(600)
    await p.screenshot({path:'output/tests/menu-'+width+'.png'})
    const bounds=await p.locator('.viewerMenu select').evaluateAll(els=>els.every(el=>el.getBoundingClientRect().right<=innerWidth))
    assert(bounds)
    await back(p)
    stats.push({width,height,startup,timings})
    console.log(width,startup,timings)
    if(width===850){
      await p.locator('.hero .save').click()
      await click(p,'Посмотрим потом')
      await p.locator('.tile').first().waitFor()
      await click(p,'Уведомления')
      await p.locator('.event').first().waitFor()
      await p.keyboard.press('Escape')
      await click(p,'Профиль')
      await click(p,'Новый профиль')
      await p.getByRole('textbox',{name:'Имя',exact:true}).fill('Нина')
      await click(p,'Создать профиль')
      await p.locator('.profile[title="Нина"]').waitFor()
      await click(p,'Профиль')
      await p.locator('.switchProfiles button').first().click()
      await p.locator('.profile[title="Арчи"]').waitFor()
    }
    await p.close()
  }
  writeFileSync('output/checks/performance.json',JSON.stringify(stats,null,2))
  assert.deepEqual(errors,[])
}finally{
  await b.close()
  await service.close()
}
