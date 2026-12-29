"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {Match,trace,ROUND,DURATION} = require("./engine.js");
const {pickChallenge,challengeLine,relayEnabled,countdown,canTeach} = require("./relay.js");
require("./cup-seeds.js");

// H = hit, M = miss, - = no call. Lowercase spends a boost.
function play(seed, scripts) {
    const m = new Match(seed, scripts.length);
    for (let i = 0; i < 10; ++i) {
        const at = i*ROUND+1, correct = trace(m.course[i]).at(-1);
        scripts.forEach((s,p) => {
            const c = s[i];
            if (!c || c === "-") return;
            if (c === c.toLowerCase()) assert.equal(m.toggle(p, at), true);
            assert.equal(m.call(p, c.toUpperCase() === "H" ? correct : (correct+1)%3, at), true);
        });
    }
    m.advance(DURATION);
    return m;
}

test("only a completed casual run can offer a crowd call", () => {
    assert.equal(relayEnabled(false, null), true);
    assert.equal(relayEnabled(true, null), false);
    for (const code of [0, 19, 4294967295]) {
        assert.equal(relayEnabled(false, code), false);
        assert.equal(relayEnabled(true, code), false);
    }
    assert.equal(pickChallenge(new Match(45,2)), null);
    assert.deepEqual(challengeLine(new Match(45,2)), []);
    for (const run of [["----------"],["HHHHHHHHHH"],["HHHHHHHHHH","----------"],["HHHHHHHHHH","HHHHHHHHHH"]]) {
        assert.equal(pickChallenge(play(42,run)), null);
        assert.deepEqual(challengeLine(play(42,run)), []);
    }
});

test("a missed double can reverse a duel with a later streak bonus", () => {
    const m = play(21, ["HHHmHHHHHH","HHHHHHHHHH"]);
    const before = JSON.stringify(m);
    const c = pickChallenge(m);
    assert.equal(c.player,0);
    assert.equal(c.index,3);
    assert.ok(c.current < c.opponent && c.projected > c.opponent);
    assert.equal(c.direct, (m.course[3].cargo + 75) * 2);
    assert.deepEqual(c.gains.slice(4,7), [75,50,25]);
    assert.equal(c.later,150);
    assert.equal(c.projected,c.current+c.direct+c.later);
    assert.equal(JSON.stringify(m),before);
    assert.ok(Object.isFrozen(c) && Object.isFrozen(c.gains) && Object.isFrozen(c.route.wind));
    assert.notEqual(c.route, m.course[3]);
});

test("a skipped call becomes a single, and a drawn duel uses a stable choice", () => {
    const m = play(92, ["HHHHHHHHH-","HHHHHHHHH-"]);
    const c = pickChallenge(m);
    assert.equal(c.player,0);
    assert.equal(c.pick,null);
    assert.equal(c.direct,m.course[9].cargo+75);
    assert.equal(c.current,c.opponent);
    assert.equal(c.later,0);
    assert.equal(pickChallenge(play(92,["HHHHHHHHH-"])).opponent,null);
    assert.deepEqual(challengeLine(m),[c]);
    const tie = play(92,["MMMMMMMMMM","MMMMMMMMMM"]);
    assert.ok(challengeLine(tie).every(v => v.player === 0));
});

test("never ask a winning player to rescue their opponent or project a fake win", () => {
    const m = play(1, ["mMMMMMMMMM","MHHHHHHHHH"]);
    const c = pickChallenge(m);
    assert.equal(c.player,0);
    assert.ok(c.projected < c.opponent);
    assert.equal(pickChallenge(play(4,["HHHHHHHHHH","hhhHHHHHHM"])),null);
});

test("independent engine replays match 4,900 crowd calls including every later point", () => {
    let trials = 0, wins = 0, ties = 0, losses = 0;
    for (const seed of CUP_SEEDS) {
        for (let miss = 0; miss < 10; miss++) {
            for (let rival = 0; rival < 10; rival++) {
                const scripts = [miss,rival].map((drop,p) => Array.from({length:10}, (_,i) =>
                    i === drop ? ((drop+p)%3===0 ? "-" : (drop+p)%3===1 ? "m" : "M") :
                    (i+p)%5===0 ? "h" : "H").join(""));
                const m = play(seed,scripts);
                const c = pickChallenge(m);
                assert.ok(c && c.current <= c.opponent);
                const i = c.index, p = c.player;
                assert.equal(i,p===0?miss:rival);
                assert.deepEqual(c.route,m.course[i]);
                const backup = scripts[p];
                scripts[p] = backup.slice(0,i)+(backup[i]==="m"?"h":"H")+backup.slice(i+1);
                const fixed = play(seed,scripts);
                assert.equal(c.current,m.pilots[p].score);
                assert.equal(c.projected,fixed.pilots[p].score);
                assert.equal(c.opponent,fixed.pilots[1-p].score);
                const diff = fixed.history.map((row,k)=>row.calls[p].points-m.history[k].calls[p].points);
                assert.deepEqual(c.gains,diff);
                assert.equal(diff[i],c.direct);
                assert.equal(c.later,diff.slice(i+1).reduce((a,b)=>a+b,0));
                if(c.projected>c.opponent) wins++;
                else if(c.projected===c.opponent) ties++;
                else losses++;
                trials++;
            }
        }
    }
    assert.equal(trials,4900);
    assert.ok(wins && losses && ties);
    console.log("One-miss decisions", {trials,wins,ties,losses});
});

