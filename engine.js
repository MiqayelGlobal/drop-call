(function (root, factory) {
    "use strict";
    const api = factory();
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.DropCall = api;
})(globalThis, function () {
    "use strict";
    const ROUND = 6000;
    const WINDOW = 4400;
    const lengths = [2,2,3,3,4,4,4,5,5,5];
    const DURATION = lengths.length * ROUND;

    function parseSeed(raw) {
        if (typeof raw !== "string" || !/^[0-9]{1,10}$/.test(raw)) return null;
        const n = Number(raw);
        return n <= 0xffffffff ? n : null;
    }

    // Seeded sampling is for reproducible course cards only.
    function buildCourse(seed) {
        if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError("Bad course number");
        let state = seed >>> 0;
        function draw(size) {
            state = (state + 0x6d2b79f5) >>> 0;
            let v = Math.imul(state ^ state >>> 15, 1 | state);
            v ^= v + Math.imul(v ^ v >>> 7, 61 | v);
            return Math.floor(((v ^ v >>> 14) >>> 0) / 4294967296 * size);
        }
        const cargo = [100,100,100,150,150,150,200,200,250,250];
        for (let i = cargo.length - 1; i > 0; i--) {
            const j = draw(i + 1);
            [cargo[i], cargo[j]] = [cargo[j], cargo[i]];
        }
        return lengths.map((len, i) => ({
            start: draw(3),
            wind: Array.from({length: len}, () => draw(2) ? 1 : -1),
            cargo: cargo[i]
        }));
    }

    function trace({start, wind}) {
        const pads = [start];
        for (const shift of wind) pads.push((pads[pads.length - 1] + shift + 3) % 3);
        return pads;
    }

    // Wall-clock corrections or duplicate visibility events cannot rewind a match.
    class Clock {
        constructor(now) {
            this.anchor = now;
            this.paused = false;
            this.active = 0;
        }
        read(now) {
            if (now > this.anchor) {
                if (!this.paused) this.active += now - this.anchor;
                this.anchor = now;
            }
            return this.active;
        }
        pause(now) {
            this.read(now);
            this.paused = true;
        }
        resume(now) {
            this.read(now);
            this.paused = false;
        }
    }

    class Match {
        constructor(seed, players = 1) {
            if (players !== 1 && players !== 2) throw new RangeError("One or two pilots only");
            this.seed = seed;
            this.course = buildCourse(seed);
            this.elapsed = 0;
            this.index = 0;
            this.phase = "call";
            this.history = [];
            this.pilots = Array.from({length: players}, () => ({
                pick: null, armed: false, boosts: 3, score: 0, hits: 0, streak: 0, best: 0
            }));
        }
        get local() { return this.elapsed - this.index * ROUND; }

        // Timing comes from elapsed play time, never the number of rendered frames.
        advance(ms) {
            if (!Number.isFinite(ms) || ms < this.elapsed || this.phase === "over") return;
            this.elapsed = Math.min(ms, DURATION);
            while (this.local >= WINDOW) {
                if (this.phase === "call") this.resolve();
                if (this.local < ROUND) return;
                if (this.index === this.course.length - 1) {
                    this.phase = "over";
                    return;
                }
                this.index++;
                this.phase = "call";
                for (const pilot of this.pilots) {
                    pilot.pick = null;
                    pilot.armed = false;
                }
            }
        }
        resolve() {
            const round = this.course[this.index];
            const path = trace(round);
            const target = path[path.length - 1];
            const calls = this.pilots.map(p => {
                const hit = p.pick === target;
                const boosted = p.armed && p.pick !== null;
                const bonus = hit ? Math.min(75, p.streak * 25) : 0;
                const points = hit ? (round.cargo + bonus) * (boosted ? 2 : 1) : 0;
                if (boosted) p.boosts--;
                if (hit) p.hits++;
                p.streak = hit ? p.streak + 1 : 0;
                p.best = Math.max(p.best, p.streak);
                p.score += points;
                return { pick: p.pick, hit, points, boosted, bonus };
            });
            this.history.push({target, path, calls});
            this.phase = "reveal";
        }
        call(player, pad, ms) {
            this.advance(ms);
            if (this.phase !== "call" || ![0,1,2].includes(pad) || !Number.isInteger(player) || !this.pilots[player]) return false;
            this.pilots[player].pick = pad;
            return true;
        }
        toggle(player, ms) {
            this.advance(ms);
            const pilot = this.pilots[player];
            if (this.phase !== "call" || !Number.isInteger(player) || !pilot || !pilot.boosts) return false;
            pilot.armed = !pilot.armed;
            return true;
        }
    }
    return {parseSeed, buildCourse, trace, Match, Clock, WINDOW, ROUND, DURATION};
});
