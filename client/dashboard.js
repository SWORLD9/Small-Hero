// Use the same period-filtered goals as the progress calculation.
function chartSectors(groups,focus){
 const weights=groups.map(({list})=>list.reduce((sum,g)=>sum+g.weight,0))
 const total=weights.reduce((a,b)=>a+b,0),turn=2*Math.PI
 const origin=-Math.PI/2-Math.PI*weights[0]/total
 let edge=origin
 const sectors=weights.map((weight,i)=>{
  const start=edge,share=weight/total
  edge=i===weights.length-1?origin+turn:edge+turn*share
  const center=(start+edge)/2
  return {start,end:edge,share,x:198*Math.cos(center),y:198*Math.sin(center)}
 })
 // Keep the selected badge visible even for very small sectors.
 const badges=[]
 for(const i of [focus,...sectors.keys()]){
  const s=sectors[i]
  if(badges.every(j=>Math.hypot(s.x-sectors[j].x,s.y-sectors[j].y)>50))badges.push(i)
 }
 function hit(x,y){
  const badge=badges.find(i=>Math.hypot(x-sectors[i].x,y-sectors[i].y)<=23)
  if(badge!==undefined)return badge
  const angle=origin+((Math.atan2(y,x)-origin)%turn+turn)%turn
  return sectors.findIndex(s=>angle<s.end)
 }
 return {sectors,badges,hit}
}
let dashboardDay=''
function dashboard(){
 const now=new Date(),span=range(now)
 dashboardDay=iso(now)
 $('main').innerHTML+=tabs(['Всё',String(now.getFullYear()),'Сезон','Месяц','Неделя'],period,'period')+
  '<p class=center>'+(period?fmt(span[0])+' — '+fmt(span[1]):'За всё время')+'</p>'
 const groups=skills().map(name=>({name,list:dueGoals(group(name),span)})).filter(x=>x.list.length)
 const names=groups.map(x=>x.name),N=names.length
 focusId=Math.max(0,Math.min(focusId,N-1))
 const layout=N?chartSectors(groups,focusId):null
 const colors=names.map(n=>group(n)[0].color),data=groups.map(x=>combine(x.list))
 const plans=data.map(x=>100*x.elapsed),v=data.map(x=>100*x.fact)
 const diff=N?round(v[focusId]-plans[focusId]):0
 const summary=combine(groups.flatMap(x=>x.list))
 const counts={}
 for(const g of db)for(const e of g.log)counts[e.date]=(counts[e.date]||0)+1
 const heat=Array.from({length:140},(_,i)=>{let d=new Date();d.setDate(d.getDate()-139+i);const s=iso(d),n=counts[s]||0;return '<i title="'+fmt(s)+' · '+n+'" style="opacity:'+Math.min(1,.09+n*.32)+'"></i>'}).join('')
 const chart=N?'<canvas width=900 height=900></canvas><p class=center>━━ Факт　　 ┄┄ План на сегодня</p><article>'+names.map((s,i)=>`<button class=row onclick="focusId=${i};render()"><span style="color:${colors[i]}">${i===focusId?'● ':'○ '}${esc(s)}</span><strong>${pct(data[i].fact)}</strong></button>${i===focusId?'<small>Доля круга '+pct(layout.sectors[i].share)+' · План '+pct(plans[i]/100)+' · '+(diff<0?'Отставание ':diff>0?'Опережение ':'По плану ')+Math.abs(diff)+' п. п.</small>':''}`).join('')+'</article>':
  '<article><p>'+(db.length?'На этот период не запланировано завершение целей или подцелей.':'Добавь первую цель, чтобы увидеть её на графике.')+'</p><button class=primary onclick="page=2;render();edit()">＋ Создать цель</button></article>'
 $('main').innerHTML+=chart+'<button class=primary onclick="page=2;render()">Мои цели</button><button onclick="birthday()">Возраст на графике</button><h3>Активность · 20 недель</h3><div class=heat>'+heat+'</div>'
if(!N)return
let c=$('canvas'),g=c.getContext('2d')
const {sectors,badges,hit}=layout
g.translate(450,450);g.scale(2,2)
function arc(r,a,b,col,w,d=[]){g.beginPath();g.arc(0,0,r,a,b);g.strokeStyle=col;g.lineWidth=w;g.setLineDash(d);g.stroke()}
function txt(s,x,y,col,size){g.fillStyle=col;g.font='600 '+size+'px Arial';g.textAlign='center';g.fillText(s,x,y)}
colors.forEach((col,i)=>{
const {start,end,x,y}=sectors[i]
const gap=N===1?0:(end-start)*.008
const a=start+gap,b=end-gap,r=71+Math.min(100,v[i])
arc(121,a,b,col+'16',100)
for(let j=71;j<=171;j+=25)arc(j,a,b,col+'30',1)
let grad=g.createRadialGradient(0,0,71,0,0,171);grad.addColorStop(0,col+'36');grad.addColorStop(1,col+'e8')
if(r>71){arc((71+r)/2,a,b,grad,r-71);arc(r,a,b,col,3)}arc(71+plans[i],a,b,'#ffffffcb',1.6,[4,4]);arc(176,a,b,col+'77',4,[1,4])
if(v[i]>100)arc(176,a,a+(b-a)*Math.min(1,(v[i]-100)/100),col,4)
if(badges.includes(i)){
g.save();g.translate(x,y);arc(23,0,7,col,i==focusId?2:1);if(i==focusId){g.fillStyle=col;g.fill()}
let ink=i==focusId?'#111521':col
txt(Array.from(names[i])[0].toUpperCase(),0,-2,ink,16);txt(Math.round(v[i])+'%',0,14,ink,11);g.restore()
}
})
arc(64,0,7,'#ffffff22',1);txt(birth?age():pct(summary.fact),0,6,'white',26);txt(birth?'возраст':'всего',0,27,'#a4adbf',14)
c.onclick=e=>{
 const rect=c.getBoundingClientRect()
 const x=((e.clientX-rect.left)/rect.width-.5)*450
 const y=((e.clientY-rect.top)/rect.height-.5)*450
 if(Math.hypot(x,y)<=67.5)return birthday()
 focusId=hit(x,y)
 render()
}
}
