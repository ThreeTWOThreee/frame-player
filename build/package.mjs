import {execFileSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import {statSync} from 'node:fs'
import config from '../package.json' with {type:'json'}

const release=resolve(config.build.directories.output)
const application=join(release,'win-unpacked')
const framework=join(process.env.WINDIR,'Microsoft.NET','Framework64','v4.0.30319')
const bundle=join(release,'Frame-'+config.version+'.zip')
const installer=join(release,'Frame-Setup-'+config.version+'.exe')
const flags=['/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/win32icon:'+resolve('build/frame.ico'),
  '/lib:'+join(framework,'WPF'),'/r:PresentationCore.dll,PresentationFramework.dll,WindowsBase.dll,System.Xaml.dll',
  '/r:System.IO.Compression.dll,System.IO.Compression.FileSystem.dll,System.Windows.Forms.dll,Microsoft.CSharp.dll',
  '/resource:'+resolve('build/Window.xaml')+',view','/resource:'+resolve('public/art/space-wide.jpg')+',image']
function build(file,extra=[]){
  execFileSync(join(framework,'csc.exe'),[...flags,'/out:'+file,resolve('build/Wizard.cs'),...extra],{stdio:'inherit',windowsHide:true})
}

build(join(application,'Uninstall.exe'))
execFileSync('tar.exe',['-a','-cf',bundle,'-C',application,'.'],{stdio:'inherit',windowsHide:true})
build(installer,['/resource:'+bundle+',payload'])
console.log(installer,statSync(installer).size)
