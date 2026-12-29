"use strict"
const test = require('node:test')
const assert = require('node:assert/strict')
const engine = require('./engine.js')
const ui = require('./game.js')
const cup = require('./cup-state.js')
require('./cup-seeds.js')
const deck = globalThis.CUP_SEEDS
const perfect = {score:3175,hits:10,best:10}
const tie = [perfect,perfect]

test('Keyboard space preserves native controls in both modes and never boosts another pilot',()=>{
  for (const seats of [1,2]) {
    for(const native of [true,false]){
      const event={code:'Space',target:{closest:selector=>native&&selector.includes('button')}}
      assert.equal(ui.soloBoost(event,seats),!native&&seats===1)
      assert.equal(ui.soloBoost({...event,code:'Enter'},seats),false)
    }
  }
})
test('49 perfect-play stalemates have a one-call decision, even if both know the boost policy',()=>{
  let completed=0
  for(const [offset,seed] of deck.entries()){
    const m=new engine.Match(seed,2)
    let third=false
    for(const [i,r] of m.course.entries()){
      const boost=r.cargo===250||(!third&&r.cargo===200&&i>=3)
      if(boost&&r.cargo===200)third=true
      for(const pilot of [0,1]){
        m.call(pilot,engine.trace(r).at(-1),i*6000+10)
        if(boost)m.toggle(pilot,i*6000+12)
      }
    }
    m.advance(60000)
    assert.deepEqual(m.pilots.map(p=>p.score),[3175,3175])
    const clean=cup.state({offset,history:[]},deck)
    const open=cup.finish(clean,deck,seed,tie)
    assert.equal(open.ties,1)
    const r=engine.buildCourse(open.next).at(-1)
    const dest=engine.trace(r).at(-1)
    assert.deepEqual(cup.sprintRoute(open.next),r)
    for(let pilot=0;pilot<2;pilot++)for(let pad=0;pad<3;pad++){
      const updated=cup.sprint(open,deck,open.next,pilot,pad)
      assert.equal(updated.index,1)
      assert.equal(updated.draw[0].win,pad===dest?pilot:1-pilot)
      assert.equal(updated.draw[0].sprint.target,dest)
      assert.deepEqual(updated.draw[0].results,tie,'Do not invent a higher score')
      assert.deepEqual(cup.state(JSON.parse(cup.save(updated)),deck),updated)
      assert.deepEqual(cup.undo(updated,deck),open)
      assert.throws(()=>cup.sprint(updated,deck,updated.next,0,0))
      completed++
    }
  }
  assert.equal(completed,294)
})
test('Sudden death accepts the first valid pad only for a tied pair on their next course',()=>{
  const st=cup.state({offset:3,history:[]},deck)
  const tied=cup.finish(st,deck,st.next,tie)
  assert.throws(()=>cup.sprint(st,deck,st.next,0,0))
  for(const args of [[tied.next,-1,0],[tied.next,1,3],[st.next,1,2],[tied.next,1.5,2],[tied.next,1,false]])
    assert.throws(()=>cup.sprint(tied,deck,...args))
  const row=cup.sprint(tied,deck,tied.next,1,0)
  const saved=JSON.parse(cup.save(row))
  saved.history.at(-1).sprint.pad=5
  assert.throws(()=>cup.state(saved,deck))
})
test('Pilot names are fixed aliases, and prior landings and boost outcomes persist',()=>{
  assert.deepEqual(ui.boothNames('0,4',cup.NAMES),['Comet','Orbit'])
  for(const bad of [null,'<i>,X','2,2','1,8','X,Y','3,4,5'])assert.deepEqual(ui.boothNames(bad,cup.NAMES),['Player 1','Player 2'])
  assert.equal(ui.lastDrop({target:1,calls:[{hit:true,boosted:true,points:400},{hit:false,boosted:true,pick:0}]},['Comet','Drift']),
    'Last landing · Pad 2  /  Comet +400 ×2  /  Drift miss ×2')
})
test('Tournament boost labels keep the current alias and remaining count',()=>{
  for (let first=0;first<8;first+=2){
    const names=ui.boothNames(first+','+(first+1),cup.NAMES)
    for(let seat=0;seat<2;seat++) for(let n=3;n>=0;n--){
      assert.equal(ui.boostLabel(names,seat,n),cup.NAMES[first+seat]+' double points, '+n+' left')
    }
  }
  assert.equal(ui.boostLabel(ui.boothNames(null),0,2),'Player 1 double points, 2 left')
})

