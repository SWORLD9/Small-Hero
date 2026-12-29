// The API token stays inside the Worker. Never send it or the raw GraphQL response to clients.
async function cloudUsage(env, day){
 const id=env.CF_ACCOUNT_ID, token=env.CF_ANALYTICS_TOKEN
 if(!id||!token)return {status:'setup'}
 const query=`query Usage($id:String!){viewer{accounts(filter:{accountTag:$id}){
 workersInvocationsAdaptive(limit:1,filter:{datetime_geq:"${day}T00:00:00Z",datetime_leq:"${new Date().toISOString().slice(0,19)}Z"}){sum{requests}}
 d1AnalyticsAdaptiveGroups(limit:1,filter:{date_geq:"${day}",date_leq:"${day}"}){sum{rowsRead rowsWritten}}
 }}}`
 try{
  const r=await fetch('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query,variables:{id}}),signal:AbortSignal.timeout(7000)})
  const result=await r.json(),account=result.data?.viewer?.accounts?.[0]
  if(!r.ok||!account||result.errors?.length)throw Error()
  return {status:'ok',requests:account.workersInvocationsAdaptive[0]?.sum.requests??0,reads:account.d1AnalyticsAdaptiveGroups[0]?.sum.rowsRead??0,writes:account.d1AnalyticsAdaptiveGroups[0]?.sum.rowsWritten??0}
 }catch{return {status:'error'}}
}
const utcDay=t=>new Date(t).toISOString().slice(0,10)
async function initStats(db){
 for(const sql of [schema,...migrations,...adminSchema])await db.prepare(sql).run()
}
async function statsRun(db,fn){
 try{return await fn()}catch(e){
 if(!/no such table: (?:main\.)?hero_(users|activity)/i.test(e.message))throw e
 await initStats(db)
 return fn()
 }
}
async function record(db,id,event,now,email=null,created=false){
 const exec=(sql,...values)=>statsRun(db,()=>db.prepare(sql).bind(...values).run())
 if(event==='login'){
 await exec('INSERT INTO hero_users(owner,joined,email) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET email=coalesce(excluded.email,hero_users.email),joined=coalesce(hero_users.joined,excluded.joined)',id,created?now:null,email)
 }
 await exec(`INSERT INTO hero_activity(day,owner,seen,logins,saves,games) VALUES(?,?,?,?,?,?)
 ON CONFLICT(day,owner) DO UPDATE SET seen=max(seen,excluded.seen),logins=logins+excluded.logins,saves=saves+excluded.saves,games=games+excluded.games
 WHERE excluded.seen-seen>=300000 OR excluded.logins+excluded.saves+excluded.games>0`,utcDay(now),id,now,+(event==='login'),+(event==='save'),+(event==='game'))
}
async function report(env,req,now){
 const db=env.DB,day=utcDay(now),week=utcDay(now-6*86400000),month=utcDay(now-29*86400000)
 const params=new URL(req.url).searchParams
 const offset=Math.max(0,parseInt(params.get('offset'))||0)
 const filter=(params.get('q')||'').trim().slice(0,128)
 const totals=await statsRun(db,()=>db.prepare(`SELECT (SELECT count(*) FROM hero_users) total,
 count(distinct case when day=? then owner end) today,
 count(distinct case when day>=? then owner end) week,count(distinct owner) month
 FROM hero_activity WHERE day>=?`).bind(day,week,month).first())
 const days=await db.prepare('SELECT day,count(*) active,sum(saves) saves,sum(games) games FROM hero_activity WHERE day>=? GROUP BY day ORDER BY day').bind(month).all()
 const rows=await db.prepare(`WITH active AS (
 SELECT owner,max(seen) lastSeen,sum(case when day>=? then 1 else 0 end) days,
 sum(case when day>=? then saves else 0 end) saves,sum(case when day>=? then games else 0 end) games,
 sum(case when day>=? then logins else 0 end) logins FROM hero_activity GROUP BY owner)
 SELECT substr(u.owner,-6) code,u.joined,u.email,u.owner='personal' personal,
 g.owner IS NOT NULL google,a.lastSeen,a.days,a.saves,a.games,a.logins
 FROM hero_users u LEFT JOIN active a ON a.owner=u.owner LEFT JOIN hero_google g ON g.owner=u.owner
 WHERE instr(lower(coalesce(u.email,'')||' '||substr(u.owner,-6)),lower(?))>0
 ORDER BY a.lastSeen DESC,u.owner LIMIT 41 OFFSET ?`).bind(month,month,month,month,filter,offset).all()
 return {totals,days:days.results,users:rows.results.slice(0,40),more:rows.results.length>40,size:rows.meta?.size_after??null,day,cloud:await cloudUsage(env,day)}
}
