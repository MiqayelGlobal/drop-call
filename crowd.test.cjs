const test = require("node:test");
const assert = require("node:assert/strict");
const {Match, trace, ROUND, WINDOW} = require("./engine.js");
const {frontier, snapshot, verdict} = require("./crowd.js");

test("a streak resets across a miss and doubles can wait for the last award", () => {
  assert.deepEqual(frontier([100,250], 0, 1), [0,500,650]);
  assert.deepEqual(frontier([200,100,250], 8, 0), [0,275,525,775]);
  assert.deepEqual(frontier([], 5, 1), [0]);
});

test("exact final boundary separates a win, tie and clinch in either direction", () => {
  for (const reverse of [false, true]) {
    const leader = {score:600,max:1100};
    const other = {score:100,max:600,need:-1};
    const players = reverse ? [other,leader] : [leader,other];
    const call = () => verdict({players,done:9})[0];
    assert.equal(call(),"A tie is still possible");
    leader.score += 25;
    assert.equal(call(), (reverse ? "P2" : "P1") + " clinched it");
    leader.score -= 50;
    other.need = 1;
    assert.equal(call(), (reverse ? "P1" : "P2") + " can still win");
  }
});

test("no seed, routes, doubles in use or live choices leave the game", () => {
  const m = new Match(10407,2);
  const initial = snapshot("playing",m);
  m.call(0,0,20);
  m.toggle(0,30);
  assert.deepEqual(snapshot("playing",m),initial);
  assert.deepEqual(Object.keys(initial).sort(),["done","players","stage"]);
  assert.deepEqual(Object.keys(initial.players[0]).sort(),["max","need","score"]);
});

test("a spent double on a miss changes the reachable score at lock", () => {
  const m = new Match(10407,2);
  const target = trace(m.course[0]).at(-1);
  m.call(0,(target+1)%3,2);
  m.toggle(0,3);
  m.advance(WINDOW);
  const state = snapshot("paused",m);
  assert.equal(state.done,1);
  assert.equal(state.players[0].score,0);
  assert.ok(state.players[0].max < state.players[1].max);
  assert.equal(state.players[0].max,frontier(m.course.slice(1).map(d=>d.cargo),0,2).at(-1));
});

test("a guaranteed lead never reopens and the final board equals engine scores", () => {
  const m = new Match(10407,2);
  let locked = false;
  for (let i=0; i<10; i++) {
    m.call(0,trace(m.course[i]).at(-1),i*ROUND);
    m.toggle(0,i*ROUND);
    m.advance(i*ROUND+WINDOW);
    const state = snapshot("playing",m);
    const [title] = verdict(state);
    if (i<9 && locked) assert.equal(title,"P1 clinched it");
    if (title==="P1 clinched it") locked = true;
    if (i===9) {
      assert.equal(title,"P1 wins");
      assert.deepEqual(state.players.map(p=>p.max),m.pilots.map(p=>p.score));
    }
  }
  assert.ok(locked);
});

test("waiting, solo, and a tied duel have separate states", () => {
  assert.equal(verdict(snapshot("waiting"))[0],"Ready for takeoff");
  for (const size of [1,2]) {
    const m = new Match(0,size);
    m.advance(60000);
    assert.equal(verdict(snapshot("final",m))[0],size===1?"Solo finish":"Dead heat");
  }
});
