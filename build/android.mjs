import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import {createHash,randomBytes} from 'node:crypto'
import {build} from 'esbuild'
import config from '../package.json' with {type:'json'}

const windows=process.platform==='win32'
const user=os.homedir()
const cache=path.join(process.env.GRADLE_USER_HOME||path.join(user,'.gradle'),'caches/capawesome-capacitor-nodejs')
const name='nodejs-mobile-v18.20.4-capawesome.3-android'
const zip=path.join(cache,name+'.zip')
const nodeDir=path.join(cache,name)
const expected='0a8d094d3f60bcd3b8ff0ad98e4aafeeb59c933fbf53af82eb7cdeab015c503f'
const env={...process.env}
env.ANDROID_HOME ||= env.ANDROID_SDK_ROOT || path.join(user,'AppData/Local/Android/Sdk')
env.JAVA_HOME ||= 'C:/Program Files/Java/jdk-21'
function run(file,args,options={}){
  execFileSync(file,args,{stdio:'inherit',windowsHide:true,env,...options})
}

const runtime=path.resolve('android/app/generatedAssets/runtime')
fs.mkdirSync(runtime,{recursive:true})
const original=fs.readFileSync('server.mjs','utf8')
const server=original.replace("import { DatabaseSync } from 'node:sqlite'","import {readGroup,writeGroup} from './android/storage.cjs'")
  .replace(/const db = new DatabaseSync[\s\S]*?const groups =/,'const groups =')
  .replace(/if \(process.argv.includes\('--dev'\)\)[\s\S]*?export const listening/, "app.use(express.static(path.join(__dirname,'dist')))\nexport const listening")
  .replace('Object.values(os.networkInterfaces())','[]')
if(server.includes('node:sqlite')||server.includes("import('vite')"))throw Error('Check Android server entry point')
await build({stdin:{contents:server,resolveDir:process.cwd(),loader:'js'},platform:'node',bundle:true,
  target:'node18',format:'cjs',outfile:path.join(runtime,'frame.cjs'),define:{'process.env.NODE_ENV':'"production"'}})
fs.cpSync('dist',path.join(runtime,'dist'),{recursive:true})
if(process.argv.includes('--bundle-only'))process.exit(0)

fs.mkdirSync(cache,{recursive:true})
if(!fs.existsSync(zip)){
 const response=await fetch('https://github.com/capawesome-team/nodejs-mobile/releases/download/v18.20.4-capawesome.3/'+name+'.zip')
 if(!response.ok)throw Error('Node.js Mobile '+response.status)
 const data=Buffer.from(await response.arrayBuffer())
 if(createHash('sha256').update(data).digest('hex')!==expected)throw Error('Incorrect Node.js Mobile download')
 fs.writeFileSync(zip,data)
}
if(createHash('sha256').update(fs.readFileSync(zip)).digest('hex')!==expected)throw Error('Incorrect Node.js Mobile archive')
if(!fs.existsSync(path.join(nodeDir,'bin/arm64-v8a/libnode.so'))){
 fs.mkdirSync(nodeDir,{recursive:true})
 run('tar',['-xf',zip,'-C',nodeDir])
}
env.FRAME_NODE_DIR=nodeDir.replaceAll('\\','/')
fs.copyFileSync(path.join(nodeDir,'LICENSE'),path.join(runtime,'NODE-LICENSE.txt'))

const keyDir=path.join(user,'.android','frame-signing')
fs.mkdirSync(keyDir,{recursive:true,mode:0o700})
const keyfile=path.join(keyDir,'frame.p12')
const passwordFile=path.join(keyDir,'key-password')
if(!fs.existsSync(passwordFile)&&!fs.existsSync(keyfile)){
 fs.writeFileSync(passwordFile,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'})
}
env.FRAME_KEY_STORE=keyfile
env.FRAME_KEY_PASSWORD=fs.readFileSync(passwordFile,'utf8').trim()
if(!fs.existsSync(keyfile)){
 run(path.join(env.JAVA_HOME,'bin',windows?'keytool.exe':'keytool'),['-genkeypair','-keystore',keyfile,
   '-alias','frame','-storepass:env','FRAME_KEY_PASSWORD','-keyalg','RSA','-keysize','3072',
   '-validity','10000','-storetype','PKCS12','-dname','CN=Frame Android'])
}
const cached=path.join(user,'.gradle/wrapper/dists/gradle-8.14.3-all')
let gradle=env.GRADLE_HOME
if(!gradle&&fs.existsSync(cached)){
 gradle=fs.readdirSync(cached).map(id=>path.join(cached,id,'gradle-8.14.3')).find(dir=>fs.existsSync(path.join(dir,'bin')))
}
const command=gradle?path.join(gradle,'bin',windows?'gradle.bat':'gradle'):'gradle'
const stage=fs.mkdtempSync(path.join(os.tmpdir(),'FrameBuild-'))
for(const file of ['app','settings.gradle','build.gradle','gradle.properties'])fs.cpSync('android/'+file,path.join(stage,file),{recursive:true})
const options=['--no-daemon','--console=plain',':app:assembleRelease']
if(process.argv.includes('--offline'))options.unshift('--offline')
if(windows){
 env.FRAME_GRADLE=command
 run('cmd.exe',['/d','/s','/c','"call "%FRAME_GRADLE%" '+options.join(' ')+'"'],{cwd:stage,windowsVerbatimArguments:true})
}else run(command,options,{cwd:stage})
const out=path.resolve(config.build.directories.output)
fs.mkdirSync(out,{recursive:true})
const apk=path.join(out,'Frame-'+config.version+'.apk')
fs.copyFileSync(path.join(stage,'app/build/outputs/apk/release/app-release.apk'),apk)
console.log('Frame APK',apk,fs.statSync(apk).size)
