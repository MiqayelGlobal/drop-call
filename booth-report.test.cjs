"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {boothReport, crowdBoard, podium} = require("./relay.js");
const {Match, DURATION} = require("./engine.js");
const {join} = require("node:path");
const read = (report) => execFileSync("python", ["-B",join(__dirname,"Booth","playtest.py")],
    {input:JSON.stringify(report), encoding:"utf8",stdio:["pipe","pipe","pipe"]});
test("Empty booth has no implied people or rates", () => {
    const snapshot = boothReport(podium(),crowdBoard(),0,0);
    assert.deepEqual(snapshot, {format:"drop-call/1", runs:0, seats:0, shown:0, answered:0, hits:0, drills:0, recovered:0});
    assert.match(read(snapshot),/0 of 0 .no data./);
});
test("Only anonymous aggregate counts leave the scoreboard", () => {
    const board = crowdBoard(), flights = podium();
    const game = new Match(109876543,2);
    game.call(0,2,1);
    game.advance(DURATION);
    flights.post(game,true);
    flights.post(game,true);
    board.show(12345); board.answer(false,12500);
    board.show(13000); board.answer(true,13100);
    board.show(15000);
    const summary = boothReport(flights,board,1,1);
    assert.deepEqual(summary,{format:"drop-call/1",runs:1,seats:1,shown:3,answered:2,hits:1,drills:1,recovered:1});
    assert.match(read(summary),/2 of 3 .66.7%./);
    board.close();
    assert.deepEqual(summary,boothReport(flights,board,1,1));
    for (const bad of [{seats:true},{seats:3},{runs:-1},{answered:4},{hits:1.1},{drills:2},{recovered:2},{name:"extra"},{format:"unknown"}]) {
        assert.throws(() => read({...summary,...bad}),/Invalid booth counts/);
    }
});
