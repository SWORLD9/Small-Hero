let account='',revision=-1, posting=false, reading=false
const notice=t=>storeNotice.textContent=t
const snapshotReady=()=>account!==''&&revision>=0
async function api(options={}){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000)
 try{
 const res=await fetch('/api/state',{...options,cache:'no-store',signal:controller.signal})
 if(res.status===401){location.reload();throw Error('auth')}
 if(res.status===409)throw Error('conflict')
 if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))throw Error('offline')
 return await res.json()
 }finally{clearTimeout(timer)}
}
async function refresh(){
 // The first snapshot must load even if the read-only account dialog is open.
 if(posting||reading||(dlg.open&&snapshotReady())||document.hidden||page===3)return
 if((page===1&&dashboardDay&&dashboardDay!==today())||(page===0&&upcomingDay!==today()))render()
 reading=true
 try{
 const state=await api({headers:account?{'X-Account':account,'X-Revision':String(revision)}:{}})
 if(account&&account!==state.account){location.reload();return}
 account=state.account
 if(posting||(dlg.open&&snapshotReady())||page===3||state.revision<revision)return
 if(state.revision!==revision){
 db=state.goals;birth=state.birth;revision=state.revision
 render()
 }
 notice('В облаке')
 }catch{
 notice('Нет связи')
 if(revision<0)$('main').innerHTML='<h2>Не удалось загрузить цели</h2><p>Проверь интернет и войди заново.</p><button class=primary onclick="location.reload()">Повторить</button>'
 }finally{reading=false}
}
async function commit(next,dob=birth){
 if(posting||revision<0)return
 posting=true;notice('Сохранение…')
 const form=$('dialog form')
 if(form)form.inert=true
 try{
 const state=await api({method:'PUT',headers:{'X-Account':account,'Content-Type':'application/json'},body:JSON.stringify({revision,goals:next,birth:dob})})
 revision=state.revision;db=next;birth=dob;dlg.close();render();notice('В облаке')
 }catch(e){
 notice('Не сохранено')
 if(e.message==='conflict'){
 alert('Цели изменились на другом устройстве. Загружу свежие данные. Повтори последнюю правку.')
 dlg.close();setTimeout(refresh,0)
 }else alert('Сохранение не подтверждено. Проверь соединение и повтори попытку.')
 }finally{posting=false;if(form)form.inert=false}
}
dlg.addEventListener('cancel',e=>{if(posting)e.preventDefault()})
document.addEventListener('visibilitychange',refresh)
window.addEventListener('pageshow',refresh)
window.addEventListener('online',refresh)
setInterval(refresh,60000)
async function profile(){
 const res=await fetch('/api/profile',{cache:'no-store'})
 if(!res.ok)return location.reload()
 const p=await res.json()
 dlg.innerHTML='<h2>Мой аккаунт</h2><p>'+(p.personal?'Владелец':account.startsWith('key:')?'Личный ключ':'Вход через Google')+' · '+esc(account.slice(-6))+'</p>'+(p.linked?'<p>Google подключён</p>':p.google?'<button class=primary id=link>Подключить Google</button>':'')+(p.personal?'<button class=primary onclick="location.assign(\'/admin\')">Админка</button>':'')+'<button onclick="backup()">Скачать данные</button><br><button onclick="logout()">Выйти на этом устройстве</button><br><button onclick="dlg.close()">Закрыть</button>'
 dlg.showModal()
 if($('#link'))$('#link').onclick=async()=>{
 const r=await fetch('/auth/google/link',{method:'POST',headers:{'X-Account':account,'Content-Type':'application/json'},body:'{}'})
 if(r.ok)location.assign((await r.json()).url);else alert('Обнови страницу и повтори вход.')
 }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
async function logout(){if(posting)return;const r=await fetch('/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(r.ok)location.replace('/')}
