import {chromium} from 'playwright-core'
import {mkdtempSync,mkdirSync,existsSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'

export function dataDir(){
  mkdirSync('output/tests',{recursive:true})
  return mkdtempSync(resolve('output/tests/frame-'))
}
export async function server(dir=dataDir()){
  const proc=spawn(process.execPath,['server.mjs'],{windowsHide:true,env:{...process.env,PORT:'0',HOST:'127.0.0.1',FRAME_DATA:dir}})
  proc.stderr.on('data',d=>console.log(d.toString().slice(0,200)))
  const address=await new Promise((ok,fail)=>{
    proc.on('exit',()=>fail(Error('server exited')))
    proc.stdout.on('data',data=>{
      const port=data.toString().match(/localhost:(\d+)/)?.[1]
      if(port)ok(Number(port))
    })
  })
  return {dir,base:'http://127.0.0.1:'+address,close:async()=>{if(proc.exitCode===null){proc.kill();await once(proc,'exit')}}}
}
export const chrome=()=>chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
export const button=(p,name)=>p.getByRole('button',{name,exact:true}).first()
export const click=(p,name)=>button(p,name).click()
export async function details(p,title){
  await click(p,'Поиск')
  await p.locator('.searchDialog input').fill(title)
  await p.locator('.results button').first().click()
  await p.waitForSelector('.detailsDialog')
}
export async function sample(p){
  const file='output/tests/test.mp4'
  if(!existsSync(file)){
    const r=await p.request.get('https://media.w3.org/2010/05/sintel/trailer.mp4',{timeout:24000})
    assert(r.ok())
    writeFileSync(file,await r.body())
  }
  return readFileSync(file)
}
export async function identity(p){
  return p.evaluate(()=>JSON.parse(localStorage.getItem('frame.'+localStorage.getItem('frame.active'))))
}
export async function attach(p,base,id,params=''){
  const auth=await identity(p)
  return p.request.post(base+'/api/video?link='+id+params,{data:await sample(p),headers:{'x-group':auth.group,'x-token':auth.token,'Content-Type':'video/mp4'}})
}
export async function back(p){
  await p.mouse.move(350,150)
  await p.mouse.move(390,190)
  await p.getByTitle('Вернуться',{exact:true}).first().click()
  const close=p.getByTitle('Закрыть мини-плеер')
  if(await close.count())await close.click()
}
export async function enter(p,base,invite){
  p.setDefaultTimeout(7500)
  await p.goto(base+(invite?'#invite='+invite+'&open=room':''))
  if(invite){
    await p.getByPlaceholder('Ваше имя').fill('Тест')
    await click(p,'Войти в Frame')
  }
  await p.waitForSelector('.tonight')
}
