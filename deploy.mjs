import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const database_id=process.env.D1_DATABASE_ID
if(!/^[0-9a-f-]{36}$/i.test(database_id||''))throw Error('Set D1_DATABASE_ID in Workers Builds')
writeFileSync('wrangler.json',JSON.stringify({name:'small-hero',main:'worker/index.js',compatibility_date:'2025-10-01',workers_dev:true,d1_databases:[{binding:'DB',database_name:'small-hero',database_id}]}))
const run=(...args)=>execFileSync('npx',['--yes','wrangler@4',...args],{stdio:'inherit'})
run('d1','execute','DB','--remote','--file=0000_hero.sql','--yes')
run('deploy')
