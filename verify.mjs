import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import worker from './worker/index.js'
const db=new DatabaseSync(':memory:')

const DB={prepare(sql){const q=db.prepare(sql);return {run:()=>q.run(),bind(...args){return {first:()=>q.get(...args),run:()=>({meta:q.run(...args)})}}}}}
const password=crypto.randomUUID()
const send=(cookie='',data,path='/api/state')=>worker.fetch(new Request('https://example.com'+path,{method:data?(path==='/api/state'?'PUT':'POST'):'GET',headers:{cookie,origin:'https://example.com','content-type':'application/json'},body:data?JSON.stringify(data):undefined}),{DB,HERO_PASSWORD:password})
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
assert.deepEqual(await (await send(a)).json(),{...state,revision:1})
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
