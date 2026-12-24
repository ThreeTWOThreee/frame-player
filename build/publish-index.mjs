import fs from 'node:fs/promises'
import path from 'node:path'

export async function publishIndex(name,rows,{complete=true,root=process.cwd()}={}){
  const filename=path.join(root,name+'.json')
  const previous=JSON.parse(await fs.readFile(filename,'utf8'))
  const old=new Map(previous.map(row=>[row.id,row]))
  const ids=new Set(rows.map(row=>row.id))
  const removed=[...old.keys()].filter(id=>!ids.has(id))
  const changed=rows.filter(row=>old.has(row.id)&&JSON.stringify(old.get(row.id))!==JSON.stringify(row)).length
  const report={complete,previous:previous.length,count:rows.length,changed,removed}
  const out=path.join(root,'output','indexes')
  await fs.mkdir(out,{recursive:true})
  const stage=await fs.mkdtemp(path.join(out,name+'-'))
  await fs.writeFile(path.join(stage,'diff.json'),JSON.stringify(report,null,2))
  const candidate=path.join(stage,name+'.json')
  await fs.writeFile(candidate,JSON.stringify(rows,null,2))
  if(!complete || removed.length || ids.size!==rows.length || !rows.length ||
    rows.some(row=>!row.id||!row.title?.trim()||!row.year||!(row.image||row.poster))){
    throw Error('Индекс требует проверки: '+stage)
  }
  if(changed || rows.length!==previous.length){
    await fs.copyFile(filename,path.join(stage,'previous.json'))
    await fs.rename(candidate,filename)
  }
  return report
}
