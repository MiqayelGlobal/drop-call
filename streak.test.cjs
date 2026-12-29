"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {crowdBoard} = require("./relay.js");

test("A fresh board has no guessed response time or prior booth data", () => {
    const board = crowdBoard();
    board.show(123);
    board.answer(true, 123);
    assert.equal(board.read().averageMs, 0);
    assert.deepEqual(crowdBoard().read(), {
        shown:0, answered:0, hits:0, streak:0, best:0, averageMs:null
    });
});

test("Only the first pad after a handoff counts", () => {
    const board = crowdBoard();
    board.answer(true, 0);
    board.show(100);
    board.answer(false, 315);
    board.answer(true, 510);
    assert.deepEqual(board.read(), {
        shown:1, answered:1, hits:0, streak:0, best:0, averageMs:215
    });
});

test("Skipping a challenge leaves the streak intact and excludes the wait", () => {
    const board = crowdBoard();
    board.show(0);
    board.answer(true, 1100);
    board.show(2000);
    board.close();
    board.answer(false, 13000);
    board.show(36000);
    board.answer(true, 39900);
    assert.deepEqual(board.read(), {
        shown:3, answered:2, hits:2, streak:2, best:2, averageMs:2500
    });
});

test("The booth keeps its record through misses and celebrates the next new best", () => {
    const board = crowdBoard();
    const snapshots = [true,true,false,true,true,true].map((hit,i) => {
        board.show(100*i);
        board.answer(hit,100*i+99);
        return board.read();
    });
    assert.deepEqual(snapshots.map(s => s.best),[1,2,2,2,2,3]);
    assert.deepEqual(snapshots.map(s => s.streak),[1,2,0,1,2,3]);
    assert.equal(snapshots.at(-1).hits,5);
});

test("The host sees total time to answer including unattended time, only once per call", () => {
    const board = crowdBoard();
    board.show(0);
    board.show(65000);
    board.answer(true, 90999);
    board.answer(false, 91000);
    assert.equal(board.read().shown,1);
    assert.equal(board.read().averageMs,90999);
});

test("Every sequence of eight hit, miss and skip decisions matches an independent count", () => {
    for(let n=0;n<3**8;n++) {
        const board = crowdBoard();
        const sequence = n.toString(3).padStart(8,"0");
        const answered = sequence.replaceAll("0","");
        const streaks = answered.split("1").map(run => run.length);
        [...sequence].forEach((v,i) => {
            board.show(i*10);
            if(v==="0") board.close();
            else board.answer(v==="2", i*10+7);
        });
        assert.deepEqual(board.read(), {
            shown:8, answered:answered.length, hits:answered.replaceAll("1","").length,
            streak:streaks.at(-1), best:Math.max(...streaks), averageMs:answered ? 7 : null
        });
    }
});
