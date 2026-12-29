"use strict"
const test = require('node:test')
const assert = require('node:assert/strict')
const {Match, trace, ROUND, DURATION} = require('./engine.js')
const {rounds, optimal, estimate, compare, turn, acceptOrigin} = require('./recorder.js')
const fs = require('node:fs')
const vm = require('node:vm')
const env = {}
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'cup-seeds.js'),'utf8'),env)
const seeds=env.CUP_SEEDS

function simulate(seed,pattern){
  const game=new Match(seed,2)
  for(let i=0;i<10;i++){
    const target=trace(game.course[i]).at(-1)
    for(let p=0;p<2;p++){
      const choice=pattern(i,p,target)
      if(choice?.pad!=null)game.call(p,choice.pad,i*ROUND)
      if(choice?.boost)game.toggle(p,i*ROUND+5)
    }
  }
  game.advance(DURATION)
  return game
}
test('all qualified courses recover real scores and compare every legal boost schedule',()=>{
  assert.equal(seeds.length,49)
  for(const seed of seeds){
    const live=simulate(seed,(i,p,t)=>({pad:p===0?t:i===4?null:(t+i)%3,boost:p===0?i>=7:i%2===0}))
    const saved=JSON.stringify(live)
    for(let p=0;p<2;p++){
      const data=rounds(live,p)
      const original=data.filter(r=>r.boosted).map(r=>r.index)
      assert.equal(estimate(data,original),live.pilots[p].score)
      let best=-1
      for(let bits=0;bits<1024;bits++){
        const indexes=data.map(d=>d.index).filter(i=>bits&(1<<i))
        if(indexes.length>3||indexes.some(i=>data[i].pick===null))continue
        const rerun=simulate(seed,(i,q)=>p===q?{pad:data[i].pick,boost:indexes.includes(i)}:null)
        assert.equal(estimate(data,indexes),rerun.pilots[p].score)
        best=Math.max(best,rerun.pilots[p].score)
      }
      assert.equal(estimate(data,optimal(data)),best)
      if(!p)assert.equal(best,3175)
    }
    assert.equal(JSON.stringify(live),saved)
  }
})
test('avoids fabricated plays and arithmetic on incomplete results',()=>{
  assert.throws(()=>rounds(new Match(23),0))
  const idle=simulate(2,()=>null)
  assert.throws(()=>rounds(idle,7))
  const data=rounds(idle,1)
  assert.deepEqual(optimal(data),[])
  assert.equal(estimate(data,[]),0)
  for(const list of [[3],[7,7],[0,1,2,3],[10],[-1],['0']])assert.throws(()=>estimate(data,list))
  const perfect=rounds(simulate(2,(i,p,t)=>({pad:t})),1)
  for(const list of [[7,7],[0,1,2,3],[10],[-1],['0']])assert.throws(()=>estimate(perfect,list))
  assert.throws(()=>turn(data,[],0))
  assert.deepEqual(turn(perfect,[9,5],9),[5])
  assert.deepEqual(turn(perfect,[9,5],2),[9,5,2])
  assert.throws(()=>turn(perfect,[1,2,3],4))
})
test('tie decisions follow the same rules as Night Cup, free play is a points draw',()=>{
 const a={score:500,hits:3,best:2}, b={score:500,hits:2,best:2}
 assert.equal(compare(a,b,false),0)
 assert.equal(compare(a,b,true),1)
 assert.equal(compare(b,a,true),-1)
 assert.equal(compare(a,{...a,best:1},true),1)
 assert.equal(compare(b,b,true),0)
})
test('opaque file frames can reply only to local file tournaments',()=>{
 const local={protocol:'file:',origin:'file://'}
 const web={protocol:'https:',origin:'https://booth.example'}
 assert.ok(acceptOrigin(local,'null'))
 assert.ok(acceptOrigin(local,'file://'))
 assert.ok(!acceptOrigin(local,'https://other.example'))
 assert.ok(acceptOrigin(web,web.origin))
 assert.ok(!acceptOrigin(web,'null'))
 assert.ok(!acceptOrigin(web,'https://booth.example.net'))
})
