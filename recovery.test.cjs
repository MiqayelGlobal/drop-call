'use strict'
const {strict:assert}=require('node:assert')
const test=require('node:test')
const {buildCourse,trace,Match}=require('./engine.js')
const {rounds,saveOne}=require('./recorder.js')
require('./cup-seeds.js')
function play(seed,bits,spend){
 const m=new Match(seed,1)
 for(const [i,r]of m.course.entries()){
    const target=trace(r).at(-1)
    m.call(0,bits&(1<<i)?target:(target+1)%3,6000*i+19)
    if(spend.includes(i))m.toggle(0,i*6000+22)
 }
 m.advance(60000)
 return m
}
test('One correction reproduces the actual engine with the same spent boosts on all 49 courses',()=>{
 let count=0
 for(const seed of globalThis.CUP_SEEDS){
   for(const bits of [0,1,9,101,307,510,669,682,1019,1022,1023]){
     for(const spend of [[0,4,8],[1,5,9],[]]){
       const src=play(seed,bits,spend), rows=rounds(src,0)
       const copy=structuredClone(rows)
       let best
       for(let i=0;i<10;i++){
         if(bits&(1<<i))continue
         const fixed=play(seed,bits|(1<<i),spend)
         const stats=fixed.pilots[0]
         const change=saveOne(rows,i)
         assert.equal(stats.score,change.score)
         assert.equal(stats.best,change.best)
         assert.equal(stats.hits,change.hits)
         assert.equal(change.direct,fixed.history[i].calls[0].points)
         assert.equal(change.direct+change.later,stats.score-src.pilots[0].score)
         assert.deepEqual(change.gains,fixed.history.map((t,n)=>t.calls[0].points-src.history[n].calls[0].points))
         if(!best||change.score>best.score)best=change
         count++
       }
       assert.deepEqual(saveOne(rows),best??null)
       assert.deepEqual(rows,copy)
     }
   }
 }
 console.log(count,'single corrections matched complete replays')
})
test('A skipped call can become a single. An unchanged hit cannot be counted twice.',()=>{
 const m=new Match(176,1)
 m.toggle(0,11)
 m.advance(60000)
 const src=rounds(m,0)
 assert.equal(saveOne(src,0).direct,buildCourse(176)[0].cargo)
 for(const i of [-1,3.5,10,null])assert.throws(()=>saveOne(src,i))
 assert.throws(()=>saveOne(rounds(play(176,1023,[]),0),1))
})

