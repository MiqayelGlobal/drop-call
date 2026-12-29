"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {parseSeed, Match, trace, ROUND, DURATION} = require("./engine.js");
const {cupBridge} = require("./game.js");

function frame(local = true) {
    const sent = [];
    const parent = {postMessage(payload, origin) { sent.push({payload, origin}); }};
    const location = local ? {protocol:"file:", origin:"null"} : {protocol:"https:", origin:"https://booth.example"};
    return {self:{}, parent, location, sent};
}

test("course links accept a decimal uint32 and preserve zero", () => {
    for (const s of ["0", "00123", "19999", "4294967295"]) assert.equal(parseSeed(s), Number(s));
    for (const s of [null, "", "-1", "4.2", "0x10", "4294967296", "1e3", " 2", "3/4", "00000000000"]) {
        assert.equal(parseSeed(s), null);
    }
});

test("a completed local cup posts exactly one numeric result and nothing else", () => {
    const host = frame();
    const bridge = cupBridge(host, true, 777);
    const m = new Match(777,2);
    const correct = trace(m.course[0]).at(-1);
    m.call(0,correct,0);
    m.toggle(0,1);
    m.call(1,(correct+1)%3,2);
    assert.equal(bridge.finish(m), false);
    m.advance(ROUND);
    assert.equal(bridge.finish(m), false);
    m.advance(DURATION - 1);
    assert.equal(bridge.finish(m), false);
    assert.equal(host.sent.length, 0);
    m.advance(DURATION);
    assert.equal(bridge.finish(m), true);
    assert.equal(bridge.finish(m), false);
    assert.deepEqual(host.sent, [{payload:{
        type:"drop-call:finish",seed:777,
        results:[{score:m.course[0].cargo*2,hits:1,best:1}, {score:0,hits:0,best:0}]
    },origin:"*"}]);
});

test("standalone games, unframed games and unrelated courses never post scores", () => {
    const m = new Match(7,2);
    const solo = new Match(7);
    m.advance(DURATION);
    solo.advance(DURATION);
    const host = frame(false);
    assert.equal(cupBridge(host,false,7).finish(m),false);
    assert.equal(cupBridge(host,false,7).leave(),false);
    assert.equal(cupBridge(host,true,8).finish(m),false);
    assert.equal(cupBridge(host,true,7).finish(solo),false);
    host.self = host.parent;
    assert.equal(cupBridge(host,true,7).finish(m),false);
    assert.equal(cupBridge(host,true,7).leave(),false);
    assert.equal(host.sent.length,0);
});

test("equal scores stay tied and a served frame targets its own origin", () => {
    const host = frame(false);
    const m = new Match(0,2);
    const bridge = cupBridge(host,true,0);
    assert.ok(bridge.leave());
    assert.deepEqual(host.sent[0],{payload:{type:"drop-call:leave",seed:0},origin:host.location.origin});
    m.advance(DURATION);
    assert.ok(bridge.finish(m));
    assert.equal(host.sent[1].origin,host.location.origin);
    assert.deepEqual(host.sent[1].payload.results,[{score:0,hits:0,best:0},{score:0,hits:0,best:0}]);
});

test("all fixed DOM targets exist and the six core assets are local", () => {
    const load = file => readFileSync(join(__dirname, file), "utf8");
    const html = load("index.html");
    const css = load("style.css");
    const js = load("game.js");
    for (const [, id] of js.matchAll(/(?:\$|show)\("([\w-]+)"/g)) {
        assert.ok(html.includes('id="' + id + '"'), "Missing HTML target " + id);
    }
    for (const file of ["engine.js", "style.css", "game.js", "jet.svg", "scenery.svg"]) {
        assert.ok(load(file).length > 0);
        assert.ok((html + css).includes(file));
    }
    assert.doesNotMatch(html + css, /(?:src|href)=["']https?:|url\(https?:/i);
    assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|document\.cookie/);
});
