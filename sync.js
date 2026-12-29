let revision=-1, posting=false, reading=false
const notice=t=>storeNotice.textContent=t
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
 if(posting||reading||dlg.open||document.hidden||page===3)return
 reading=true
 try{
 const state=await api()
 if(posting||dlg.open||page===3||state.revision<revision)return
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
 const state=await api({method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,goals:next,birth:dob})})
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
setInterval(refresh,15000)
async function logout(){if(posting)return;const r=await fetch('/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(r.ok)location.replace('/')}
