function showDateForm(){
 // Keep the native picker, but give touch screens a fixed-width local date.
 for(const input of dlg.querySelectorAll('input[type=date]')){
  const box=document.createElement('span'),text=document.createElement('span')
  box.className='date-field'
  text.setAttribute('aria-hidden','true')
  input.replaceWith(box)
  box.append(text,input)
  const update=()=>{text.textContent=input.value?input.value.split('-').reverse().join('.'):'ДД.ММ.ГГГГ'}
  input.oninput=input.onchange=update
  update()
 }
 dlg.showModal()
 dlg.scrollTop=0
}
function edit(id=0,parent=0){
 const old=get(id),p=get(old?old.parent:parent),branch=old&&kids(id).length
 const sumBranch=branch&&additive(old,kids(id))
 const g=old?{...old,type:goalType(old.type)}:{title:'',skill:'',start:p?p.start:today(),end:p?p.end:'',weight:1,type:p&&numeric(p)?goalType(p.type):0,target:1,log:[],color:p?'':colors[skills().length%5]}
 const field=(label,html)=>'<label>'+label+html+'</label>'
 dlg.innerHTML=`<form><div class="line"><h2>${old?'Изменить цель':p?'Новая подцель':'Новая цель'}</h2><button type=button onclick="dlg.close()" aria-label="Закрыть">✕</button></div>
 ${p?'<small>Внутри «'+esc(p.title)+'»</small>':''}
 ${field('Название','<input name=title required maxlength=100 placeholder="Английский до C1" value="'+esc(g.title)+'">')}
 ${p?'':field('Навык на графике','<input name=skill maxlength=60 list=skills placeholder="Как название цели" value="'+esc(g.skill)+'"><datalist id=skills>'+skills().map(s=>'<option value="'+esc(s)+'">').join('')+'</datalist>')}
 <div class=pair>${field('Начало','<input name=start required type=date value="'+g.start+'">')}${field('Срок','<input name=end required type=date value="'+(g.end==="9999-12-31"?"":g.end)+'">')}</div>
 <div class=pair>${field('Цвет','<input name=color type=color value="'+(p&&!g.color?color(p):g.color)+'">')}${field('Вес','<input type=number name=weight min=0.01 max=1000000 step=0.01 required value="'+g.weight+'">')}</div>
 <small>${p?'':'У целей одного навыка общий цвет. '}Вес 2 даёт вдвое больший вклад, чем вес 1.</small>
 ${p?'<label><input type=checkbox name=inherit '+(!g.color?'checked':'')+'> Цвет родительской цели</label>':''}
 ${branch&&!sumBranch?'<p>Прогресс рассчитывается по весам подцелей.</p>':(sumBranch?'<p>К выполненному по этой цели прибавляются результаты подцелей в тех же единицах.</p>':field('Как считать прогресс','<select name=kind>'+types.map((v,i)=>v&&'<option value="'+i+'" '+(g.type===i?'selected':'')+'>'+v+'</option>').join('')+'</select>'))+
 '<div id=metric>'+field('План за весь срок','<input type=number name=target step=0.01 min=0.01 max=1000000000000 value="'+g.target+'">')+'</div><div id=current>'+field(sumBranch?'Выполнено без учёта подцелей':'Уже выполнено','<input type=number name=amount step=0.01 min=0 max=1000000000000 value="'+total(g)+'">')+'</div><label id=check><input type=checkbox name=done '+(total(g)?'checked':'')+'> Выполнено</label>'}
 ${branch?'':scheduleFields(g,p)}
 <p role=alert></p><button class=primary>Сохранить</button>${old?'<button type=button class=danger>Удалить цель</button>':''}</form>`
 const f=$('form'),a=f.elements
 if(!p)a.skill.onchange=()=>{const existing=group(a.skill.value.trim())[0];if(existing)a.color.value=existing.color}
 if(p)a.color.oninput=()=>a.inherit.checked=false
 if(sumBranch){$('#check').hidden=true;a.target.required=true}
 let schedule
 if(!branch){
 schedule=setupSchedule(g,p,a,sync)
 function sync(){
 let t=+a.kind.value,active=schedule.update()
 $('#metric').hidden=a.target.disabled=active||![1,3].includes(t)
 a.target.required=!a.target.disabled
 $('#current').hidden=a.amount.disabled=active||t===0||t===5
 $('#check').hidden=t!==0
 }
 a.kind.onchange=sync;sync()
 }
 if(old)$('.danger').onclick=()=>{
 if(confirm('Удалить «'+g.title+'» вместе со всеми подцелями и записями?')){
 const ids=new Set([id]);for(const x of db)if(ids.has(x.parent))ids.add(x.id)
 commit(db.filter(x=>!ids.has(x.id)))
 }}
 f.onsubmit=e=>{
 e.preventDefault()
 const err=m=>$('[role=alert]').textContent=m
 let title=a.title.value.trim(),start=a.start.value,end=a.end.value
 if(!title)return err('Введи название.')
 const repeat=schedule?.read()
 let series
 if(repeat){
  if(!validRepeat({type:3,repeat}))return err('Выбери хотя бы один день и укажи интервал.')
  series=resolveSeries(start,schedule.limit(repeat),repeat)
  if(!series)return err('В указанный срок не помещаются повторы. Проверь начало и окончание.')
  end=series.end
 }
 if(start>end)return err('Срок должен быть не раньше начала.')
 if(p&&(start<p.start||end>p.end))return err('Выбери даты внутри срока родительской цели.')
 if(kids(id).some(x=>id&&(x.start<start||x.end>end)))return err('Подцели выходят за выбранные даты.')
 if((!branch||sumBranch)&&!a.amount.disabled&&!a.amount.value)return err('Введи объём выполненного или 0.')
 const type=branch?g.type:+a.kind.value,target=series?series.target:branch&&!sumBranch?g.target:type===4?100:type===0||type===5?1:+a.target.value
 const amount=series?(type===g.type?total(g):0):branch&&!sumBranch?total(g):type===0?Number(a.done.checked):type===5?0:+a.amount.value
 if(type===3&&(!Number.isInteger(amount)||!Number.isInteger(target)))return err('Укажи целое число повторов.')
 if(!branch&&type!==g.type&&g.log.length&&!confirm('При смене способа учёта история этой цели будет заменена текущим значением. Продолжить?'))return
 let log=type===g.type?[...g.log]:[]
 let delta=round(amount-(type===g.type?total(g):0))
 if(delta>0)log.push({date:today(),amount:delta})
 while(delta<0&&log.length){let last=log.at(-1),cut=Math.min(last.amount,-delta);last={...last,amount:round(last.amount-cut)};log.pop();if(last.amount)log.push(last);delta=round(delta+cut)}
 const skill=p?'':a.skill.value.trim()||title
 const item={id:id||Math.max(0,...db.map(x=>x.id))+1,parent:p?.id||0,title,skill,start,end,weight:+a.weight.value,type,target,log,color:p&&a.inherit.checked?'':a.color.value}
 if(repeat){
  item.repeat=repeat
  if(log.length&&(start!==g.start||end!==g.end||JSON.stringify(repeat)!==JSON.stringify(g.repeat))&&
    !confirm('История останется в тепловой карте. В прогрессе серии учитывается одна отметка за каждую дату нового расписания. Сохранить?'))return
 }
 let next=db.slice()
 if(p&&p.log.length&&!additive(p,[item])){
 if(!confirm('Сохранить прежний прогресс отдельной подцелью «Первый этап» и перейти к расчёту по подцелям?'))return
 next=next.map(x=>x===p?{...p,log:[],type:5,target:1}:x)
 const stageId=Math.max(...db.map(x=>x.id))+1
 if(!old)item.id=stageId+1
 next.push({...p,id:stageId,title:'Первый этап',skill:'',parent:p.id,weight:1,color:''})
 }
 if(p)closed.delete(p.id)
 if(old)next=next.map(x=>x===old?item:x);else next.push(item)
 if(!p)next=next.map(x=>!x.parent&&x.skill===skill?{...x,color:item.color}:x)
 commit(next)
 }
 showDateForm()
}
function toggle(id){
 let x=get(id)
 commit(db.map(g=>g===x?{...g,log:total(g)?[]:[{date:today(),amount:1}]}:g))
}
function node(g,depth=0){
 if(g.occurrence)return occurrenceRow(g)
 let sub=kids(g.id),v=score(g).fact,open=!closed.has(g.id),c=color(g)
 return `<section style="--c:${c};margin-left:${Math.min(depth,5)*10}px"><div class=line>
 ${sub.length?'<button aria-label="Развернуть или свернуть" onclick="closed.'+(open?'add':'delete')+'('+g.id+');render()">'+(open?'⌄':'›')+'</button>':g.type===0?'<button aria-label="Отметить" onclick="toggle('+g.id+')">'+(v?'☑':'◯')+'</button>':''}
 <button class=name onclick="edit(${g.id})">${esc(g.title)}<small>${g.repeat?repeatLabel(g)+(g.end==='9999-12-31'?'':' · до '+fmt(g.end)):'до '+fmt(g.end)} · вес ${g.weight}</small></button>
 <button onclick="edit(${g.id})">${pct(v)}</button></div>
 <div class=bar><i style="width:${Math.min(100,v*100)}%"></i></div>
 <div class=line>${g.repeat?'<button onclick="openSeries('+g.id+')">К повторам</button>':'<button onclick="edit(0,'+g.id+')">＋ Подцель</button>'}<button onclick="edit(${g.id})">${sub.length||g.repeat?'Изменить':g.type===5?'Настроить':'Прогресс'}</button></div></section>`+(open?sub.map(x=>node(x,depth+1)).join(''):'')
}
function goals(){
 return '<button class=primary onclick="edit()">＋ Добавить цель</button>'+(db.length?skills().map(s=>'<h3>'+esc(s)+' · '+pct(combine(group(s)).fact)+'</h3>'+group(s).map(g=>node(g)).join('')).join(''):'<p>Например, создай цель «Английский до C1», а затем добавь этапы B1 и B2.</p>')+'<p><small>Цели синхронизируются между устройствами. Для переноса из старой версии загрузи JSON-копию.</small></p><div class=line><button onclick="backup()">Скачать копию</button><button onclick="document.getElementById(\'file\').click()">Загрузить копию</button></div><button onclick="logout()">Выйти на этом устройстве</button><input hidden type=file id=file accept=".json" onchange="restore(this)">'
}
function ensureBackupReady(){
 if(!snapshotReady()){
  alert('Цели ещё не загружены. Дождись загрузки и попробуй снова.')
  refresh()
  return false
 }
 if(posting){alert('Дождись завершения сохранения.');return false}
 return true
}
function backup(){
 if(!ensureBackupReady())return
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,goals:db,birth})],{type:'application/json'}));a.download='small-hero-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
async function restore(input){
 if(!ensureBackupReady()){input.value='';return}
 try{
 const file=JSON.parse(await input.files[0].text()),data=Array.isArray(file)?file:file.goals,seen=new Set([0])
 if(!Array.isArray(file)&&!(file.birth===''||typeof file.birth==='string'&&/^\d{4}-\d\d-\d\d$/.test(file.birth)))throw Error()
 if(!Array.isArray(data))throw Error()
 for(const g of data){
 if(!validRepeat(g)||!Number.isSafeInteger(g.id)||g.id<=0||seen.has(g.id)||!seen.has(g.parent)||typeof g.title!=='string'||typeof g.skill!=='string'||typeof g.color!=='string'||!/^#[a-f0-9]{6}$/i.test(g.color)&&!(g.parent&&g.color==='')||![g.start,g.end,...g.log.map(e=>e.date)].every(d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(dayNo(d)))||![g.weight,g.target,...g.log.map(e=>e.amount)].every(v=>Number.isFinite(v)&&v>0)||!Number.isInteger(g.type)||!types[goalType(g.type)])throw Error()
 seen.add(g.id)
 }
 if(!ensureBackupReady())return
 const warning=db.length&&data.length===0?'\nВсе текущие цели будут удалены.':''
 if(confirm('Заменить данные этого аккаунта данными из копии?\nСейчас: '+db.length+' целей. В копии: '+data.length+' целей.'+warning))commit(data,Array.isArray(file)?birth:file.birth)
 }catch{alert('Не удалось прочитать копию Small Hero.')}
 finally{input.value=''}
}
let upcomingDay=""
function upcoming(){
 upcomingDay=today()
 const series=db.filter(g=>g.repeat)
 const month=calendarMonth||today().slice(0,7),lo=month+'-01',hi=shiftDate(adjacentMonth(month,1)+'-01',-1)
 let list=db.filter(g=>!g.repeat&&!kids(g.id).length&&score(g).fact<1&&(!cal||!series.length||g.end.slice(0,7)===month))
 for(const g of series){
  let shown=0
  for(const date of occurrences(g,cal?lo:today(),cal?hi:g.end)){
   list.push({...g,end:date,occurrence:true})
   if(!cal&&++shown>=10)break
  }
 }
 list.sort((a,b)=>a.end.localeCompare(b.end))
 let last=''
 const switcher=tabs(['Список','Календарь'],cal,'cal')+(series.length?(cal?monthControls(month):'<p><small>До 10 ближайших дат каждой серии. Прошедшие даты доступны в календаре.</small></p>'):'')
 if(cal&&(list.length||series.length)){
 return switcher+(series.length?[month]:[...new Set(list.map(g=>g.end.slice(0,7)))]).map(m=>{
 const first=new Date(m+'-01T12:00'),count=new Date(first.getFullYear(),first.getMonth()+1,0).getDate()
 const events=list.filter(g=>g.end.startsWith(m))
 return (series.length?'':'<h3>'+first.toLocaleDateString('ru',{month:'long',year:'numeric'})+'</h3>')+'<article><div class=grid>'+['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=>'<small>'+x+'</small>').join('')+'<i></i>'.repeat((first.getDay()+6)%7)+Array.from({length:count},(_,i)=>{
 const d=m+'-'+String(i+1).padStart(2,'0'),active=events.some(g=>g.end===d)
 return '<button '+(active?'style="color:var(--m);background:#81f3c726" onclick="day=day===&quot;'+d+'&quot;?0:&quot;'+d+'&quot;;render()"':'disabled style="color:#9096a4"')+'>'+(i+1)+'</button>'
 }).join('')+'</div></article>'+events.filter(g=>g.end===day).map(g=>node(g)).join('')
 }).join('')
 }
 return switcher+(list.map(g=>{
 const m=g.end.slice(0,7),heading=m===last?'':'<h3>'+new Date(g.end+'T12:00').toLocaleDateString('ru',{month:'long',year:'numeric'})+'</h3>'
 last=m;return heading+node(g)
 }).join('')||'<p>Нет незавершённых целей</p><button class=primary onclick="edit()">＋ Добавить цель</button>')
}
function birthday(){
 dlg.innerHTML='<form><h2>Возраст на графике</h2><label>Дата рождения<input type=date required max="'+today()+'" value="'+birth+'"></label><p>Дата синхронизируется между устройствами.</p><button class=primary>Сохранить</button><button type=button onclick="dlg.close()">Отмена</button></form>'
 $('form').onsubmit=e=>{e.preventDefault();commit(db,$('dialog input').value)}
 showDateForm()
}
let birth=''
function age(){
 const d=new Date(),b=new Date(birth+'T00:00')
 let year=d.getFullYear(),ann=y=>new Date(y,b.getMonth(),b.getDate())
 if(ann(year)>d)year--
 return (year-b.getFullYear()+(d-ann(year))/(ann(year+1)-ann(year))).toFixed(2).replace('.',',')
}
