// Use separate requests so a dataset permission error doesn't hide the other counters.
async function cloudUsage(env,day){
 const id=env.CF_ACCOUNT_ID?.trim(),token=env.CF_ANALYTICS_TOKEN?.trim()
 const missing=[!id&&'CF_ACCOUNT_ID',!token&&'CF_ANALYTICS_TOKEN'].filter(Boolean)
 if(missing.length)return {status:'setup',missing}
 if(!/^[0-9a-f]{32}$/i.test(id))return {status:'invalid'}
 const end=new Date().toISOString().slice(0,19)+'Z'
 async function get(dataset,filter,fields){
  const query=`query Usage($id:String!){viewer{accounts(filter:{accountTag:$id}){
    ${dataset}(limit:1,filter:{${filter}}){sum{${fields}}}
  }}}`
  try{
   const r=await fetch('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query,variables:{id}}),signal:AbortSignal.timeout(7000)})
   if([401,403].includes(r.status))return {error:'access'}
   if(r.status===429)return {error:'limit'}
   const result=await r.json()
   const rows=result.data?.viewer?.accounts?.[0]?.[dataset]
   if(result.errors?.length||!r.ok||!Array.isArray(rows))return {error:'query'}
   if(!rows.length)return {error:'empty'}
   return rows[0].sum||{error:'empty'}
  }catch{return {error:'network'}}
 }
 const [worker,d1]=await Promise.all([
  get('workersInvocationsAdaptive',`datetime_geq:"${day}T00:00:00Z",datetime_leq:"${end}"`,'requests'),
  get('d1AnalyticsAdaptiveGroups',`date_geq:"${day}",date_leq:"${day}"`,'rowsRead rowsWritten')
 ])
 return {status:worker.error||d1.error?'partial':'ok',requests:worker.requests,reads:d1.rowsRead,writes:d1.rowsWritten,workerError:worker.error,d1Error:d1.error}
}

// D1 executes a batch transactionally. Never resolve an account by its short display code.
async function deleteAccount(db,req,json){
 const input=await req.json().catch(()=>null)
 const id=input?.id
 if(typeof id!=='string'||id.length<10||id==='personal'||input.confirm!==id.slice(-6))return json({error:'confirmation'},400)
 const tables=['hero_sessions','hero_google','hero_activity','hero_state','hero_users']
 const statements=tables.map(table=>db.prepare(`DELETE FROM ${table} WHERE owner=? AND owner<>'personal' AND EXISTS (SELECT 1 FROM hero_users WHERE owner=?)`).bind(id,id))
 const results=await db.batch(statements)
 return results.at(-1).meta.changes===1?json({deleted:true}):json({error:'missing'},404)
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
 SELECT u.owner id,substr(u.owner,-6) code,u.joined,u.email,u.owner='personal' personal,
 g.owner IS NOT NULL google,a.lastSeen,a.days,a.saves,a.games,a.logins
 FROM hero_users u LEFT JOIN active a ON a.owner=u.owner LEFT JOIN hero_google g ON g.owner=u.owner
 WHERE instr(lower(coalesce(u.email,'')||' '||substr(u.owner,-6)),lower(?))>0
 ORDER BY a.lastSeen DESC,u.owner LIMIT 41 OFFSET ?`).bind(month,month,month,month,filter,offset).all()
 return {totals,days:days.results,users:rows.results.slice(0,40),more:rows.results.length>40,size:rows.meta?.size_after??null,day,cloud:await cloudUsage(env,day)}
}
