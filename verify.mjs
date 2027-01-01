import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import worker from './worker/index.js'
const db=new DatabaseSync(':memory:')

const DB={prepare(sql){const q=db.prepare(sql);return {run:()=>q.run(),bind(...args){return { all:()=>({results:q.all(...args),meta:{size_after:45056}}),first:()=>q.get(...args),run:()=>({meta:q.run(...args)})}}}}}
const password=crypto.randomUUID()
const send=(cookie='',data,path='/api/state')=>worker.fetch(new Request('https://example.com'+path,{method:data?(path==='/api/state'?'PUT':'POST'):'GET',headers:{cookie,'X-Account':'personal',origin:'https://example.com','content-type':'application/json'},body:data?JSON.stringify(data):undefined}),{DB,HERO_PASSWORD:password})
assert.equal((await send()).status,401)
assert.equal((await send('',{password:'bad'},'/login')).status,401)
const login=async()=> (await send('',{password},'/login')).headers.get('set-cookie').split(';')[0]
const a=await login(),b=await login()
const html=await (await send(a,null,'/')).text()
new Function(html.split('<script>')[1].split('</script>')[0])
assert(html.includes('refresh()')&&!html.includes('ChatGPT'))
assert.equal((await send(a)).status,200)
const goals=[{id:1,parent:0,title:'Проверка',skill:'Тест',type:1,color:'#81f3c7',start:'2026-01-01',end:'2027-01-01',weight:1,target:100,log:[{date:'2026-12-24',amount:55}]}]
const state={revision:0,goals,birth:''}
assert.equal((await send(a,state)).status,200)
assert.equal((await send(a,state)).status,409)
assert.deepEqual(await (await send(a)).json(),{...state,revision:1,account:"personal"})
assert.equal((await (await send(b)).json()).goals.length,1)
assert.equal((await send(a,{...state,revision:1})).status,200)
assert.equal((await send(a,{...state,revision:1})).status,409)
assert.equal((await send(a,{...state,goals:[{}]})).status,400)
assert.equal((await (await send(a,null,'/manifest.webmanifest')).json()).display,'standalone')
console.log('ok')
assert.equal((await send(a,{},'/logout')).headers.get('set-cookie').includes('Max-Age=0'),true)
for(const secret of [undefined,'short']){
 const setup=await worker.fetch(new Request('https://example.com/'),{HERO_PASSWORD:secret})
 assert.equal(setup.status,503)
 assert.match(await setup.text(),/HERO_PASSWORD/)
}
const opts={DB,HERO_PASSWORD:password,GOOGLE_CLIENT_ID:'client',GOOGLE_CLIENT_SECRET:'secret'}
const cookie=r=>r.headers.get('set-cookie').split(';')[0]
const call=(path,cookie='',data,account='',env=opts,origin='https://example.com')=>worker.fetch(new Request(origin+path,{method:data?(path==='/api/state'?'PUT':'POST'):'GET',headers:{cookie,origin,'X-Account':account,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined}),env)
assert.equal((await send(a)).status,401)
const code='SH-'+'a'.repeat(40)
const guest=cookie(await call('/register','',{password:code}))
const initial=await (await call('/api/state',guest)).json()
assert.equal(initial.goals.length,0)
assert.equal((await call('/api/state',guest,{...state,revision:1},'personal')).status,409)
assert.equal((await call('/api/state',guest,{...state,revision:1,goals:[],birth:'1992-05-06'},initial.account)).status,200)
assert.equal((await (await call('/api/state',b)).json()).birth,'')
const again=cookie(await call('/login','',{password:code}))
assert.equal((await (await call('/api/state',again)).json()).birth,'1992-05-06')
const start=await call('/auth/google/link',b,{},'personal')
const param=new URL((await start.json()).url).searchParams
const cb='/auth/google/callback?code=test&state='+param.get('state')
assert.equal((await call(cb,b)).status,400)
globalThis.fetch=async url=>Response.json(url.endsWith('/token')?{access_token:'test'}:{sub:'google1'})
const linked=cookie(await call(cb,b+'; '+cookie(start)))
assert.equal((await (await call('/api/state',linked)).json()).account,'personal')
const conflict=await call('/auth/google/link',guest,{},initial.account)
assert.equal((await call('/auth/google/callback?code=test&state='+new URL((await conflict.json()).url).searchParams.get('state'),guest+'; '+cookie(conflict))).status,400)
const old=db.prepare("SELECT * FROM hero_state WHERE owner='personal'").get()
assert.equal(old.revision,2)
const moved=new DatabaseSync(':memory:')
moved.exec(readFileSync('0000_hero.sql','utf8'))
moved.exec(readFileSync('0001_accounts.sql','utf8'))
for(const table of ['hero_google','hero_state']){
 for(const row of db.prepare('SELECT * FROM '+table).all()){
  const vals=Object.values(row)
  moved.prepare('INSERT INTO '+table+' VALUES('+vals.map(()=>'?').join(',')+')').run(...vals)
 }
}
const hosted=(path,session='',body)=>call(path,session,body,'',{...opts,DB:{prepare(sql){const q=moved.prepare(sql);return {run:()=>q.run(),bind(...args){return { all:()=>({results:q.all(...args),meta:{size_after:45056}}),first:()=>q.get(...args),run:()=>({meta:q.run(...args)})}}}}}},'https://new.example.com')
const oauth=await hosted('/auth/google')
const next=cookie(await hosted('/auth/google/callback?code=test&state='+new URL(oauth.headers.get('location')).searchParams.get('state'),cookie(oauth)))
assert.deepEqual((await (await hosted('/api/state',next)).json()).goals,goals)
assert.equal((await (await hosted('/api/state',cookie(await hosted('/login','',{password:code})))).json()).birth,'1992-05-06')
console.log('isolation, Google mock and host transfer ok')
assert.equal((await call('/api/admin')).status,403)
for (const session of ['',guest]){
 for (const route of ['/admin','/admin/']){
  const gate=await call(route,session)
  const body=await gate.text()
  assert.equal(gate.status,200)
  assert.match(body,/Вход в админку/)
  assert(!body.includes('Уникальные пользователи'))
 }
}
assert.equal((await call('/admin/login',guest,{password:code})).status,401)
assert.equal((await call('/api/admin',guest)).status,403)
assert.equal((await call('/api/game',guest,{},initial.account)).status,200)
const panel=await (await call('/admin',linked)).text()
new Function(panel.split('<script>')[1].split('</script>')[0])
const stats=await (await call('/api/admin',linked)).json()
assert.equal(stats.totals.total,2)
assert.equal(stats.totals.today,2)
assert.equal(stats.users.find(x=>!x.personal).games,1)
assert.equal(stats.users.find(x=>x.personal).saves,2)
assert(!JSON.stringify(stats).includes('Проверка'))
assert.equal(stats.cloud.status,'setup')
assert.equal(db.prepare('SELECT count(*) n FROM hero_progress').get().n,1)
const migrated=await (await hosted('/api/admin',next)).json()
assert.equal(migrated.totals.total,2)
assert.equal(migrated.totals.today,2);assert.deepEqual(migrated.users.map(u=>u.logins),[1,1])
globalThis.fetch=async()=>Response.json({data:{viewer:{accounts:[{workersInvocationsAdaptive:[{sum:{requests:99}}],d1AnalyticsAdaptiveGroups:[{sum:{rowsRead:600,rowsWritten:33}}]}]}}})
const metrics=await (await call('/api/admin',linked,null,'',{...opts,CF_ACCOUNT_ID:'a'.repeat(32),CF_ANALYTICS_TOKEN:'test'})).json()
assert.equal(metrics.cloud.reads,600)
assert.equal(metrics.cloud.requests,99)
console.log('admin ok')

const elevated=cookie(await call('/admin/login',guest,{password}))
assert.equal((await call('/api/admin',elevated)).status,200)
assert.equal((await call('/api/admin',guest)).status,403)
assert.equal((await (await call('/api/state',again)).json()).birth,'1992-05-06')
console.log('owner access ok')
// Only in-memory fixtures are modified by these tests.
DB.batch=async statements=>{
 db.exec('BEGIN')
 try{const results=statements.map(s=>s.run());db.exec('COMMIT');return results}
 catch(e){db.exec('ROLLBACK');throw e}
}
const remove=(session,id,confirm=id.slice(-6),origin='https://example.com')=>worker.fetch(new Request('https://example.com/api/admin',{method:'DELETE',headers:{cookie:session,origin,'content-type':'application/json'},body:JSON.stringify({id,confirm})}),opts)
const target=stats.users.find(x=>!x.personal)
const third=cookie(await call('/login','',{password:code}))
assert.equal((await remove(third,target.id)).status,403)
assert.equal((await remove(elevated,'personal')).status,400)
assert.equal((await remove(elevated,target.id,'wrong')).status,400)
assert.equal((await remove(elevated,target.id,target.code,'https://other.example.com')).status,403)
db.prepare('INSERT INTO hero_google(subject,owner) VALUES(?,?)').run('google-guest',target.id)
const original=db.prepare("SELECT * FROM hero_state WHERE owner='personal'").get()
assert.equal((await remove(elevated,target.id)).status,200)
assert.equal((await remove(elevated,target.id)).status,404)
for(const table of ['hero_google','hero_state','hero_users','hero_activity','hero_sessions']){
 assert.equal(db.prepare('SELECT count(*) n FROM '+table+' WHERE owner=?').get(target.id).n,0)
}
for(const session of [again,third])assert.equal((await call('/api/state',session)).status,401)
assert.equal((await call('/login','',{password:code})).status,401)
assert.deepEqual(db.prepare("SELECT * FROM hero_state WHERE owner='personal'").get(),original)
globalThis.fetch=async (url,opt)=>opt.body.includes('d1Analytics')?new Response('',{status:403}):Response.json({data:{viewer:{accounts:[{workersInvocationsAdaptive:[{sum:{requests:97000}}]}]}}})
const partial=await (await call('/api/admin',elevated,null,'',{...opts,CF_ACCOUNT_ID:'b'.repeat(32),CF_ANALYTICS_TOKEN:'test'})).json()
assert.equal(partial.cloud.requests,97000)
assert.equal(partial.cloud.d1Error,'access')
assert.equal(partial.users.length,1)
console.log('delete and partial analytics ok')

// Client calendar and deadline selection, using local dates on both sides of New Year.
import {runInNewContext} from 'node:vm'
const progress=runInNewContext(readFileSync('client/progress.js','utf8')+`
 ;({rangeFor:(i,date)=>{period=i;return range(new Date(date+'T12:00'))},
 set:items=>{db=items},dueGoals,combine,score})
`,{period:0,db:[]})
const {rangeFor,dueGoals,combine,score}=progress
const year26=rangeFor(1,'2026-06-17'),week=rangeFor(4,'2026-06-17')
assert.equal(year26.join(),'2026-01-01,2026-12-31')
assert.equal(rangeFor(1,'2027-01-01').join(),'2027-01-01,2027-12-31')
assert.equal(rangeFor(2,'2028-01-01').join(),'2027-12-01,2028-02-29')
assert.equal(rangeFor(3,'2028-02-13').join(),'2028-02-01,2028-02-29')
assert.equal(week.join(),'2026-06-15,2026-06-21')
const words={id:1,parent:0,start:'2026-01-01',end:'2026-12-31',type:1,target:100,log:[],weight:1}
const ten={...words,id:2,parent:1,end:week[1],target:10,log:[{date:'2026-06-01',amount:10}]}
const sport={...words,id:3,end:'2028-12-01',target:90}
const mainGoals=[words,sport]
progress.set([...mainGoals,ten])
assert.equal(combine(dueGoals(mainGoals,week)).fact,1)
assert.equal(combine(dueGoals(mainGoals,year26)).fact,.1)
assert.equal(dueGoals(mainGoals,rangeFor(1,'2027-12-31')).length,0)
assert.equal(dueGoals(mainGoals,rangeFor(1,'2028-01-01'))[0],sport)
assert.equal(dueGoals(mainGoals,rangeFor(0,'2026-06-17')).length,2)
const nested={...ten,id:4,parent:2,end:week[0],target:5,log:[{date:week[0],amount:5}]}
progress.set([...mainGoals,ten,nested])
assert.equal(combine(dueGoals(mainGoals,week)).fact,1.5)
assert.equal(score(words).fact,.15)
progress.set([{...words,type:5},ten,{...ten,id:5,weight:3,log:[],end:'2026-10-01'}])
assert.equal(score({...words,type:5}).fact,.25)
console.log('calendar, deadlines, nested quantities and weights ok')

// Recurring tasks use inclusive calendar dates, including across DST and New Year.
const seriesTest=runInNewContext(['progress','recurrence'].map(name=>readFileSync('client/'+name+'.js','utf8')).join('\n')+`
 ;({occurrences,resolveSeries,validRepeat,dueGoals,combine})`,{db:[]})
const recipe={unit:'week',days:[1,3],step:2,mode:'date',stop:'count',count:13}
const series={...words,type:3,start:'2026-12-29',repeat:recipe,log:[{date:'2026-12-29',amount:1}],
 ...seriesTest.resolveSeries('2026-12-29','9999-12-31',recipe)}
assert.equal(series.target,13)
assert.equal(series.end,'2027-03-23')
assert.equal(seriesTest.validRepeat(series),true)
assert.equal(seriesTest.validRepeat({...series,repeat:{...recipe,step:0}}),false)
assert.equal(seriesTest.validRepeat({...series,repeat:{...recipe,days:[]}}),false)
assert.equal(seriesTest.combine(seriesTest.dueGoals([series],['2026-12-28','2027-01-03'])).fact,.5)
assert.equal(seriesTest.dueGoals([series],['2027-01-04','2027-01-10']).length,0)
const dates=(start,end,rule)=>Array.from(seriesTest.occurrences({start,end,repeat:{...recipe,stop:'until',step:1,...rule}}))
assert.deepEqual(dates('2026-12-29','2027-03-31',{unit:'month',mode:'last'}),['2026-12-29','2027-01-26','2027-02-23','2027-03-30'])
assert.deepEqual(dates('2026-12-29','2027-03-31',{unit:'month',mode:'ordinal'}),['2026-12-29','2027-03-30'])
assert.deepEqual(dates('2028-01-31','2028-03-31',{unit:'month'}),['2028-01-31','2028-03-31'])
assert.deepEqual(dates('2028-02-29','2032-02-29',{unit:'year'}),['2028-02-29','2032-02-29'])
assert.deepEqual(dates('2026-12-26','2026-12-29',{days:[0,1,2,3,4]}),['2026-12-28','2026-12-29'])
assert.deepEqual(dates('2026-03-07','2026-03-09',{unit:'day'}),['2026-03-07','2026-03-08','2026-03-09'])
console.log('recurrence presets, interval, end dates, series progress ok')
const testSession=await login()
const snapshot=await (await send(testSession)).json()
const task={...goals[0],...series}
assert.equal((await send(testSession,{...snapshot,goals:[task]})).status,200)
assert.deepEqual((await (await send(await login())).json()).goals,[task])
assert.equal((await send(testSession,{...snapshot,goals:[{...task,repeat:{...recipe,step:0}}]})).status,400)
console.log('series persist across sessions and invalid rules are rejected')

const chartSectors=runInNewContext(readFileSync('client/dashboard.js','utf8')+';chartSectors')
for(const weights of [[1],[2,1],[5,3,2],[.01,1000000,.01,1],[1,1,1,1]]){
 const {sectors,hit,badges}=chartSectors(weights.map(weight=>({list:[{weight}]})),0)
 assert.ok(badges.includes(0))
 sectors.forEach(({start,end},i)=>{
  assert.ok(Math.abs((end-start)/(2*Math.PI)-weights[i]/weights.reduce((a,b)=>a+b))<1e-12)
  for(const f of [.01,.5,.99]){
   const t=start+f*(end-start)
   assert.equal(hit(125*Math.cos(t),125*Math.sin(t)),i)
  }
 })
}
assert.equal(chartSectors([{list:[{weight:1},{weight:2}]},{list:[{weight:3}]}],1).sectors[0].share,.5)
console.log('weighted chart angles, grouped goals and hit testing ok')

// Exercise the actual browser handlers with a delayed initial state response.
async function backupFixture(snapshot, fail=false){
 const downloads=[],alerts=[],confirmations=[],writes=[],renders=[]
 let resolveState,acceptRestore=false
 const pending=new Promise(resolve=>{resolveState=resolve})
 const dlg={open:false,innerHTML:'',addEventListener(){},showModal(){this.open=true},close(){this.open=false}}
 const ctx={
  dlg,storeNotice:{textContent:''},document:{hidden:false,addEventListener(){},createElement(){return {click(){}}}},
  window:{addEventListener(){}},setInterval(){},setTimeout,clearTimeout,AbortController,Blob,
  URL:{createObjectURL(blob){downloads.push(blob);return 'blob:test'},revokeObjectURL(){}},
  fetch:async(path,options)=>{
   if(path==='/api/profile')return Response.json({personal:true})
   if(options?.method==='PUT'){writes.push(JSON.parse(options.body));return Response.json({...snapshot,revision:snapshot.revision+1})}
   return pending
  },
  location:{reload(){throw Error('Unexpected reload')}},alert:m=>alerts.push(m),
  confirm:m=>{confirmations.push(m);return acceptRestore},$:s=>s==='main'?{innerHTML:''}:null,esc:String,
  page:1,dashboardDay:'2027-01-01',today:()=> '2027-01-01',
  render(){renders.push(true)},db:[],validRepeat:()=>true,types:[1,1,1,1],goalType:x=>x,dayNo:Date.parse
 }
 // The real handlers share the same lexical state as the built app.
 const source=['sync.js','client/goals.js'].map(p=>readFileSync(p,'utf8')).join('\n')
 const app=runInNewContext(source+'\n;({refresh,profile,backup,restore,state:()=>({account,revision,db,birth})})',ctx)
 const loading=app.refresh()
 await app.profile()
 assert.equal(dlg.open,true)
 app.backup()
 assert.equal(downloads.length,0,'must not export an uninitialized snapshot')
 assert.equal(writes.length,0)
 await app.restore({files:[{text:async()=>JSON.stringify({version:1,goals:[],birth:''})}]})
 assert.equal(writes.length,0,'must not import before the existing goals load')
 assert.equal(confirmations.length,0,'must not show a misleading empty-account confirmation')
 resolveState(fail?new Response('',{status:503}):Response.json(snapshot))
 await loading
 if(fail){
  app.backup()
  assert.equal(downloads.length,0,'failed initial fetch must not permit backup')
  return
 }
 assert.equal(app.state().revision,snapshot.revision,'initial load must be applied while profile is open')
 assert.equal(dlg.open,true,'initial load must not close the profile')
 app.backup()
 assert.equal(downloads.length,1)
 const backup=JSON.parse(await downloads[0].text())
 assert.deepEqual(backup,{version:1,goals:snapshot.goals,birth:snapshot.birth})
 await app.restore({files:[{text:async()=>JSON.stringify({version:1,goals:[],birth:''})}]})
 assert.equal(confirmations.length,1)
 assert.match(confirmations[0],new RegExp('Сейчас: '+snapshot.goals.length))
 assert.match(confirmations[0],/В копии: 0/)
 if(snapshot.goals.length)assert.match(confirmations[0],/удалены/)
 assert.equal(writes.length,0,'cancelling the warning must not write anything')
 acceptRestore=true
 await app.restore({files:[{text:async()=>JSON.stringify({version:1,goals:[],birth:''})}]})
 assert.equal(writes.length,1,'confirmed restore should still work')
 assert.equal(writes[0].revision,snapshot.revision)
 assert.deepEqual(writes[0].goals,[])
}
await backupFixture({account:'personal',revision:3,goals:[{...goals[0],...series,log:[{date:'2027-01-01',amount:1}]}],birth:'1990-01-01'})
await backupFixture({account:'key:test',revision:0,goals:[],birth:''})
await backupFixture({account:'personal',revision:3,goals:[],birth:''},true)
console.log('backup startup race, empty account, failed read and restore confirmation ok')
