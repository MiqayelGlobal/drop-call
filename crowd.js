(function (root) {
  "use strict";
  // frontier[h] is the most that exactly h successful calls can add.
  // A miss that spends a double is dominated by a miss that saves it.
  function frontier(cargo, streak, boosts) {
    const memo = new Map();
    function solve(i, run, left) {
      if (i === cargo.length) return [0];
      const key = [i, run, left].join("/");
      if (memo.has(key)) return memo.get(key);
      const best = solve(i + 1, 0, left).slice();
      best.push(-Infinity);
      for (let use = 0; use <= Math.min(1, left); use++) {
        const award = (cargo[i] + run * 25) * (1 + use);
        solve(i + 1, Math.min(3, run + 1), left - use).forEach((tail, h) => {
          best[h + 1] = Math.max(best[h + 1], award + tail);
        });
      }
      memo.set(key, best);
      return best;
    }
    return solve(0, Math.min(3, streak), boosts);
  }

  function snapshot(stage, match) {
    if (!match) return {stage:"waiting", done:0, players:[]};
    const done = match.history.length;
    const cargo = match.course.slice(done).map(d => d.cargo);
    const players = match.pilots.map(({score, streak, boosts}, i) => {
      const possible = frontier(cargo, streak, boosts);
      const rival = match.pilots[1-i];
      return {score, max:score + possible.at(-1),
        need:rival ? possible.findIndex(extra => score + extra > rival.score) : null};
    });
    return {stage, done, players};
  }

  function verdict({players, done}) {
    if (!players.length) return ["Ready for takeoff", "Start a run on the game screen. Keep both windows visible."];
    const [a,b] = players;
    if (!b) return [done === 10 ? "Solo finish" : "Solo run", "Best possible assumes perfect calls and optimal doubles."];
    if (a.score === b.score) return [done === 10 ? "Dead heat" : "Level scores", done === 10 ? "Ten calls each. Nothing between them." : "The next landing could break the tie."];
    const [lead, chase, first, second] = a.score > b.score ? [a,b,1,2] : [b,a,2,1];
    if (done === 10) return ["P" + first + " wins", (lead.score-chase.score) + " points clear."];
    if (chase.max < lead.score) return ["P" + first + " clinched it", "Even a perfect finish leaves P" + second + " at least " + (lead.score-chase.max) + " short."];
    if (chase.max === lead.score) return ["A tie is still possible", "P" + second + " needs the maximum and P" + first + " must score no more."];
    return ["P" + second + " can still win", "At least " + chase.need + " more hit" + (chase.need === 1 ? "" : "s") + " with optimal timing and doubles, if P" + first + " scores no more."];
  }

  function connect(nav) {
    if (!/^https?:$/.test(location.protocol) || !root.BroadcastChannel || !root.crypto?.randomUUID) return null;
    let channel;
    const id = crypto.randomUUID();
    try { channel = new BroadcastChannel("drop-call/" + id); } catch { return null; }
    const link = document.createElement("a");
    link.href = "crowd.html#" + id;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Live board ↗";
    link.style.cssText = "color:#91edff;font-weight:700;text-decoration:none;font-size:14px;display:flex;align-items:center;min-height:42px";
    nav.style.flexWrap = "wrap";
    nav.style.columnGap = "12px";
    nav.style.rowGap = "0";
    nav.append(link);
    let last = snapshot("waiting");
    let listening = false;
    const send = () => { if (listening) channel.postMessage(last); };
    channel.onmessage = event => {
      if (event.data !== "watch") return;
      listening = true;
      send();
    };
    setInterval(send, 2000);
    addEventListener("pagehide", () => { if (listening) channel.postMessage({stage:"gone"}); });
    return (stage, match) => { last = snapshot(stage, match); send(); };
  }
  const api = {frontier, snapshot, verdict, connect};
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CrowdScreen = api;
})(globalThis);
