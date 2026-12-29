"use strict"
const test=require('node:test')
const assert=require('node:assert/strict')
const {Match,trace,ROUND,DURATION}=require('./engine.js')
const {rounds,comeback}=require('./recorder.js')

function play(seed,calls,boosts){
  const g=new Match(seed,2)
  for(let i=0;i<10;i++)for(let p=0;p<2;p++){
    if(calls[p][i]!==null)g.call(p,calls[p][i],i*ROUND)
    if(boosts[p].includes(i))g.toggle(p,i*ROUND)
  }
  g.advance(DURATION)
  return g
}
test('three moves, a tie at the ceiling, an empty pilot and a tiebreak',()=>{
  const g=new Match(9,2), answers=g.course.map(c=>trace(c).at(-1))
  const game=play(9,[answers,[]],[[],[]])
  const data=rounds(game,0), pilot=game.pilots[0]
  const max=pilot.score+data.map(d=>d.value).sort((a,b)=>b-a).slice(0,3).reduce((s,n)=>s+n)
  const enemy={score:max,hits:9,best:6}
  const snapshot=JSON.stringify(game)
  assert.equal(comeback(data,enemy,false).win,false)
  assert.equal(comeback(data,enemy,false).score,max)
  const cup=comeback(data,enemy,true)
  assert.equal(cup.win,true)
  assert.equal(cup.moves.length,3)
  assert.equal(cup.score,max)
  assert.equal(cup.moves.every(m=>m.from===null),true)
  assert.equal(comeback(data,{...enemy,score:0},false).moves.length,0)
  const passes=comeback(rounds(game,1),pilot,true)
  assert.equal(passes.win,false)
  assert.equal(passes.moves.length,0)
  assert.equal(passes.score,0)
  assert.equal(JSON.stringify(game),snapshot)
})
test('a lost double pays back its full value and an equal-value exchange buys nothing',()=>{
  const g=new Match(17,2), calls=g.course.map(c=>trace(c).at(-1))
  calls[1]=(calls[1]+1)%3
  const game=play(17,[calls,[]],[[0,1,2],[]])
  const pilot=game.pilots[0], input=rounds(game,0)
  const rival={...pilot,score:pilot.score+50}
  const result=comeback(input,rival,false)
  assert.equal(result.moves.length,1)
  assert.equal(result.moves[0].from,1)
  assert.equal(result.moves[0].gain,input[result.moves[0].to].value)
  assert.equal(result.win,true)
  const peak=comeback(input,{...pilot,score:5000},false)
  assert.equal(peak.moves.every(m=>m.gain>0),true)
})
test('minimum legal changes checked by playing every legal boost schedule again',t=>{
  let count=0,trials=0
  const outcomes=new Set()
  for(let seed=0;seed<64;seed++){
    const g=new Match(seed,2)
    const picks=[0,1].map(p=>g.course.map((c,i)=>{
      const target=trace(c).at(-1)
      if((seed+p+i)%17===0)return null
      return (target+Number(((i+3)*(p+2)+seed)%7===0))%3
    }))
    const boosts=[0,1].map(p=>[0,1,2].map(i=>(i*3+seed+2*p)%10).slice(0,(seed+p)%4))
    const match=play(seed,picks,boosts),original=JSON.stringify(match)
    for(const p of [0,1]){
      const data=rounds(match,p),opponent=match.pilots[1-p]
      const used=data.filter(d=>d.boosted).map(d=>d.index)
      const schedules=[]
      for(let mask=0;mask<1024;mask++){
        const plan=data.filter(d=>(1<<d.index)&mask)
        if(plan.length>3||plan.some(d=>d.pick===null))continue
        const placed=plan.map(d=>d.index)
        const n=placed.filter(i=>!used.includes(i)).length
        const lost=used.filter(i=>!placed.includes(i)).length
        const fresh=boosts.slice()
        fresh[p]=placed
        const rerun=play(seed,picks,fresh)
        const mine=rerun.pilots[p]
        schedules.push({cost:Math.max(n,lost),score:mine.score,edge:mine.score-opponent.score,extra:mine.hits-opponent.hits||mine.best-opponent.best})
        trials++
      }
      for(const cup of [false,true]){
        const actual=comeback(data,opponent,cup)
        const winners=schedules.filter(s=>(s.edge||(cup?s.extra:0))>0)
        const best=(winners.length?winners:schedules).sort((a,b)=>winners.length?a.cost-b.cost||b.score-a.score:b.score-a.score||a.cost-b.cost)[0]
        assert.deepEqual([actual.win,actual.moves.length,actual.score],[winners.length>0,best.cost,best.score])
        const active=new Set(used)
        let earned=match.pilots[p].score
        for(const m of actual.moves){
          if(m.from!==null)assert(active.delete(m.from))
          assert(!active.has(m.to))
          active.add(m.to)
          assert(active.size<=3&&data[m.to].hit)
          assert.equal(m.gain,data[m.to].value-(m.from===null?0:data[m.from].value))
          earned+=m.gain
        }
        assert.deepEqual([...active].sort(),actual.boosts.slice().sort())
        assert.equal(earned,actual.score)
        outcomes.add(actual.win?actual.moves.length:'out')
        count++
      }
    }
    assert.equal(JSON.stringify(match),original)
  }
  assert.deepEqual([...outcomes].sort(),[0,1,2,3,'out'])
  t.diagnostic(count+' comparisons with '+trials+' fresh engine runs')
})
