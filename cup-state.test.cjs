"use strict"
const test=require('node:test')
const a=require('node:assert/strict')
const C=require('./cup-state.js')
require('./cup-seeds.js')
const deck=globalThis.CUP_SEEDS
const fresh=offset=>C.state({offset,history:[]},deck)
const pilot=(score,hits,best)=>({score,hits,best})
const up=pilot(3175,10,10),low=pilot(0,0,0)
test('a clean bracket has four games and two sides of a semi-final',()=>{
  a.deepEqual(fresh(0).bracket.slice(0,4),[[0,1],[2,3],[4,5],[6,7]])
  a.equal(new Set(deck).size,49)
})
test('all 128 different paths, end-to-end with reload',()=>{
  const winners=new Set()
  for(let mask=0;mask<128;mask++){
    let st=fresh(mask%deck.length)
    const expected=[0,1,2,3,4,5,6,7]
    for(let i=0;i<7;i++){
      const pair=expected.splice(0,2)
      a.deepEqual(st.pair,pair)
      const who=(mask>>i)&1
      const old=st
      st=C.finish(st,deck,st.next,who?[low,up]:[up,low])
      a.deepEqual(old,C.undo(st,deck))
      expected.push(pair[who])
      a.deepEqual(st,C.state(JSON.parse(C.save(st)),deck))
    }
    a.equal(st.champion,expected[0])
    a.throws(()=>C.finish(st,deck,st.next,[low,up]))
    winners.add(st.champion)
  }
  a.equal(winners.size,8)
})
test('ties keep the players and rotate through every course before reuse',()=>{
  let v=fresh(21)
  const seen=new Set()
  for(const seed of deck){
    a(!seen.has(v.next),String(seed))
    seen.add(v.next)
    v=C.finish(v,deck,v.next,[up,up])
    a.deepEqual(v.pair,[0,1])
  }
  a.equal(v.next,deck[21])
  v=C.finish(v,deck,v.next,[pilot(450,3,2),pilot(450,2,2)])
  a.equal(v.draw[0].win,0)
  v=C.finish(v,deck,v.next,[pilot(400,2,1),pilot(400,2,2)])
  a.equal(v.draw[1].win,1)
})
test('reject malformed scores, duplicates and stale results',()=>{
  for(const bad of [null,{},pilot(127,1,1),pilot(3400,10,10),pilot(0,3,2),pilot(3000,10,1)]){
    a.throws(()=>C.finish(fresh(0),deck,deck[0],[up,bad]))
  }
  a.throws(()=>C.state({offset:49,history:[]},deck))
  const s=C.finish(fresh(2),deck,deck[2],[up,low])
  a.throws(()=>C.finish(s,deck,deck[2],[up,low]))
  a.throws(()=>C.state({offset:2,history:[{code:deck[1],results:[low,up]}]},deck))
  a(!C.save(C.finish(s,deck,s.next,[{name:'Private',...up},low])).includes('Private'))
})
