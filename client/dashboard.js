function dashboard(){
 const names=skills(),N=names.length
 if(!N){$('main').innerHTML+='<article><h2>Твои навыки</h2><p>Добавь первую цель, чтобы увидеть её на графике.</p><button class=primary onclick="page=2;render();edit()">＋ Создать цель</button></article>';return}
 focusId=Math.min(focusId,N-1)
 const span=range(),colors=names.map(n=>group(n)[0].color),data=names.map(n=>combine(group(n),span))
 const plans=data.map(x=>x.plan?100*x.elapsed/x.plan:0),v=data.map(x=>x.plan?100*x.fact/x.plan:0)
 const diff=round(v[focusId]-plans[focusId])
 const summary=combine(roots(),span)
 const leaves=db.filter(g=>!kids(g.id).length)
 const counts={}
 for(const g of leaves)for(const e of g.log)counts[e.date]=(counts[e.date]||0)+1
 const heat=Array.from({length:140},(_,i)=>{let d=new Date();d.setDate(d.getDate()-139+i);const s=iso(d),n=counts[s]||0;return '<i title="'+fmt(s)+' · '+n+'" style="opacity:'+Math.min(1,.09+n*.32)+'"></i>'}).join('')
 $('main').innerHTML+=tabs(['Всё','5 лет','Год','Сезон','Месяц','Неделя'],period,'period')+'<p class=center>'+(period?fmt(span[0])+' — '+fmt(span[1]):'За всё время')+'</p><canvas width=900 height=900></canvas><p class=center>━━ Факт　　 ┄┄ План на сегодня</p><article>'+names.map((s,i)=>`<button class=row onclick="focusId=${i};render()"><span style="color:${colors[i]}">${i===focusId?'● ':'○ '}${esc(s)}</span><strong>${data[i].plan?pct(v[i]/100):'Нет плана'}</strong></button>${i===focusId&&data[i].plan?'<small>План '+pct(plans[i]/100)+' · '+(diff<0?'Отставание ':diff>0?'Опережение ':'По плану ')+Math.abs(diff)+' п. п.</small>':''}`).join('')+'</article><button class=primary onclick="page=2;render()">Мои цели</button><button onclick="birthday()">Возраст на графике</button><h3>Активность · 20 недель</h3><div class=heat>'+heat+'</div>'
let c=$('canvas'),g=c.getContext('2d'),u=Math.PI*2/N
g.translate(450,450);g.scale(2,2)
function arc(r,a,b,col,w,d=[]){g.beginPath();g.arc(0,0,r,a,b);g.strokeStyle=col;g.lineWidth=w;g.setLineDash(d);g.stroke()}
function txt(s,x,y,col,size){g.fillStyle=col;g.font='600 '+size+'px Arial';g.textAlign='center';g.fillText(s,x,y)}
colors.forEach((col,i)=>{
let z=i*u-Math.PI/2,a=z-u/2+Math.min(.024,u*.04),b=z+u/2-Math.min(.024,u*.04),r=71+Math.min(100,v[i]),x=Math.cos(z)*198,y=Math.sin(z)*198
arc(121,a,b,col+'16',100)
for(let j=71;j<=171;j+=25)arc(j,a,b,col+'30',1)
let grad=g.createRadialGradient(0,0,71,0,0,171);grad.addColorStop(0,col+'36');grad.addColorStop(1,col+'e8')
if(r>71){arc((71+r)/2,a,b,grad,r-71);arc(r,a,b,col,3)}if(data[i].plan)arc(71+plans[i],a,b,'#ffffffcb',1.6,[4,4]);arc(176,a,b,col+'77',4,[1,4])
if(v[i]>100)arc(176,a,a+(b-a)*Math.min(1,(v[i]-100)/100),col,4)
if(N<=22){
g.save();g.translate(x,y);arc(23,0,7,col,i==focusId?2:1);if(i==focusId){g.fillStyle=col;g.fill()}
let ink=i==focusId?'#111521':col
txt(Array.from(names[i])[0].toUpperCase(),0,-2,ink,16);txt(data[i].plan?Math.round(v[i])+'%':'—',0,14,ink,11);g.restore()
}
})
arc(64,0,7,'#ffffff22',1);txt(birth?age():summary.plan?pct(summary.fact/summary.plan):'—',0,6,'white',26);txt(birth?'возраст':'всего',0,27,'#a4adbf',14)
c.onclick=e=>{let rect=c.getBoundingClientRect(),x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2;if(Math.hypot(x,y)>rect.width*.15){focusId=(Math.round((Math.atan2(y,x)+Math.PI/2)/u)+N)%N;render()}else birthday()}
}
