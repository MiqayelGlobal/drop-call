'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {Match,ROUND,DURATION,trace}=require('./engine.js')
const {race,rounds,compare}=require('./recorder.js')
function play(seed,boosts){
 const game=new Match(seed,2)
 for(let i=0;i<10;i++)for(let p=0;p<2;p++){
   const t=trace(game.course[i]).at(-1)
   if((i+seed+p)%11)game.call(p,(t+Number((seed+2*i+p)%5===0))%3,i*ROUND)
   if(boosts[p].includes(i))game.toggle(p,i*ROUND)
 }
 game.advance(DURATION)
 return game
}
test('race matches every turn of 64 actual dual engine replays with two sets of changes',()=>{
 for(let seed=0;seed<64;seed++){
  const game=play(seed,[[],[]])
  const data=[rounds(game,0),rounds(game,1)]
  const before=JSON.stringify(game)
  const picks=data.map((side,p)=>side.filter(d=>d.pick!==null&&(seed+d.index+p)%2).slice(p,p+3).map(d=>d.index))
  const alternate=play(seed,picks)
  const score=[0,0]
  for(const cup of [false,true]){
   const view=race(data,picks,cup)
   score.fill(0)
   assert.equal(view.turns.length,10)
   for(let i=0;i<10;i++){
    alternate.history[i].calls.forEach((call,p)=>{score[p]+=call.hit?(alternate.course[i].cargo+call.bonus)*(call.boosted?2:1):0})
    const turn=view.turns[i]
    assert.deepEqual(turn.score,score)
    assert.equal(turn.margin,score[0]-score[1])
   }
   assert.equal(view.result,compare(...alternate.pilots,cup))
   assert.equal(Math.abs(view.turns[view.biggest].change),Math.max(...view.turns.map(t=>Math.abs(t.change))))
   assert.equal(JSON.stringify(game),before)
  }
 }
})
test('ties, cup tiebreak and no valid calls are explicit',()=>{
 const empty=Array.from({length:10},(_,index)=>({index,pick:null,value:0,hit:false}))
 const data=[empty,empty]
 const flat=race(data,[[],[]],false)
 assert.equal(flat.result,0);assert.equal(flat.changes,0)
 const hit=(i,value)=>({index:i,pick:1,value,hit:true})
 const won=[[hit(0,100),hit(1,125),...empty.slice(2)],[hit(0,225),...empty.slice(1)]]
 assert.equal(race(won,[[],[]],true).result,1)
 assert.equal(race(won,[[],[]],false).result,0)
 assert.throws(()=>race(data,[[0],[]],true))
})
test('ties between leaders count as one exchange and never as two',()=>{
 const team=values=>values.map((value,index)=>({index,pick:1,hit:value>0,value}))
 const view=race([team([200,0,0,250,100,0,0,0,0,0]),team([0,200,250,0,0,0,0,0,0,0])],[[],[]],false)
 assert.equal(view.changes,2)
 assert.equal(view.biggest,2)
})