test("every queued landing ranks by its independent correction, with no duplicate clues", () => {
    let distinct = 0, repeated = 0;
    // The tournament deck excludes duplicate clues. Casual courses can repeat them.
    for (const seed of [...CUP_SEEDS,...Array.from({length:100},(_,i) => i+1)]) {
        for (const script of ["HH-MHHmHhM","MMMMMMMMMM","mMMMH---hH"]) {
            const m = play(seed,[script]);
            const c = pickChallenge(m);
            const all = [...script].flatMap((v,i) => /h/i.test(v) ? [] : [{
                index:i, points:play(seed,[script.slice(0,i)+(v==="m"?"h":"H")+script.slice(i+1)]).pilots[0].score
            }]).sort((x,y)=>y.points-x.points || x.index-y.index);
            assert.equal(c.index,all[0].index);
            assert.equal(c.projected,all[0].points);
            const seen = new Set();
            const expected = all.filter(({index}) => {
                const route = m.course[index];
                const clue = JSON.stringify([route.start, route.wind]);
                if (seen.has(clue)) {
                    repeated++;
                    return false;
                }
                seen.add(clue);
                return true;
            });
            const before = JSON.stringify(m);
            const line = challengeLine(m);
            assert.equal(JSON.stringify(m),before);
            assert.deepEqual(line[0], c);
            assert.deepEqual(line.map(x => ({index:x.index, points:x.projected})),expected);
            assert.ok(line.every(x => Object.isFrozen(x) && Object.isFrozen(x.route.wind) &&
                Object.isFrozen(x.gains) && x.current === m.pilots[0].score));
            distinct += line.length;
        }
    }
    assert.ok(repeated > 0);
    console.log("Distinct ranked crowd clues", {distinct,repeated});
});

test("booth countdown is absolute, cancellable and ignores callbacks from a previous run", () => {
    let now=300, count=0, tick, ms;
    const device={performance:{now:()=>now}, setTimeout(f,delay){tick=f; ms=delay; return 1;}, clearTimeout(){tick=null;}};
    const seen=[];
    const timer=countdown(device,x=>seen.push(x),()=>count++);
    assert.equal(timer.running,false);
    timer.start();
    assert.equal(seen.at(-1),20);
    assert.equal(ms,1000);
    assert.equal(timer.running,true);
    now+=5234;
    tick();
    assert.equal(seen.at(-1),15);
    assert.equal(ms,766);
    const stale=tick;
    timer.stop();
    assert.equal(timer.running,false);
    assert.equal(tick,null);
    now+=30000;
    timer.start();
    const fresh=tick;
    stale();
    assert.equal(count,0);
    assert.equal(tick,fresh);
    now+=19999;
    tick();
    assert.equal(seen.at(-1),1);
    assert.equal(count,0);
    now+=10;
    tick();
    assert.equal(count,1);
    assert.equal(timer.running,false);
    fresh();
    assert.equal(count,1);
});

test("a booth lesson needs an idle focused practice screen and never reveals a real challenge", () => {
    const gate = {booth:true, screen:"home", visible:true, focused:true, solved:false,
        modal:false, reduced:false, practicing:false, challenge:false};
    assert.equal(canTeach(gate),true);
    for (const key of Object.keys(gate)) {
        if (key === "screen") {
            for (const screen of ["race","result"]) assert.equal(canTeach({...gate,screen}),false);
        } else assert.equal(canTeach({...gate,[key]:!gate[key]}),false,key);
    }
});

test("crowd calls use only local assets and transient state", () => {
    const read=f=>fs.readFileSync(path.join(__dirname,f),"utf8");
    const src=read("relay.js"), html=read("index.html");
    for (const file of ["relay.css","relay.js"]) {
        assert.ok(html.includes(file));
        assert.ok(read(file).length>100);
    }
    assert.doesNotMatch(src,/localStorage|sessionStorage|indexedDB|fetch\(|sendBeacon|postMessage/);
    assert.doesNotMatch(read("relay.css"),/https?:|@import/);
    assert.ok(html.indexOf("recorder.js")<html.indexOf("relay.js") && html.indexOf("relay.js")<html.indexOf("game.js"));
});
