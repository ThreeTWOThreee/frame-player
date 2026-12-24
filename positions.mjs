import {address,editionKey,episodic,releasesFor,variants} from './media.js'

export function migrate(group,find){
  for(const user of group.members){
    if(user.positions)continue
    user.positions={}
    user.last={}
    const old=user.progress||{}
    user.progress={}
    for(const [id,p] of Object.entries(old)){
      const original=find(id)
      if(!original){user.progress[id]=p;continue}
      const item=releasesFor(original,group.files)
      const file=item.files[0]
      const index=p.source==='file'&&file?file.episode:p.episode??0
      const sourceId=p.source==='file'&&item.file?'file:'+item.file:
        p.rutube?'rutube:'+p.rutube:variants(item,index)[0]?.id||(item.animeId?'hls':'direct')
      const row={...p,...address(item,index,sourceId),sourceId,completed:false,at:p.at||0}
      user.positions[editionKey(item,index,sourceId)]=row
      user.last[id]=row
      user.progress[id]=row
    }
  }
}

export function recordPosition(user,item,data){
  const {episode,sourceId,time,duration}=data
  if(!Number.isFinite(time)||!Number.isFinite(duration)||duration<=0||time<0||time>duration+1)return
  const key=editionKey(item,episode,sourceId)
  const previous=user.positions[key]
  const completed=data.completed===true&&duration-time<=2
  if(!completed && (time<0.5 || previous?.completed && duration-time<1))return
  const row={...address(item,episode,sourceId),time,duration,completed,sourceId,
    at:Date.now(),source:sourceId.startsWith('file:')?'file':'web'}
  user.positions[key]=row
  user.last[item.id]=row
  if(completed)delete user.progress[item.id]
  else user.progress[item.id]=row
  if(time>=3 && row.kind!=='trailer'){
    user.watched=[item.id,...(user.watched||[]).filter(id=>id!==item.id)].slice(0,100)
  }
  return {key,row}
}

export function rebind(group,item,file,episode){
  const source='file:'+file.id
  const old=editionKey(item,'legacy',source)
  file.episode=episode
  for(const user of group.members){
    const row=user.positions[old]
    if(!row)continue
    delete user.positions[old]
    Object.assign(row,address(item,episode,source))
    user.positions[editionKey(item,episode,source)]=row
    for(const index of [user.last,user.progress]){
      if(index[item.id]?.sourceId===source)index[item.id]=row
    }
  }
}
