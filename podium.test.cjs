"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {Match,trace,ROUND,DURATION} = require("./engine.js");
const {podium,ceiling} = require("./relay.js");

function complete(seed, seats=1, misses=[], boosts=[]) {
    const game = new Match(seed,seats);
    game.course.forEach((r,i)=>{
        for(let p=0;p<seats;p++){
            if(misses[p]?.includes(i))continue;
            game.call(p,trace(r).at(-1),i*ROUND+10);
            if(boosts.includes(i))game.toggle(p,i*ROUND+20);
        }
    });
    game.advance(DURATION);
    return game;
}
test("Each course ceiling agrees with all 120 three-double placements on 120 courses",()=>{
    const limits = new Set();
    for(let seed=0;seed<120;seed++){
        let best=0;
        for(let i=0;i<8;i++)for(let j=i+1;j<9;j++)for(let k=j+1;k<10;k++){
            best=Math.max(best,complete(seed,1,[],[i,j,k]).pilots[0].score);
        }
        limits.add(best);
        assert.equal(ceiling(complete(seed).course),best);
    }
    assert(limits.size>1);
});
test("Idle seats, replays and unfinished games never enter the podium",()=>{
    const p=podium();
    p.post(new Match(1,1),true);
    p.post(complete(2),false);
    p.post(complete(3,1,[[0,1,2,3,4,5,6,7,8,9]]),true);
    assert.deepEqual(p.read(),{runs:0,entries:0,top:[]});
    const m=complete(4,2,[[],[0,1,2,3,4,5,6,7,8,9]]);
    p.post(m,true);
    p.post(m,true);
    const {runs,entries,top}=p.read();
    assert.deepEqual([runs,entries,top.length,top[0].seat],[1,1,1,1]);
});
test("A tie shares its place and the result sheet is immutable",()=>{
    const p=podium(),m=complete(8,2),copy=JSON.stringify(m);
    p.post(m,true);
    p.post(complete(9,1,[[1,2,3,4]]),true);
    const result=p.read();
    assert.deepEqual(result.top.map(s=>s.rank),[1,1,3]);
    assert.equal(JSON.stringify(m),copy);
    assert.throws(()=>{result.top[0].score=7},TypeError);
    assert.deepEqual(podium().read().top,[]);
});
test("A lower ceiling lifts the same perfect-hit raw points above a higher ceiling",()=>{
    const games=Array.from({length:180},(_,i)=>complete(i));
    games.sort((a,b)=>ceiling(b.course)-ceiling(a.course));
    const p=podium();
    p.post(games[0],true);
    p.post(games.at(-1),true);
    const [better,worse]=p.read().top;
    assert.equal(better.score,worse.score);
    assert(better.max<worse.max);
    assert.equal(better.run,2);
});
test("Only three performances survive 1,000 sessions and ordering uses exact ratios",()=>{
    const p=podium(), expected=[];
    for(let i=1;i<=1000;i++){
        const m=complete(i,2,[[i%10],[(i+3)%10]],[(i+5)%10,(i+2)%10,i%10]);
        p.post(m,true);
        for(let j=0;j<2;j++)expected.push({run:i,seat:j+1,value:m.pilots[j].score/ceiling(m.course)});
    }
    expected.sort((a,b)=>b.value-a.value);
    const {top,runs,entries}=p.read();
    assert.deepEqual([runs,entries,top.length],[1000,2000,3]);
    assert.deepEqual(top.map(({run,seat,score,max})=>({run,seat,value:score/max})),expected.slice(0,3));
});
