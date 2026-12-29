function valid({revision,goals,birth}){
 const date=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))
 const seen=new Map([[0,0]])
 if(!Number.isSafeInteger(revision)||revision<0||!Array.isArray(goals)||goals.length>5000||!(birth===''||date(birth)))return false
 for(const g of goals){
 if(!g||!Number.isSafeInteger(g.id)||g.id<=0||seen.has(g.id)||!seen.has(g.parent)||seen.get(g.parent)>200||
 typeof g.title!=='string'||typeof g.skill!=='string'||typeof g.color!=='string'||!(/^#[a-f0-9]{6}$/i.test(g.color)||(g.parent&&g.color===''))||
 !date(g.start)||!date(g.end)||g.start>g.end||!Array.isArray(g.log)||!g.log.every(e=>e&&date(e.date)&&Number.isFinite(e.amount)&&e.amount>0)||
 ![g.target,g.weight].every(x=>Number.isFinite(x)&&x>0)||!Number.isInteger(g.type)||g.type<0||g.type>5||!validRepeat(g))return false
 seen.set(g.id,seen.get(g.parent)+1)
 }
 return true
}
export default {async fetch(req,env){
 const path=new URL(req.url).pathname.replace(/^\/admin\/$/,'/admin')
 const headers={'Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
 const json=(obj,status=200)=>Response.json(obj,{status,headers})

 if(path==='/icon.png')return new Response(Uint8Array.from(atob(icon),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png'}})
 if(path==='/manifest.webmanifest')return new Response(JSON.stringify({id:'/',name:'Small Hero',short_name:'Small Hero',lang:'ru',start_url:'/',scope:'/',display:'standalone',background_color:'#080a10',theme_color:'#080a10',icons:[{src:'/icon.png',sizes:'512x512',type:'image/png'}]}),{headers:{'Content-Type':'application/manifest+json'}})

 const secret=env.HERO_PASSWORD
 const origin=new URL(req.url).origin
 if(!secret||secret.length<24){
  if(path!=='/')return json({error:'setup_required'},503)
  return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Настройка Small Hero</title>
  <style>body{max-width:400px;margin:12vh auto;padding:24px;background:#080a10;color:#f5f7ff;font:17px/1.5 system-ui}p{color:#bdc5d3}code{color:#91f2cc}a{display:block;text-align:center;background:#91f2cc;color:#071914;padding:12px;border-radius:16px;text-decoration:none;font-weight:600}</style>
  <img src="/icon.png" width="64" style="border-radius:16px" alt=""><h1>Small Hero</h1><h2>Настрой пароль для входа</h2>
  <p>В Cloudflare открой Worker → Settings → Variables and Secrets. Добавь или обнови секрет <code>HERO_PASSWORD</code>.</p>
  <p>Используй случайный пароль длиной от 24 символов. Сохрани его в менеджере паролей и нажми Deploy.</p><a href="/">Проверить настройку</a></html>`,{status:503,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
 }
 if(req.method!=='GET' && (req.headers.get('origin')!==origin||req.headers.get('content-type')!=='application/json'))return json({},403)
 const db=env.DB
 const redirect=(url,cookie)=>new Response(null,{status:303,headers:{...headers,Location:url,...(cookie?{'Set-Cookie':cookie}:{})}})
 const google=!!(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET)
 const cookie=(name,value,age)=>'__Host-'+name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age
 const read=name=>(req.headers.get('cookie')||'').split(/; */).find(s=>s.startsWith('__Host-'+name+'='))?.split('=')[1]||''
 const enc=s=>new TextEncoder().encode(s)
 const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
 const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)))
 const digest=async s=>b64(await crypto.subtle.digest('SHA-256',enc(s)))
 const session=await digest(read('hero'))
 const now=Date.now()
 async function query(sql,args=[],method='first'){
  const run=()=>db.prepare(sql).bind(...args)[method]()
  try{return await run()}catch(err){
   if(!/no such table: (?:main\.)?hero_(sessions|google)/i.test(err.message))throw err
   for(const stmt of migrations)await db.prepare(stmt).run()
   return run()
  }
 }
 const write=(sql,...args)=>query(sql,args,'run')
 const user=read('hero')?await query('SELECT owner FROM hero_sessions WHERE token=? AND expires>?',[session,now]):null
 const owner=user?.owner
 const finish=async (id,email=null,created=false)=>{
  const token=random()
  await write('DELETE FROM hero_sessions WHERE expires<=? OR token=?',now,session)
  await write('INSERT INTO hero_sessions(token,owner,expires) VALUES(?,?,?)',await digest(token),id,now+2592000000)
  await record(db,id,"login",now,email,created)
  const auth=cookie('hero',token,2592000)
  return path==='/auth/google/callback'?redirect('/',auth):new Response(null,{status:204,headers:{...headers,'Set-Cookie':auth}})
 }
 if(path==='/logout'&&req.method==='POST'){
  await write('DELETE FROM hero_sessions WHERE token=?',session)
  return new Response(null,{status:204,headers:{...headers,'Set-Cookie':cookie('hero','',0)}})
 }
 if(['/login','/register','/admin/login'].includes(path)&&req.method==='POST'){
  const {password}=await req.json().catch(()=>({}))||{}
  if(typeof password!=='string'||password.length>512)return json({},401)
  const key=await crypto.subtle.importKey('raw',enc(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
  const sig=await crypto.subtle.sign('HMAC',key,enc('check:'+secret))
  if(await crypto.subtle.verify('HMAC',key,sig,enc('check:'+password)))return path!=='/register'?finish('personal'):json({},409)
  if(path==='/admin/login')return json({},401)
  if(!/^SH-[0-9a-f]{40}$/.test(password))return json({},401)
  const id='key:'+await digest(password)
  if(path==='/register'){
   await db.prepare(schema).run()
   const result=await write('INSERT OR IGNORE INTO hero_state(owner,revision,payload) VALUES(?,1,?)',id,JSON.stringify({goals:[],birth:''}))
   if(!result.meta.changes)return json({},409)
  }else if(!await query('SELECT 1 FROM hero_state WHERE owner=?',[id]))return json({},401)
  return finish(id,null,path==="/register")
 }
 if(google&&path.startsWith('/auth/google')){
  const callback=origin+'/auth/google/callback'
  if(path==='/auth/google'&&req.method==='GET'&&!owner||path==='/auth/google/link'&&req.method==='POST'&&owner&&req.headers.get('X-Account')===owner){
   const verifier=random(),state=random()
   const params=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:callback,response_type:'code',scope:'openid email',prompt:'select_account',state,code_challenge:await digest(verifier),code_challenge_method:'S256'})
   const url='https://accounts.google.com/o/oauth2/v2/auth?'+params
   const flow=cookie('flow',[state,verifier,owner?session:'login'].join('.'),600)
   return owner?new Response(JSON.stringify({url}),{headers:{...headers,'Set-Cookie':flow,'Content-Type':'application/json'}}):redirect(url,flow)
  }
  if(path==='/auth/google/callback'&&req.method==='GET'){
   const [state,verifier,mode]=read('flow').split('.')
   const params=new URL(req.url).searchParams
   const fail=()=>new Response('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><p>Не удалось подключить Google. Проверь, не связан ли этот Google с другим профилем.</p><a href="/">Вернуться в Small Hero</a>',{status:400,headers:{...headers,'Content-Type':'text/html;charset=utf-8'}})
   if(!state||params.get('state')!==state||!params.get('code')||mode!==(owner?session:'login'))return fail()
   try{
    const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,code:params.get('code'),code_verifier:verifier,grant_type:'authorization_code',redirect_uri:callback})})
    if(!response.ok)return fail()
    const {access_token}=await response.json()
    if(!access_token)return fail()
    const info=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+access_token}})
    if(!info.ok)return fail()
    const {sub,email,email_verified}=await info.json()
    if(typeof sub!=='string'||!sub)return fail()
    const added=await write('INSERT OR IGNORE INTO hero_google(subject,owner) VALUES(?,?)',sub,owner||crypto.randomUUID())
    const link=await query('SELECT owner FROM hero_google WHERE subject=?',[sub])
    if(!link||owner&&link.owner!==owner)return fail()
    return finish(link.owner,email_verified===true&&typeof email==="string"?email:null,!owner&&added.meta.changes===1)
   }catch{return fail()}
  }
 }
 if(path==='/admin'||path==='/api/admin'){
  if(path==='/admin'&&req.method==='GET'&&owner!=='personal'){
   const note=owner?' Сейчас открыт другой профиль. Вход переключит аккаунт в этом браузере. Цели двух профилей останутся раздельными.':' Введи пароль Small Hero, заданный в Cloudflare как HERO_PASSWORD.'
   return new Response(ownerPage.replace('<!--switch-->',note),{headers:{...headers,'Content-Type':'text/html;charset=utf-8'}})
  }
  if(owner!=='personal')return json({},403)
  if(path==='/api/admin'&&req.method==='DELETE')return deleteAccount(db,req,json)
  if(req.method!=='GET')return json({},405)
  if(path==='/admin')return new Response(adminPage,{headers:{...headers,'Content-Type':'text/html;charset=utf-8'}})
  return json(await report(env,req,now))
 }
 if(!owner)return path==='/'?new Response(loginPage.replace('<!--google-->',google?'<button onclick="location.href=\'/auth/google\'">Войти через Google</button><p>Уже есть цели? Сначала войди по ключу или паролю и привяжи Google в профиле.</p>':''),{headers:{...headers,'Content-Type':'text/html;charset=utf-8'}}):json({},401)
 const track=event=>record(db,owner,event,now).catch(()=>console.warn('Activity unavailable'))
 if(path==='/api/game'&&req.method==='POST'&&req.headers.get('X-Account')===owner){await track('game');return json({ok:true})}
 if(path==='/api/profile')return json({google,linked:!!await query('SELECT 1 FROM hero_google WHERE owner=?',[owner]),personal:owner==='personal'})
 if(path==='/')return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
 if(path!=='/api/state')return json({},404)
 if(req.method==='GET'){
 await track('visit')
 const rev=req.headers.get('X-Revision')
 if(rev&&req.headers.get('X-Account')===owner){
 const current=await db.prepare('SELECT revision FROM hero_state WHERE owner=?').bind(owner).first()
 if(String(current?.revision??0)===rev)return json({revision:+rev,account:owner})
 }
 let row
 try {
  row=await db.prepare('SELECT revision,payload FROM hero_state WHERE owner=?').bind(owner).first()
 } catch(error) {
  if(!/no such table: (?:main\.)?hero_state/i.test(error.message))throw error
  await db.prepare(schema).run()
  row=await db.prepare('SELECT revision,payload FROM hero_state WHERE owner=?').bind(owner).first()
 }
 return json({...(row?{revision:row.revision,...JSON.parse(row.payload)}:{revision:0,goals:[],birth:''}),account:owner})
 }
 if(req.method!=='PUT'||req.headers.get('content-type')!=='application/json'||(req.headers.has('origin')&&req.headers.get('origin')!==new URL(req.url).origin))return json({},403)
 if(req.headers.get("X-Account")!==owner)return json({},409)
 const raw=await req.text()
 if(new TextEncoder().encode(raw).length>1800000)return json({},413)
 let state
 try{state=JSON.parse(raw);if(!valid(state))return json({},400)}catch{return json({},400)}
 const {revision,goals,birth}=state,payload=JSON.stringify({goals,birth})
 const result=revision===0?await db.prepare('INSERT OR IGNORE INTO hero_state(owner,revision,payload) VALUES(?,1,?)').bind(owner,payload).run():await db.prepare('UPDATE hero_state SET revision=revision+1,payload=? WHERE owner=? AND revision=?').bind(payload,owner,revision).run()
 if(result.meta.changes===1)await track('save')
 return result.meta.changes===1?json({revision:revision+1}):json({},409)
}}
