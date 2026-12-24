import {server,chrome,click,details,back,enter,attach,sample} from './helpers.mjs'
import assert from 'node:assert/strict'
const s=await server()
const b=await chrome()
const errors=[]
async function create(width=1280){
  const p=await b.newPage({viewport:{width,height:width<500?760:720},reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(11000)
  await p.addInitScript(()=>{
    const RO=window.ResizeObserver
    window.late=[]
    window.ResizeObserver=class extends RO{
      constructor(fn){super(fn);window.late.push(fn)}
    }
  })
  await enter(p,s.base)
  return p
}
const ep=p=>p.locator('.player select[aria-label="Серия"]')
try{
 const p=await create()
 let youtube=0
 let searches=0
 let request
 await p.route('**/iframe_api',route=>{
   youtube++
   if(youtube===1)return route.abort()
   return route.continue()
 })
 await p.route('**/api/rutube/search?*',route=>{
   request=new URL(route.request().url()).searchParams
   searches++
   if(searches===1)return route.fulfill({status:503})
   return route.fulfill({json:[{title:'Большая перемена · серия 3',id:'a'.repeat(32),duration:3300}]})
 })
 await details(p,'Большая перемена')
 await click(p,'Серия 3')
 await p.getByText('Сервис поиска недоступен',{exact:false}).waitFor()
 assert.equal(request.get('episode'),'3')
 assert.equal(request.get('season'),'1')
 await p.getByTitle('Найти на Rutube').click()
 await p.locator('.sourceResults button').waitFor()
 assert.equal(request.get('episode'),'3')
 assert.equal(searches,2)
 await click(p,'Повторить')
 await p.waitForFunction(()=>document.querySelector('.player').dataset.phase==='Воспроизведение',null,{timeout:28000})
 assert.equal(youtube,2)
 assert.equal(await ep(p).inputValue(),'2')
 await back(p)
 console.log('PASS YouTube retry, search context and rejected request eviction')
 await p.route('**/iframe_api',r=>r.abort())
 const iframe=await create(390)
 await iframe.route('**/api/anime/10294*',r=>r.fulfill({json:{episodes:[]}}))
 await iframe.route('**/frame5.php*',r=>r.abort())
 await details(iframe,'Хантер х Хантер')
 await click(iframe,'141–148')
 await click(iframe,'Серия 148')
 await iframe.waitForTimeout(1200)
 await iframe.getByTitle('Повторить').click()
 assert.equal(await ep(iframe).inputValue(),'147')
 await back(iframe)
 console.log('PASS aborted iframe 148 retry')
 const mobile=await create(360)
 let status=403
 await mobile.route('**/api/anime/*',r=>status?r.fulfill({status}):r.fulfill({json:{episodes:[1,3,4,0,1.5].map(number=>({number,streams:[{height:720,url:'https://test.invalid/stream.m3u8'}]}))}}))
 await details(mobile,'Провожающая в последний путь Фрирен')
 for(const code of [403,404,429,500,503]){
   await mobile.getByText('Повторить загрузку серий').waitFor()
   status=({403:404,404:429,429:500,500:503,503:0})[code]
   await click(mobile,'Повторить загрузку серий')
   await mobile.waitForTimeout(250)
 }
 await mobile.getByRole('button',{name:'Серия 1.5',exact:true}).waitFor()
 assert.equal(await mobile.getByText('Серия 2',{exact:true}).count(),0)
 assert(await mobile.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 await mobile.route('https://test.invalid/**',r=>r.fulfill({status:410,headers:{'Access-Control-Allow-Origin':'*'}}))
 await click(mobile,'Серия 3')
 for(const index of ['0','2','3'])await ep(mobile).selectOption(index)
 assert.equal(await ep(mobile).inputValue(),'3')
 await mobile.locator('.error').waitFor({timeout:35000})
 assert.equal(await mobile.locator('video').count(),0)
 await mobile.getByText('Повторить',{exact:true}).click()
 assert.equal(await ep(mobile).inputValue(),'3')
 await back(mobile)
 console.log('PASS 403,404,429,500,503,410, gaps, rapid switching, 360/390px')
 await click(p,'Библиотека')
 await p.evaluate(()=>window.late.forEach(fn=>fn([])))
 await p.waitForTimeout(200)
 assert.deepEqual(errors,[])
 console.log('PASS stale resize callbacks')
}finally{
 if(errors.length)console.log(errors)
 await b.close()
 await s.close()
}
