'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {Match,DURATION,ROUND}=require('./engine.js')
const {rounds,replies}=require('./recorder.js')
test('Each legal counterplay agrees with replaying the original engine, including cup ties',()=>{
  let count=0
  for(let seed=0;seed<20;seed++){
    const moves=[[],[]]
    for(let i=0;i<10;i++)for(let p=0;p<2;p++)moves[p].push(seed===0||seed>1&&(i+seed+p)%7===0?null:(seed+i*p+2*i)%3)
    const match=(mine,theirs)=>{
      const g=new Match(seed,2)
      for(let i=0;i<10;i++)for(let p=0;p<2;p++)if(moves[p][i]!=null){
        g.call(p,moves[p][i],ROUND*i)
        if((p?theirs:mine).includes(i))g.toggle(p,ROUND*i)
      }
      g.advance(DURATION)
      return g
    }
    const g=match([],[]),x=rounds(g,0),y=rounds(g,1)
    const mine=x.filter(d=>d.pick!=null).slice(1,4).map(d=>d.index)
    const totals=[{win:0,tie:0,loss:0},{win:0,tie:0,loss:0}]
    let peak=-1
    for(let mask=0;mask<1024;mask++){
      const them=Array.from({length:10},(_,i)=>i).filter(i=>mask&(1<<i))
      if(them.length>3||them.some(i=>moves[1][i]==null))continue
      count++
      const [us,other]=match(mine,them).pilots
      peak=Math.max(peak,other.score)
      for(const cup of [0,1]){
        const d=us.score-other.score||(cup&&(us.hits-other.hits||us.best-other.best))
        totals[cup][d>0?'win':d<0?'loss':'tie']++
      }
    }
    for(const cup of [0,1]){
      const got=replies(x,y,mine,!!cup)
      assert.deepEqual(got.count,totals[cup])
      assert.equal(match(mine,got.best).pilots[1].score,peak)
    }
  }
  console.log(count,'independent reply replays')
})
