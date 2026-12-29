const get=id=>db.find(g=>g.id===id),kids=id=>db.filter(g=>g.parent===id)
const roots=()=>kids(0),skills=()=>[...new Set(roots().map(g=>g.skill))]
const group=s=>roots().filter(g=>g.skill===s)
const color=g=>g.color||(g.parent?color(get(g.parent)):colors[0])
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
const today=()=>iso(new Date()),dayNo=s=>Date.parse(s+'T00:00:00Z')/86400000
const fmt=s=>new Date(s+'T12:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:'numeric'})
function range(d=new Date()){
 let y=d.getFullYear(),m=d.getMonth(),n=d.getDate()-(d.getDay()+6)%7,q=Math.floor((m+1)/3)*3-1
 return [[null,null],[new Date(y,0,1),new Date(y,11,31)],[new Date(y,q,1),new Date(y,q+3,0)],[new Date(y,m,1),new Date(y,m+1,0)],[new Date(y,m,n),new Date(y,m,n+6)]][period].map(x=>x&&iso(x))
}
const round=n=>Math.round(n*100)/100, pct=n=>round(n*100).toLocaleString('ru')+'%'
const total=g=>round(g.log.reduce((a,e)=>a+e.amount,0))
// Stop at the first due goal on each path so its children count only once.
function dueGoals(list,[lo,hi]){
 if(!lo)return list
 return list.flatMap(g=>{
  if(!g.repeat)return g.end>=lo&&g.end<=hi?[g]:dueGoals(kids(g.id),[lo,hi])
  const scheduled=repeatScore(g,lo,hi)
  return scheduled?[{...g,scheduled}]:[]
 })
}
function combine(list){
 let sum=0,out={fact:0,elapsed:0}
 for(const g of list){
  const v=score(g)
  sum+=g.weight
  for(const k in out)out[k]+=v[k]*g.weight
 }
 for(const k in out)out[k]/=sum||1
 return out
}
const numeric=g=>[1,3].includes(goalType(g.type))
function additive(g,sub){
 return numeric(g)&&sub.every(x=>goalType(x.type)===goalType(g.type))
}
function score(g){
 if(g.repeat)return g.scheduled||repeatScore(g)
 const sub=kids(g.id)
 if(sub.length&&!additive(g,sub))return combine(sub)
 // A numeric milestone contributes earned units, not its completion percentage.
 const amount=total(g)+sub.reduce((sum,x)=>sum+(x.repeat?score(x).done:score(x).fact*x.target),0)
 const from=dayNo(g.start),len=dayNo(g.end)-from+1
 const elapsed=Math.max(0,Math.min(1,(dayNo(today())-from+1)/len))
 return {fact:amount/g.target,elapsed}
}
// Code 2 in older accounts and backups used the same amount log as code 1.
const goalType=type=>type===2?1:type
const types=['Галочка','Количество',null,'Регулярная · повторы','Вручную · %','Составная · по подцелям']
