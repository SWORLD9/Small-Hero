// Calendar arithmetic uses UTC for date-only values, never the device's DST offset.
function validRepeat(g){
 const r=g.repeat
 if(r===undefined)return true
 return !!r&&g.type===3&&['day','week','month','year'].includes(r.unit)&&
  Number.isInteger(r.step)&&r.step>=1&&r.step<=999&&
  ['never','until','count'].includes(r.stop)&&Number.isInteger(r.count)&&r.count>=1&&r.count<=9999&&
  ['date','ordinal','last'].includes(r.mode)&&Array.isArray(r.days)&&r.days.length>=1&&r.days.length<=7&&
  r.days.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=6&&(!i||n>r.days[i-1]))
}
const stamp=s=>new Date(s+'T00:00:00Z')
const dateKey=d=>d.toISOString().slice(0,10)
const mondayIndex=d=>(d.getUTCDay()+6)%7
function shiftDate(s,n){
 const d=stamp(s)
 d.setUTCDate(d.getUTCDate()+n)
 return dateKey(d)
}
function* occurrences(g,lo=g.start,hi=g.end){
 const r=g.repeat,start=stamp(g.start),dow=mondayIndex(start),dom=start.getUTCDate()
 const from=stamp(lo),last=stamp(hi<g.end?hi:g.end)
 if(!Number.isFinite(+last)||!Number.isFinite(+start)||start>last||from>last)return
 const days=(from-start)/86400000
 const months=(from.getUTCFullYear()-start.getUTCFullYear())*12+from.getUTCMonth()-start.getUTCMonth()
 const delta={day:days,week:(days+dow)/7,month:months,year:months/12}[r.unit]
 // Count-limited series have their final date resolved when saved.
 for(let i=Math.max(0,Math.floor(delta/r.step))*r.step;;i+=r.step){
  if(r.unit==='week'||r.unit==='day'){
   const base=r.unit==='week'?i*7-dow:i
   for(const offset of r.unit==='week'?r.days:[0]){
    const d=new Date(+start+(base+offset)*86400000)
    if(d>last)return
    if(d>=start&&d>=from)yield dateKey(d)
   }
  }else{
   const d=new Date(start)
   d.setUTCMonth(start.getUTCMonth()+i*(r.unit==='year'?12:1),1)
   if(d>last||!Number.isFinite(+d))return
   const month=d.getUTCMonth()
   if(r.unit==='year'||r.mode==='date')d.setUTCDate(dom)
   else if(r.mode==='last'){
    d.setUTCMonth(month+1,0)
    d.setUTCDate(d.getUTCDate()-(mondayIndex(d)-dow+7)%7)
   }else d.setUTCDate(1+(dow-mondayIndex(d)+7)%7+7*Math.floor((dom-1)/7))
   if(d.getUTCMonth()===month&&d>=from&&d>=start&&d<=last)yield dateKey(d)
  }
 }
}
// Daily and weekly series can span years. Count whole intervals without allocating dates.
function countThrough(g,end){
 const r=g.repeat
 if(end>g.end)end=g.end
 if(end<g.start)return 0
 const span=(stamp(end)-stamp(g.start))/86400000
 if(r.unit==='day')return Math.floor(span/r.step)+1
 if(r.unit==='week'){
  const dow=mondayIndex(stamp(g.start))
  return r.days.reduce((sum,n)=>sum+Math.floor((span+dow-n)/(7*r.step))+(n>=dow?1:0),0)
 }
 let n=0
 for(const date of occurrences(g,g.start,end))n++
 return n
}
function resolveSeries(start,end,repeat){
 if(repeat.stop==='never'&&end==='9999-12-31')return {end,target:1}
 if(repeat.stop!=='count'){
  const target=countThrough({start,end,repeat},end)
  return target?{end,target}:null
 }
 let target=0
 for(const date of occurrences({start,end,repeat})){
  target++
  if(target===repeat.count)return {end:date,target}
 }
 return null
}
function repeatScore(g,lo,hi){
 const now=today(),open=g.repeat.stop==='never'&&g.end==='9999-12-31'
 const completed=new Set(g.log.map(e=>e.date))
 const through=hi||(open?now:g.end)
 const before=lo?countThrough(g,shiftDate(lo,-1)):0
 const plan=countThrough(g,through)-before
 const elapsed=Math.max(0,countThrough(g,through<now?through:now)-before)
 let done=0
 for(const date of completed){
  if((!lo||date>=lo)&&date<=through&&occurrences(g,date,date).next().value)done++
 }
 if(lo&&!plan)return null
 return {fact:done/(plan||1),elapsed:elapsed/(plan||1),done,plan}
}
