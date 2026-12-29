const get=id=>db.find(g=>g.id===id),kids=id=>db.filter(g=>g.parent===id)
const roots=()=>kids(0),skills=()=>[...new Set(roots().map(g=>g.skill))]
const group=s=>roots().filter(g=>g.skill===s)
const color=g=>g.color||(g.parent?color(get(g.parent)):colors[0])
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
const today=()=>iso(new Date()),dayNo=s=>Date.parse(s+'T00:00:00Z')/86400000
const fmt=s=>new Date(s+'T12:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:'numeric'})
function range(){
 let d=new Date(),y=d.getFullYear(),m=d.getMonth(),n=d.getDate()-(d.getDay()+6)%7,q=Math.floor((m+1)/3)*3-1
 return [[null,null],[new Date(2027,0,1),new Date(2031,11,31)],[new Date(y,0,1),new Date(y,11,31)],[new Date(y,q,1),new Date(y,q+3,0)],[new Date(y,m,1),new Date(y,m+1,0)],[new Date(y,m,n),new Date(y,m,n+6)]][period].map(x=>x&&iso(x))
}
const round=n=>Math.round(n*100)/100, pct=n=>round(n*100).toLocaleString('ru')+'%'
const total=g=>round(g.log.reduce((a,e)=>a+e.amount,0))
function combine(list,span){
 let sum=0,out={fact:0,plan:0,elapsed:0}
 for(const g of list){
  const v=score(g,span)
  sum+=g.weight
  for(const k in out)out[k]+=v[k]*g.weight
 }
 for(const k in out)out[k]/=sum||1
 return out
}
function score(g,span=[]){
 const sub=kids(g.id)
 if(sub.length)return combine(sub,span)
 let [lo,hi]=span,from=dayNo(g.start),end=dayNo(g.end),len=end-from+1
 function days(until){return Math.max(0,Math.min(end,until)-Math.max(from,lo?dayNo(lo):from)+1)}
 let fact=g.log.filter(e=>!lo||e.date>=lo&&e.date<=hi).reduce((a,e)=>a+e.amount,0)/g.target
 return {fact,plan:days(hi?dayNo(hi):end)/len,elapsed:days(Math.min(dayNo(today()),hi?dayNo(hi):end))/len}
}
// Code 2 in older accounts and backups used the same amount log as code 1.
const goalType=type=>type===2?1:type
const types=['Галочка','Количество',null,'Регулярная · повторы','Вручную · %','Составная · по подцелям']
