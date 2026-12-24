import {_electron} from 'playwright-core'
import {join,resolve} from 'node:path'
import {dataDir,details,click} from './helpers.mjs'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'

const root=dataDir()
const release=resolve('release/1.6.0-test')
const app=await _electron.launch({
  executablePath:join(release,'win-unpacked/Frame.exe'),
  args:['--user-data-dir='+join(root,'windows')],
  env:{...process.env,PORT:'0',FRAME_DATA:join(root,'data')},
  timeout:30000
})
try{
  const p=await app.firstWindow()
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(20000)
  const required=JSON.parse(readFileSync('package.json')).build.files.filter(file=>!file.includes('*'))
  const files=await app.evaluate(({app,BrowserWindow},required)=>{
    const main=BrowserWindow.getAllWindows()[0]
    main.setSize(850,620)
    const fs=process.getBuiltinModule('fs')
    const path=process.getBuiltinModule('path')
    return required.filter(file=>!fs.existsSync(path.join(app.getAppPath(),file)))
  },required)
  assert.deepEqual(files,[])
  assert(statSync(join(release,'Frame-Setup-1.6.0.exe')).size>100000000)
  assert(statSync(join(release,'Frame-1.6.0.zip')).size>100000000)
  console.log('PASS packaged',required.length,'modules and indexes')
  await details(p,'Провожающая в последний путь Фрирен')
  await click(p,'Серия 1')
  await p.waitForFunction(()=>document.querySelector('.player')?.dataset.phase==='Воспроизведение')
  await p.mouse.move(80,240)
  await p.screenshot({path:'output/tests/packaged.png'})
  await click(p,'Во весь экран')
  await p.locator('.player select[aria-label="Сезон"]').selectOption('al-10085')
  await p.waitForFunction(()=>document.querySelector('.player select[aria-label="Сезон"]')?.value==='al-10085' && document.querySelector('.player')?.dataset.phase==='Воспроизведение')
  assert(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen()))
  await p.keyboard.press('Escape')
  await p.waitForTimeout(500)
  assert(!await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen()))
  assert.equal(await p.locator('video').count(),1)
  assert.deepEqual(errors,[])
  console.log('PASS Windows 850x620, fullscreen season switch, Esc')
}finally{await app.close()}
