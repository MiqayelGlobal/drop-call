"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildCourse, trace, Match, Clock, WINDOW, ROUND, DURATION } = require("./engine.js");
const answer = match => trace(match.course[match.index]).at(-1);

test("a call can cross either edge and return to its starting pad", () => {
    assert.deepEqual(trace({start: 0, wind: [-1, 1, 1, -1]}), [0, 2, 0, 1, 0]);
    assert.deepEqual(trace({start: 2, wind: [1, 1, 1]}), [2, 0, 1, 2]);
});

test("courses are repeatable, finite and have the same cargo budget", () => {
    for (let seed = 0; seed < 300; seed++) {
        const course = buildCourse(seed);
        assert.deepEqual(course, buildCourse(seed));
        assert.deepEqual(course.map(r => r.wind.length), [2,2,3,3,4,4,4,5,5,5]);
        assert.deepEqual(course.map(r => r.cargo).sort((a, b) => a-b), [100,100,100,150,150,150,200,200,250,250]);
        for (const round of course) {
            assert.ok(round.wind.every(x => x === 1 || x === -1));
            assert.ok(trace(round).every(p => [0, 1, 2].includes(p)));
        }
    }
    assert.notDeepEqual(buildCourse(0), buildCourse(1));
});

test("last choice wins before lock and neither player can change at lock", () => {
    const match = new Match(11, 2);
    const target = answer(match);
    for (const pilot of [0,1]) {
        assert.equal(match.call(pilot, (target+1)%3, 44), true);
        assert.equal(match.call(pilot, target, WINDOW - .01), true);
    }
    assert.equal(match.call(0, (target+1)%3, WINDOW), false);
    assert.equal(match.toggle(1, WINDOW), false);
    assert.equal(match.call(1, (target+1)%3, 1), false);
    assert.equal(match.phase, "reveal");
    assert.deepEqual(match.pilots.map(p => p.score), [match.course[0].cargo, match.course[0].cargo]);
    for (let tick = 0; tick < 50; tick++) match.advance(WINDOW + tick);
    assert.equal(match.history.length, 1);
    match.advance(ROUND);
    assert.equal(match.phase, "call");
    assert.ok(match.pilots.every(p => p.pick === null));
});

test("misses reset the streak and spent boosts are never refunded", () => {
    const m = new Match(23);
    for (let i = 0; i < 5; i++) {
        m.advance(i * ROUND);
        assert.equal(m.toggle(0, m.elapsed), i < 3);
        m.call(0, (answer(m) + (i === 2 ? 1 : 0)) % 3, m.elapsed);
        m.advance(i * ROUND + WINDOW);
    }
    assert.deepEqual(m.history.map(h => h.calls[0].points), [
        m.course[0].cargo*2, (m.course[1].cargo+25)*2, 0, m.course[3].cargo, m.course[4].cargo+25
    ]);
    assert.equal(m.pilots[0].boosts, 0);
    assert.equal(m.pilots[0].hits, 4);
    assert.equal(m.pilots[0].streak, 2);
});

test("boost can be disarmed before lock, and needs a call to count", () => {
    const m = new Match(1);
    m.toggle(0, 100);
    m.toggle(0, 200);
    m.call(0, answer(m), 300);
    m.advance(ROUND);
    m.toggle(0, ROUND);
    m.advance(2 * ROUND);
    assert.equal(m.pilots[0].score, m.course[0].cargo);
    assert.equal(m.pilots[0].boosts, 3);
    assert.equal(m.pilots[0].streak, 0);
    assert.equal(m.history[1].calls[0].boosted, false);
});

test("duel scores are independent, streak bonus plateaus and final second is enforced", () => {
    const m = new Match(0, 2);
    for (let i = 0; i < 10; i++) {
        m.advance(i * ROUND);
        m.call(0, answer(m), m.elapsed);
        m.call(1, (answer(m)+1)%3, m.elapsed);
    }
    m.advance(DURATION-.01);
    assert.equal(m.phase, "reveal");
    assert.equal(m.pilots[0].score, 1650 + 25 + 50 + 7 * 75);
    assert.equal(m.pilots[0].best, 10);
    assert.equal(m.pilots[1].score, 0);
    m.advance(60000);
    assert.equal(m.phase, "over");
    assert.equal(m.call(0, 2, 60000), false);
    assert.equal(m.history.length, 10);
});

test("a slow frame resolves missed rounds once, with no carried selections", () => {
    const m = new Match(34);
    m.call(0, answer(m), 1);
    m.advance(40000);
    m.advance(80000);
    assert.equal(m.history.length, 10);
    assert.equal(m.pilots[0].hits, 1);
    assert.equal(m.pilots[0].score, m.course[0].cargo);
    assert.equal(m.elapsed, DURATION);
    assert.ok(m.history.slice(1).every(h => h.calls[0].pick === null));
});

test("pause excludes time while hidden, including duplicate events", () => {
    const clock = new Clock(500);
    assert.equal(clock.read(1000), 500);
    clock.pause(1500);
    clock.pause(2500);
    assert.equal(clock.read(9000), 1000);
    clock.resume(11000);
    clock.resume(12000);
    assert.equal(clock.read(12000), 2000);
    assert.equal(clock.read(700), 2000);
});

test("bad controls and a stale replay cannot affect a new run", () => {
    assert.throws(() => new Match(1, 3), RangeError);
    const m = new Match(1);
    assert.equal(m.call(0, 3, 1), false);
    assert.equal(m.call(1, 2, 2), false);
    assert.equal(m.toggle(1, 3), false);
    m.advance(DURATION);
    assert.equal(new Match(1).history.length, 0);
});
