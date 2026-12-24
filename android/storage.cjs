const fs=require('node:fs')
const path=require('node:path')
function filename(id){
  if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid group id')
  return path.join(process.env.FRAME_DATA,id+'.json')
}
exports.readGroup={
  get(id){
    const file=filename(id)
    return fs.existsSync(file)?{data:fs.readFileSync(file,'utf8')}:undefined
  }
}
exports.writeGroup={
  run(id,data){
    const file=filename(id)
    fs.writeFileSync(file+'.tmp',data)
    fs.renameSync(file+'.tmp',file)
  }
}
