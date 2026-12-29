const shortDays=['Пн','Вт','Ср','Чт','Пт','Сб','Вс']
const longDays=['понедельник','вторник','среда','четверг','пятница','суббота','воскресенье']
function repeatLabel(g){
 const r=g.repeat,d=stamp(g.start),weekday=longDays[mondayIndex(d)]
 let name={day:'Ежедневно',week:'Еженедельно',month:'Ежемесячно',year:'Ежегодно'}[r.unit]
 if(r.step>1)name='Интервал '+r.step+' '+{day:'дн.',week:'нед.',month:'мес.',year:'г.'}[r.unit]
 if(r.unit==='week')name+=' · '+r.days.map(i=>shortDays[i]).join(', ')
 if(r.unit==='month'){
  const index=mondayIndex(d)
  const suffix=index===6?'е':[2,4,5].includes(index)?'я':'й'
  const ordinal=r.mode==='last'?({е:'последнее',я:'последняя',й:'последний'})[suffix]:Math.ceil(d.getUTCDate()/7)+'-'+suffix
  name+=' · '+(r.mode==='date'?d.getUTCDate()+' числа':ordinal+' '+weekday)
 }
 if(r.unit==='year')name+=' · '+d.toLocaleDateString('ru',{timeZone:'UTC',day:'numeric',month:'long'})
 return name
}
function scheduleFields(g,p){
 const r=g.repeat
 return `<div id="schedule" hidden>
 <label>Повторение<select name="preset"></select></label>
 <div id="customRule" hidden>
 <div class="pair"><label>Интервал<input name="interval" type="number" min="1" max="999" required value="${r?.step||1}"></label>
 <label>Период<select name="unit"><option value="day">День</option><option value="week">Неделя</option><option value="month">Месяц</option><option value="year">Год</option></select></label></div>
 <div id="weekOptions"><p>Дни повторения</p><div class="weekdays">${shortDays.map((n,i)=>'<button type="button" aria-pressed="false" aria-label="'+longDays[i]+'">'+n+'</button>').join('')}</div></div>
 <label id="monthOptions">День месяца<select name="mode"></select></label>
 </div>
 <div id="ending" hidden>
 <label>Окончание<select name="stop"><option value="never">${p?'В конце родительской цели':'Никогда'}</option><option value="until">В дату</option><option value="count">После N повторов</option></select></label>
 <label>По дату включительно<input name="until" type="date" required value="${r?.stop==='until'||!r?g.end:''}"></label>
 <label>Всего повторов<input type="number" name="times" min="1" max="9999" required value="${r?.count||10}"></label>
 <small id="preview"></small>
 </div></div>`
}
function setupSchedule(g,p,a,sync){
 const r=g.repeat,buttons=[...dlg.querySelectorAll('.weekdays button')]
 const field=(input,show)=>{input.disabled=!show;input.closest('label').hidden=!show}
 const days=()=>buttons.flatMap((b,i)=>b.ariaPressed==='true'?[i]:[])
 const setDays=values=>buttons.forEach((b,i)=>b.ariaPressed=String(values.includes(i)))
 const presets=()=>{
  const d=stamp(a.start.value||today()),dow=mondayIndex(d)
  const last=stamp(shiftDate(dateKey(d),7)).getUTCMonth()!==d.getUTCMonth()
  const mode=last?'last':'ordinal'
  const base={unit:'week',step:1,days:[dow],mode}
  return {daily:{...base,unit:'day'},weekly:base,monthly:{...base,unit:'month'},yearly:{...base,unit:'year'},work:{...base,days:[0,1,2,3,4]}}
 }
 function labels(){
  const start=a.start.value||today(),d=stamp(start),options=presets()
  const prev=a.preset.value,mode=a.mode.value
  const label=key=>repeatLabel({start,repeat:options[key]})
  a.preset.replaceChildren(...Object.entries({none:'Не повторяется',daily:'Ежедневно',weekly:'Еженедельно · '+longDays[mondayIndex(d)],monthly:label('monthly'),yearly:label('yearly'),work:'По будням · Пн–Пт',custom:'Другое…'}).map(([key,text])=>new Option(text,key)))
  a.preset.value=prev||'none'
  a.mode.replaceChildren(new Option(d.getUTCDate()+' числа','date'),new Option(longDays[mondayIndex(d)]+' · № '+Math.ceil(d.getUTCDate()/7),'ordinal'),new Option(longDays[mondayIndex(d)]+' · последн.','last'))
  a.mode.value=mode||'date'
 }
 function read(){
  if(+a.kind.value!==3||a.preset.value==='none')return null
  const base=a.preset.value==='custom'?{unit:a.unit.value,step:+a.interval.value,days:a.unit.value==='week'?days():presets().weekly.days,mode:a.mode.value}:presets()[a.preset.value]
  return {...base,stop:a.stop.value,count:a.stop.value==='count'?+a.times.value:1}
 }
 function update(){
  const regular=+a.kind.value===3,rule=read(),custom=regular&&a.preset.value==='custom'
  $('#schedule').hidden=!regular
  $('#customRule').hidden=!custom
  $('#ending').hidden=!rule
  a.interval.disabled=!custom
  $('#weekOptions').hidden=a.unit.value!=='week'
  $('#monthOptions').hidden=a.unit.value!=='month'
  field(a.end,!rule)
  a.start.closest('.pair').classList.toggle('single',!!rule)
  field(a.until,rule?.stop==='until')
  field(a.times,rule?.stop==='count')
  if(!rule)return false
  const start=a.start.value,preview=$('#preview')
  preview.textContent='Выбери дни и интервал.'
  if(start&&validRepeat({type:3,repeat:rule})){
   const dates=[]
   for(const date of occurrences({start,end:limit(rule),repeat:rule})){
    dates.push(fmt(date))
    if(dates.length===Math.min(3,rule.stop==='count'?rule.count:3))break
   }
   preview.textContent=dates.length?'Первые даты · '+dates.join(' · '):'Нет повторов в этом интервале.'
  }
  return true
 }
 function limit(rule){return rule.stop==='until'?a.until.value:p?.end||'9999-12-31'}
 labels()
 a.unit.value=r?.unit||'week'
 a.stop.value=r?.stop||(!p&&(!g.end||g.end==='9999-12-31')?'never':'until')
 if(r){
  a.mode.value=r.mode
  a.preset.value=Object.entries(presets()).find(([,v])=>r.step===1&&r.unit===v.unit&&(r.unit!=='week'||String(v.days)===String(r.days))&&(r.unit!=='month'||v.mode===r.mode))?.[0]||'custom'
 }
 setDays(r?.days||presets().weekly.days)
 buttons.forEach(b=>b.onclick=()=>{b.ariaPressed=String(b.ariaPressed!=='true');sync()})
 a.start.addEventListener('input',()=>{labels();if(a.preset.value!=='custom')setDays(presets().weekly.days);sync()})
 $('#schedule').oninput=sync
 $('#schedule').onchange=sync
 return {read,update,limit}
}
let calendarMonth=''
function adjacentMonth(m,step){
 const d=stamp(m+'-01')
 d.setUTCMonth(d.getUTCMonth()+step)
 return dateKey(d).slice(0,7)
}
function monthControls(m){
 return `<div class=line><button aria-label="Предыдущий месяц" onclick="calendarMonth='${adjacentMonth(m,-1)}';day=0;render()">‹</button>
 <button onclick="calendarMonth='';day=today();render()">${stamp(m+'-01').toLocaleDateString('ru',{month:'long',year:'numeric',timeZone:'UTC'})}</button>
 <button aria-label="Следующий месяц" onclick="calendarMonth='${adjacentMonth(m,1)}';day=0;render()">›</button></div>`
}
function openSeries(id){
 const g=get(id)
 day=occurrences(g,today()).next().value||occurrences(g).next().value||g.start
 calendarMonth=day.slice(0,7)
 cal=1;page=0;render();scrollTo(0,0)
}
function occurrenceRow(g){
 const done=g.log.some(e=>e.date===g.end)
 return `<section class="line occurrence" style="--c:${color(g)}">
 <button aria-label="Выполнено ${fmt(g.end)}" aria-pressed="${done}" onclick="markRepeat(${g.id},'${g.end}')">${done?'☑':'◯'}</button>
 <button class=name onclick="edit(${g.id})">${esc(g.title)}<small>${fmt(g.end)} · ${repeatLabel(g)}</small></button></section>`
}
function markRepeat(id,date){
 const g=get(id)
 if(!g?.repeat||!occurrences(g,date,date).next().value)return
 const log=g.log.filter(e=>e.date!==date)
 if(log.length===g.log.length)log.push({date,amount:1})
 commit(db.map(x=>x===g?{...g,log}:x))
}
