(function (root, factory) {
    "use strict";
    if (typeof module === "object" && module.exports) module.exports = factory(require("./recorder.js"));
    else root.CrowdCall = factory(root.FlightRecorder);
})(globalThis, function (recorder) {
    "use strict";

    // A future tournament opponent and a fixed-course player must never see a spoiler.
    function relayEnabled(cup, fixed) {
        return !cup && fixed === null;
    }

    // Start from a closed score sheet. Someone who made no calls has no play to revisit.
    function challengeLine(game) {
        if (!game || game.phase !== "over") return [];
        const candidates = [];
        for (const [player, pilot] of game.pilots.entries()) {
            const current = pilot.score;
            const opponent = game.pilots[1-player]?.score ?? null;
            if (opponent !== null && current > opponent) continue;
            const history = recorder.rounds(game,player);
            if (!history.some(c => c.pick !== null)) continue;
            for (const {index, hit, pick, boosted} of history) {
                if (hit) continue;
                const {gains, direct, later, score: projected} = recorder.saveOne(history,index);
                const source = game.course[index];
                const route = Object.freeze({...source, wind:Object.freeze([...source.wind])});
                candidates.push(Object.freeze({index,player,route,pick,boosted,current,projected,opponent,
                    direct,later,gains:Object.freeze(gains)}));
            }
        }
        // A tie or a repeated wind pattern can produce the same visible question twice.
        const seen = new Set();
        return candidates.sort((a,b) => (b.projected-b.current) - (a.projected-a.current) ||
            a.index-b.index || a.player-b.player).filter(({route}) => {
            const clue = [route.start,...route.wind].join(",");
            if (seen.has(clue)) return false;
            seen.add(clue);
            return true;
        });
    }

    function pickChallenge(game) {
        return challengeLine(game)[0] ?? null;
    }

    function canTeach({booth,screen,visible,focused,solved,modal,reduced,practicing,challenge}) {
        return !!booth && screen === "home" && visible && focused &&
            !solved && !modal && !reduced && !practicing && !challenge;
    }

    // Use one timer per results screen. Late callbacks cannot advance a different match.
    function countdown(device, onTick, onNext) {
        let task = null, generation = 0;
        function stop() {
            generation++;
            if (task !== null) device.clearTimeout(task);
            task = null;
        }
        function start() {
            stop();
            const scope = generation;
            const deadline = device.performance.now() + 20000;
            function tick() {
                if (generation !== scope) return;
                const left = deadline - device.performance.now();
                if (left <= 0) {
                    stop();
                    onNext();
                    return;
                }
                const seconds = Math.ceil(left / 1000);
                task = device.setTimeout(tick, left - (seconds-1)*1000);
                onTick(seconds);
            }
            tick();
        }
        return {start, stop, get running() { return task !== null; }};
    }
    // One open handoff per booth. Retain counters only, never individual answers.
    function crowdBoard() {
        let start = null, shown = 0, answered = 0, hits = 0;
        let streak = 0, best = 0, totalMs = 0;
        return {
            get pending() { return start !== null; },
            show(now) {
                if (start !== null) return;
                start = now;
                shown++;
            },
            close() { start = null; },
            answer(hit, now) {
                if (start === null) return;
                totalMs += now - start;
                start = null;
                answered++;
                if (hit) hits++;
                streak = hit ? streak+1 : 0;
                best = Math.max(best, streak);
            },
            read() {
                return {shown, answered, hits, streak, best, averageMs:answered ? totalMs / answered : null};
            }
        };
    }
    // Compare each pilot with ten hits and the best three doubles on that course.
    // Earlier misses cannot raise a later streak or increase a cargo award.
    function ceiling(course) {
        const awards = course.map((round,i) => round.cargo + 25 * Math.min(i,3));
        return awards.sort((a,b) => b-a).reduce((sum,n,i) => sum+n*(i<3 ? 2 : 1),0);
    }

    function podium() {
        const recorded = new WeakSet();
        let runs = 0, entries = 0;
        const top = [];
        const byRate = (a,b) => b.score*a.max-a.score*b.max;
        return {
            post(game, fresh) {
                if (!fresh || game.phase !== "over" || recorded.has(game)) return;
                recorded.add(game);
                const max = ceiling(game.course);
                let active = false;
                for (const [i,p] of game.pilots.entries()) {
                    if (!game.history.some(h => h.calls[i].pick !== null)) continue;
                    if (!active) runs++;
                    active = true;
                    top.push({run:runs, seat:i+1, score:p.score, max});
                    entries++;
                }
                top.sort(byRate);
                top.splice(3);
            },
            read() {
                let rank = 1;
                const list = top.map((row,i) => {
                    if (i && byRate(row,top[i-1])) rank=i+1;
                    return Object.freeze({...row,rank});
                });
                return {runs,entries,top:list};
            }
        };
    }
    function shiftDrill(route, offset) {
        if (offset !== 1 && offset !== 2) throw new RangeError("Choose a different pad");
        return Object.freeze({start:(route.start + offset) % 3, wind:Object.freeze([...route.wind])});
    }
    // Allowlist only counts. Scores, seeds, times and individual calls stay out.
    function boothReport(flights, crowd, drills, recovered) {
        const {runs, entries} = flights.read();
        const {shown, answered, hits} = crowd.read();
        return {format:"drop-call/1", runs, seats:entries, shown, answered, hits, drills, recovered};
    }
    return {boothReport, shiftDrill, pickChallenge, challengeLine, relayEnabled, canTeach, countdown, crowdBoard, ceiling, podium};
});
