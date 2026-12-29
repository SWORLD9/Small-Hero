function valid({revision,goals,birth}){
 const date=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))
 const seen=new Map([[0,0]])
 if(!Number.isSafeInteger(revision)||revision<0||!Array.isArray(goals)||goals.length>5000||!(birth===''||date(birth)))return false
 for(const g of goals){
 if(!g||!Number.isSafeInteger(g.id)||g.id<=0||seen.has(g.id)||!seen.has(g.parent)||seen.get(g.parent)>200||
 typeof g.title!=='string'||typeof g.skill!=='string'||typeof g.color!=='string'||!(/^#[a-f0-9]{6}$/i.test(g.color)||(g.parent&&g.color===''))||
 !date(g.start)||!date(g.end)||g.start>g.end||!Array.isArray(g.log)||!g.log.every(e=>e&&date(e.date)&&Number.isFinite(e.amount)&&e.amount>0)||
 ![g.target,g.weight].every(x=>Number.isFinite(x)&&x>0)||!Number.isInteger(g.type)||g.type<0||g.type>5)return false
 seen.set(g.id,seen.get(g.parent)+1)
 }
 return true
}
export default {async fetch(req,env){
 const path=new URL(req.url).pathname
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
 const json=(obj,status=200)=>Response.json(obj,{status,headers})

 if(path==='/icon.png')return new Response(Uint8Array.from(atob(icon),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png'}})
 if(path==='/manifest.webmanifest')return new Response(JSON.stringify({id:'/',name:'Small Hero',short_name:'Small Hero',lang:'ru',start_url:'/',scope:'/',display:'standalone',background_color:'#080a10',theme_color:'#080a10',icons:[{src:'/icon.png',sizes:'512x512',type:'image/png'}]}),{headers:{'Content-Type':'application/manifest+json'}})
 const owner='personal'
 const secret=env.HERO_PASSWORD
 const origin=new URL(req.url).origin
 const login=()=>new Response(`<!doctype html><html lang=ru><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=apple-mobile-web-app-capable content=yes><link rel=apple-touch-icon href=/icon.png><link rel=manifest href=/manifest.webmanifest><title>Small Hero</title><style>body{background:#080a10;color:white;font:17px system-ui;max-width:360px;margin:17vh auto;padding:20px}button,input{display:block;box-sizing:border-box;margin:16px 0;width:100%;font:inherit;padding:16px;border:none;border-radius:16px}button{background:#91f2cc}input{color:white;background:#20242e}</style><img width=64 style="border-radius:15px" src=/icon.png><h1>Small Hero</h1><form><label>Личный пароль<input type=password name=password autocomplete=current-password required></label><button>Войти</button><p role=alert></p></form><script>document.querySelector('form').onsubmit=async e=>{e.preventDefault();try{let r=await fetch('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:e.target.password.value})});if(r.ok)location.replace('/');else document.querySelector('p').textContent=r.status===401?'Неверный пароль':'Вход временно недоступен'}catch{document.querySelector('p').textContent='Проверь интернет'}}</script></html>`,{headers:{...headers,'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"frame-ancestors 'none'; form-action 'self'"}})
 if(!secret||secret.length<24){
  if(path!=='/')return json({error:'setup_required'},503)
  return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Настройка Small Hero</title>
  <style>body{max-width:400px;margin:12vh auto;padding:24px;background:#080a10;color:#f5f7ff;font:17px/1.5 system-ui}p{color:#bdc5d3}code{color:#91f2cc}a{display:block;text-align:center;background:#91f2cc;color:#071914;padding:12px;border-radius:16px;text-decoration:none;font-weight:600}</style>
  <img src="/icon.png" width="64" style="border-radius:16px" alt=""><h1>Small Hero</h1><h2>Настрой пароль для входа</h2>
  <p>В Cloudflare открой Worker → Settings → Variables and Secrets. Добавь или обнови секрет <code>HERO_PASSWORD</code>.</p>
  <p>Используй случайный пароль длиной от 24 символов. Сохрани его в менеджере паролей и нажми Deploy.</p><a href="/">Проверить настройку</a></html>`,{status:503,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
 }
 if(req.method!=='GET' && (req.headers.get('origin')!==origin||req.headers.get('content-type')!=='application/json'))return json({},403)
 const enc=s=>new TextEncoder().encode(s)
 const key=await crypto.subtle.importKey('raw',enc(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
 const sign=async s=>new Uint8Array(await crypto.subtle.sign('HMAC',key,enc(s)))
 const session=(v,age)=>new Response(null,{status:204,headers:{...headers,'Set-Cookie':'__Host-hero='+v+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age}})
 if(path==='/logout'&&req.method==='POST')return session('',0)
 if(path==='/login'&&req.method==='POST'){
 const {password}=await req.json().catch(()=>({}))||{}
 if(typeof password!=='string'||!await crypto.subtle.verify('HMAC',key,await sign('check:'+secret),enc('check:'+password)))return json({},401)
 const exp=Date.now()+2592000000
 return session(exp+'.'+btoa(String.fromCharCode(...await sign('session:'+exp))),2592000)
 }
 const match=(req.headers.get('cookie')||'').match(/(?:^|; )__Host-hero=(\d+)\.([A-Za-z0-9+/]{43}=)(?:;|$)/)
 if(!match||+match[1]<Date.now()||!await crypto.subtle.verify('HMAC',key,Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0)),enc('session:'+match[1])))return path==='/'?login():json({},401)

 if(path==='/')return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
 if(path!=='/api/state')return json({},404)
 const db=env.DB
 if(req.method==='GET'){
 let row
 try {
  row=await db.prepare('SELECT revision,payload FROM hero_state WHERE owner=?').bind(owner).first()
 } catch(error) {
  if(!/no such table: (?:main\.)?hero_state/i.test(error.message))throw error
  await db.prepare(schema).run()
  row=await db.prepare('SELECT revision,payload FROM hero_state WHERE owner=?').bind(owner).first()
 }
 return json(row?{revision:row.revision,...JSON.parse(row.payload)}:{revision:0,goals:[],birth:''})
 }
 if(req.method!=='PUT'||req.headers.get('content-type')!=='application/json'||(req.headers.has('origin')&&req.headers.get('origin')!==new URL(req.url).origin))return json({},403)
 const raw=await req.text()
 if(new TextEncoder().encode(raw).length>1800000)return json({},413)
 let state
 try{state=JSON.parse(raw);if(!valid(state))return json({},400)}catch{return json({},400)}
 const {revision,goals,birth}=state,payload=JSON.stringify({goals,birth})
 const result=revision===0?await db.prepare('INSERT OR IGNORE INTO hero_state(owner,revision,payload) VALUES(?,1,?)').bind(owner,payload).run():await db.prepare('UPDATE hero_state SET revision=revision+1,payload=? WHERE owner=? AND revision=?').bind(payload,owner,revision).run()
 return result.meta.changes===1?json({revision:revision+1}):json({},409)
}}
