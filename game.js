(function () {
    "use strict";

    // The local bracket accepts anonymous results for its active course.
    function cupBridge(host, enabled, course) {
        let sent = false;
        function post(payload) {
            if (!enabled || host.parent === host.self) return false;
            const origin = host.location.protocol === "file:" ? "*" : host.location.origin;
            host.parent.postMessage(payload, origin);
            return true;
        }
        return {
            finish(game) {
                if (sent || !game || game.seed !== course || game.phase !== "over" || game.pilots.length !== 2) return false;
                sent = post({
                    type: "drop-call:finish", seed: game.seed,
                    results: game.pilots.map(({score, hits, best}) => ({ score, hits, best }))
                });
                return sent;
            },
            leave() { return post({type: "drop-call:leave", seed: course}); }
        };
    }
    function soloBoost(event,seats) {
        return event.code === "Space" && seats === 1 && !event.target.closest("button,a,input,select,textarea,[contenteditable],[role=button],.util");
    }
    function boothNames(raw,aliases) {
        const fallback=["Player 1","Player 2"];
        if (!aliases || !/^[0-7],[0-7]$/.test(raw ?? "") || raw[0]===raw[2]) return fallback;
        return raw.split(",").map(id=>aliases[Number(id)]);
    }
    function boostLabel(names,seat,remaining) {
        return names[seat] + " double points, " + remaining + " left";
    }
    function lastDrop(turn,names) {
        return ["Last landing · Pad " + (turn.target+1), ...turn.calls.map((call,i) =>
            names[i] + " " + (call.hit ? "+"+call.points : call.pick===null ? "no call" : "miss") +
            (call.boosted ? " ×2" : ""))].join("  /  ");
    }
    if (typeof module === "object" && module.exports) {
        module.exports = {cupBridge, soloBoost, boothNames, lastDrop, boostLabel};
        return;
    }

    const {Match, Clock, trace, parseSeed, buildCourse, WINDOW, DURATION} = window.DropCall;
    const $ = id => document.getElementById(id);
    const params = new URLSearchParams(location.search);
    const cup = params.get("cup") === "1";
    const names=boothNames(cup ? params.get("pilots") : null,window.NightCup?.NAMES);
    const randomSeed = () => Math.floor(Math.random() * 90000) + 10000;
    const fixed = parseSeed(params.get("seed")) ?? (cup ? randomSeed() : null);
    const bridge = cupBridge(window, cup, fixed);
    const openCourse = CrowdCall.relayEnabled(cup, fixed);
    let booth = openCourse && params.get("booth") === "1";
    let offer = null, challenge = null, answered = false, remaining = [];
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const say = message => { $("live").textContent = message; };
    const arrow = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#forward"/></svg>';
    const padNames = ["1", "2", "3"];
    const hotkeys = [["A","S","D","W"],["J","K","L","I"]];
    const row = [$("p1"), $("p2")];
    const flight = [$("jet"), $("echo")];
    const cueTime = 1020;

    let idleTimer = 0, teaching = false, holding = false;
    let pilots = cup ? 2 : 1;
    let match = null, clock = null, screen = "home", raf = 0;
    let path = [], route = null, step = -2, impact = false, practice = null;
    let sample = 0, best = 0, context = null, soundEnabled = false, noiseBuffer = null;
    let lastSeconds = -1;
    const num = value => String(value).padStart(2, "0");
    const show = (id, visible) => { $(id).hidden = !visible; };
    const press = (button, state) => button.setAttribute("aria-pressed", String(state));
    const disable = (button, state) => button.setAttribute("aria-disabled", String(state));
    const active = () => screen === "race" && !clock.paused && !$("panel").open;

    // Short filtered noise bursts. No samples, music or remote requests.
    function effect(kind = "tap") {
        if (!soundEnabled || !context) return;
        const source = context.createBufferSource();
        const filter = context.createBiquadFilter();
        const gain = context.createGain();
        const now = context.currentTime;
        const duration = kind === "fly" ? .52 : kind === "hit" ? .17 : .045;
        source.buffer = noiseBuffer;
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(kind === "fly" ? 190 : 1850, now);
        filter.frequency.exponentialRampToValueAtTime(kind === "fly" ? 2100 : 370, now + duration);
        gain.gain.setValueAtTime(.001, now);
        gain.gain.linearRampToValueAtTime(.16, now + duration * .17);
        gain.gain.exponentialRampToValueAtTime(.001, now + duration);
        source.connect(filter).connect(gain).connect(context.destination);
        source.start(now);
        source.stop(now + duration);
    }
    $("sound").addEventListener("click", () => {
        try {
            if (!context) {
                context = new AudioContext();
                noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
                const samples = noiseBuffer.getChannelData(0);
                for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
            }
            soundEnabled = !soundEnabled;
            if (soundEnabled) context.resume().catch(() => {});
            press($("sound"), soundEnabled);
            $("soundPath").setAttribute("d", soundEnabled ? "M16 9q2 3 0 6m3-9q5 6 0 12" : "m16 10 5 5m0-5-5 5");
            effect();
        } catch {
            $("sound").hidden = true;
            say("Sound effects are unavailable in this browser.");
        }
    });

    const pads = padNames.map((name, index) => {
        const pad = document.createElement("button");
        pad.className = "pad";
        pad.setAttribute("aria-label", "Pad " + name);
        pad.innerHTML = '<svg class="padArt" viewBox="0 0 260 142" aria-hidden="true"><use href="#landingPad"/></svg><span class="padNum">' + name + '</span>';
        pad.addEventListener("click", () => {
            if (screen === "home") tryPad(index);
            else if (pilots === 1) input(0, index);
        });
        $("pads").append(pad);
        return pad;
    });
    const buttons = row.map((r, player) => {
        const label = document.createElement("span");
        label.className = "playerLabel";
        label.textContent = "P" + (player + 1);
        r.append(label);
        return hotkeys[player].map((key, k) => {
            const button = document.createElement("button");
            const boost = k === 3;
            button.className = boost ? "boost" : "pick";
            if (boost) button.dataset.boost = "";
            else button.dataset.pad = String(k);
            button.setAttribute("aria-keyshortcuts", key);
            button.setAttribute("aria-label", names[player] + (boost ? " double points" : " pad " + (k+1)));
            button.innerHTML = "<kbd>" + key + "</kbd>" + (boost ? "2× <small>3</small>" : k + 1);
            button.addEventListener("click", () => input(player, k));
            r.append(button);
            return button;
        });
    });
    const cupLink = document.createElement("a");
    cupLink.id = "cupLink";
    cupLink.href = "./cup.html";
    cupLink.textContent = cup ? "Return to bracket" : "Tournament";
    if (cup) {
        cupLink.addEventListener("click", event => {
            if (bridge.leave()) event.preventDefault();
        });
        $("leave").textContent = "Return to bracket";
        $("start").innerHTML = "Start duel " + arrow;
    }
    $("sessions").prepend(cupLink);
    const audience = openCourse && window.CrowdScreen?.connect($("sessions"));
    const report = stage => { if (audience) audience(stage,match); };
    show("enableBooth", openCourse);
    show("crowdGuide", openCourse);
    const relayTimer = CrowdCall.countdown(window, seconds => {
        $("relaySeconds").textContent = "Next fan in " + seconds + "s";
        $("holdFan").textContent = "Hold";
    }, handOff);
    const crowd = CrowdCall.crowdBoard();
    const flights = CrowdCall.podium();
    let shifted = null, choice = null, drills = 0, recovered = 0;
    const shiftModal = $("shiftModal");
    const shiftKeys = [...shiftModal.querySelectorAll("[data-pad]")];
    function offerShift() {
        shifted = CrowdCall.shiftDrill(challenge.route, Math.random() < .5 ? 1 : 2);
        choice = null;
        show("shiftOpen", true);
        $("shiftOpen").textContent = "Same wind, new start →";
        $("shiftTrail").replaceChildren();
        $("shiftResult").textContent = "Follow the arrows. Wrap from 3 to 1 and back.";
        const wind = shifted.wind;
        $("shiftWind").textContent = wind.map(n => n > 0 ? "→" : "←").join(" ");
        $("shiftWind").setAttribute("aria-label",wind.map(n=>n > 0 ? "Right" : "Left").join(", "));
        $("shiftOrigin").textContent = "Pad " + (shifted.start + 1);
        for(const key of shiftKeys){
            disable(key,false);
            key.classList.remove("correct","miss");
        }
    }
    function takeShift(pad) {
        if(!shiftModal.open || !shifted || choice!==null || !booth || screen!=="home")return;
        choice=pad;
        const trail=trace(shifted);
        const answer=trail.at(-1);
        const hit=answer===pad;
        drills++;
        if(hit)recovered++;
        for(const [i,button]of shiftKeys.entries()){
            disable(button,true);
            button.classList.toggle("correct",i===answer);
            button.classList.toggle("miss",!hit && i===pad);
        }
        $("shiftTrail").replaceChildren(...trail.map((id,i)=>{
            const node=document.createElement("span");
            node.textContent=String(id+1);
            node.style.setProperty("--wait",i*110+"ms");
            return node;
        }));
        $("shiftResult").textContent=(hit?"You landed it! ":"Pad "+(answer+1)+" wins. ")+"Route "+trail.map(x=>x+1).join(" → ");
        $("shiftOpen").textContent="Review practice ✓";
        drawBoard();
    }
    $("shiftOpen").addEventListener("click",()=>{
        if(booth && shifted && answered && screen==="home" && !shiftModal.open){
            shiftModal.showModal();
            (choice===null?shiftKeys[0]:$("shiftClose")).focus({preventScroll:true});
        }
    });
    shiftKeys.forEach((key,i)=>key.addEventListener("click",()=>takeShift(i)));
    $("shiftClose").addEventListener("click",()=>shiftModal.close());
    shiftModal.addEventListener("keydown", event=>{
        if(!event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && /^[123]$/.test(event.key)){
            event.preventDefault();
            takeShift(Number(event.key)-1);
        }
    });
    let freshFlight = false;
    function selectBoard(pilots) {
        const {entries,runs,top} = flights.read();
        const dialog = $("crowdBoard");
        dialog.classList.toggle("pilots", pilots);
        press($("viewPilots"),pilots);
        press($("viewCrowd"),!pilots);
        $("boardTitle").textContent = pilots ? "Top flights" : "Crowd streak";
        show("podium",pilots);
        dialog.scrollTop = 0;
        if (!pilots) return;
        $("pilotTally").textContent = entries ?
            entries + (entries === 1 ? " seat" : " seats") + " · " + runs + (runs === 1 ? " run" : " runs") :
            "Play a fresh run to claim the first spot.";
        const rows = top.map((r,i) => {
            const li = document.createElement("li");
            const pct = r.score / r.max;
            li.style.setProperty("--rate", String(pct));
            li.style.setProperty("--wait", i*45 + "ms");
            li.innerHTML = '<b>#' + r.rank + '</b><span>Run ' + r.run + ' · P' + r.seat +
                '<small>' + r.score + ' / ' + r.max + ' pts</small></span><strong>' +
                (pct*100).toFixed(1) + '%</strong>';
            return li;
        });
        $("pilotRows").replaceChildren(...rows);
    }
    // Reserve the taller panel before paint. The switch stays under the finger.
    function sizeBoard() {
        const dialog = $("crowdBoard");
        if (!dialog.open) return;
        const pilots = dialog.classList.contains("pilots");
        dialog.style.height = "";
        const height = dialog.offsetHeight;
        selectBoard(!pilots);
        dialog.style.height = Math.max(height, dialog.offsetHeight) + "px";
        selectBoard(pilots);
    }
    window.addEventListener("resize", sizeBoard);
    $("viewPilots").addEventListener("click", () => selectBoard(true));
    $("viewCrowd").addEventListener("click", () => selectBoard(false));
    function drawBoard() {
        show("openBoard", booth && screen === "home");
        if (!booth) return;
        const {shown, answered, hits, streak, best, averageMs} = crowd.read();
        $("shiftTally").textContent = drills ? "New start practice · " + recovered + " of " + drills + " landed after a miss." : "";
        show("shiftTally",drills>0);
        const target = best + 1;
        if ($("streakNow").textContent !== String(streak)) {
            $("streakNow").classList.remove("changed");
            $("streakNow").getBoundingClientRect();
            $("streakNow").classList.add("changed");
        }
        $("streakNow").textContent = $("currentRun").textContent = streak;
        $("recordRun").textContent = best;
        $("streakGoal").textContent = challenge && !answered && !crowd.pending ?
            "Counting resumes next round" : !best ?
            (challenge && !answered ? "Land this one to start" : "Save a miss after a run") :
            "Best " + best + " · Aim for " + target + " together";
        $("recordTarget").textContent = !best ? "Make the first save." :
            (target-streak) + " more for a new record.";
        $("goalFill").style.transform = "scaleX(" + streak / target + ")";
        $("shownCount").textContent = shown;
        $("answerCount").textContent = answered;
        $("hitCount").textContent = hits;
        $("responseTime").textContent = averageMs === null ? "No answers yet." :
            "Average time to answer " + (averageMs / 1000).toFixed(1) + "s, including idle time.";
    }
    $("openBoard").addEventListener("click", () => {
        if (!booth || screen !== "home") return;
        drawBoard();
        selectBoard(false);
        $("crowdBoard").showModal();
        sizeBoard();
        $("crowdBoard").scrollTop = 0;
        $("closeBoard").focus({preventScroll:true});
    });
    $("saveCounts")?.addEventListener("click", () => {
        const counts = CrowdCall.boothReport(flights, crowd, drills, recovered);
        const link = document.createElement("a");
        link.download = "drop-call-counts.json";
        link.href = "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(counts, null, 2));
        link.click();
    });
    $("closeBoard").addEventListener("click", () => $("crowdBoard").close());
    $("crowdBoard").addEventListener("close", wakeWelcome);
    function updateBooth() {
        show("idleNote", !reduce.matches);
        press($("enableBooth"), booth);
        $("boothName").textContent = booth ? "Booth on" : "Booth off";
        show("boothHelp", booth);
        if (!booth) {
            crowd.close();
            shifted = null;
            show("shiftOpen",false);
            remaining = [];
            show("passFan", false);
        }
        drawBoard();
    }
    function hold() {
        if (!relayTimer.running && !holding) return;
        relayTimer.stop();
        $("relaySeconds").textContent = "Timer paused";
        $("holdFan").textContent = "Restart 20s";
    }
    function holdOnInteraction(event) {
        if (screen === "home") wakeWelcome();
        if (event.target.closest?.("#holdFan")) {
            // A press that starts in the final fraction of a second must still work.
            if (event.type === "pointerdown" ||
                (event.type === "keydown" && !event.repeat && ["Space","Enter"].includes(event.code))) {
                holding = relayTimer.running;
                if (holding) relayTimer.stop();
            }
            return;
        }
        hold();
        holding = false;
    }
    // Keep the result visible while anyone interacts with it, including a keyboard user.
    for (const type of ["pointerdown","focusin","keydown","wheel"]) {
        document.addEventListener(type, holdOnInteraction, {capture:true, passive:true});
    }
    for (const type of ["pointerup","pointercancel","keyup"]) {
        document.addEventListener(type, () => { if (holding) hold(); }, true);
    }
    function handOff() {
        if (screen !== "result" || !openCourse || $("panel").open || $("recorder").open || document.hidden) {
            hold();
            return;
        }
        home(offer);
        focusLanding();
    }
    function focusLanding() {
        window.scrollTo({top:0,behavior:"instant"});
        pads[0].focus({preventScroll:true});
    }
    $("nextFan").addEventListener("click", handOff);
    $("passFan").addEventListener("click", () => {
        if (!booth || screen !== "home" || !answered || !remaining.length) return;
        home(remaining.shift());
        focusLanding();
    });
    $("holdFan").addEventListener("click", () => {
        if (!booth || screen !== "result") return;
        if (relayTimer.running || holding) hold();
        else relayTimer.start();
        holding = false;
    });
    $("enableBooth").addEventListener("click", () => {
        if (!openCourse || screen !== "home") return;
        booth = !booth;
        updateBooth();
        wakeWelcome();
        say(booth ? $("boothHelp").innerText : "Automatic handoff off.");
    });
    updateBooth();
    show("mode", !cup);
    show("cupNote", cup);
    show("retry", !cup);
    show("same", !cup && fixed === null);
    show("back", !cup);
    show("handoff", cup);
    $("reviewRun").addEventListener("click", () => {
        if (screen === "result") {
            hold();
            FlightRecorder.review(match, cup, names);
        }
    });
    $("handoff").addEventListener("click", () => {
        if (screen !== "result" || !cup) return;
        if (!bridge.finish(match)) location.assign("./cup.html");
    });
    if (fixed !== null) $("retry").innerHTML = "Replay course " + arrow;

    function switchScreen(next) {
        clearTimeout(idleTimer);
        teaching = holding = false;
        relayTimer.stop();
        show("relayPanel", false);
        screen = next;
        document.body.dataset.screen = next;
        for (const id of ["home","race","result"]) show(id, next === id);
        show("practice", next === "home");
        if (next !== "home") crowd.close();
        drawBoard();
        show("controls", next === "race");
        show("pause", next === "race");
        show("bar", next === "race");
        show("finished", next === "result");
        show("p2", pilots === 2);
        const enabled = next === "home" || (next === "race" && pilots === 1);
        for (const pad of pads) {
            disable(pad, !enabled);
            pad.tabIndex = enabled ? 0 : -1;
        }
    }
    function choosePlayers(count) {
        pilots = cup ? 2 : count;
        press($("solo"), pilots === 1);
        press($("duel"), pilots === 2);
        $("setupNote").textContent = pilots === 1 ? "No sign-in · Touch or A S D · W doubles" : "Use separate rows or A S D + W and J K L + I";
    }

    function setJet(node, position, bank, fall) {
        // One pad is one third of the scene. The jet occupies 26% of its width.
        const x = (position - 1) * 100 / (.26 * 3) - 50;
        node.style.transform = "translate(" + x + "%," + (-50 + fall) + "%) rotate(" + bank + "deg)";
    }
    function markStep(index) {
        if (step === index) return;
        step = index;
        Array.from($("moves").children).forEach((node, i) => {
            node.classList.toggle("passed", i < index);
            node.classList.toggle("current", i === index);
        });
    }
    function displayRoute(next) {
        route = next;
        path = trace(next);
        step = -2;
        impact = false;
        $("board").classList.remove("flying");
        show("stamp", false);
        show("echo", false);
        setJet(flight[0], next.start, 0, 0);
        $("from").textContent = "Start " + (next.start + 1);
        $("moves").innerHTML = next.wind.map(sign =>
            '<b' + (sign < 0 ? ' style="scale:-1 1"' : "") + '>' + arrow + '</b>').join("");
        const clue = "Start on pad " + (next.start+1) + ". " + next.wind.map(x => x < 0 ? "Left" : "Right").join(", ") + ".";
        $("wind").setAttribute("aria-label", clue);
        for (let i = 0; i < 3; i++) {
            pads[i].className = "pad" + (next.start === i ? " origin" : "");
            press(pads[i], false);
        }
        return clue;
    }
    function fly(elapsed) {
        const n = route.wind.length;
        const t = Math.max(0, Math.min(1, elapsed / cueTime)) * n;
        const i = Math.min(n-1, Math.floor(t));
        const f = t - i;
        const dir = route.wind[i];
        const eased = reduce.matches ? (f < .5 ? 0 : 1) : f*f*(3-2*f);
        const x = path[i] + dir * eased;
        const wrap = path[i] + dir !== path[i+1];
        const bank = reduce.matches ? 0 : dir * Math.sin(f * Math.PI) * 16;
        const drop = reduce.matches ? 0 : (i + eased) / n * 30;
        markStep(t >= n ? n : i);
        setJet(flight[0], x, bank, drop);
        flight[1].hidden = !wrap;
        if (wrap) setJet(flight[1], x - dir * 3, bank, drop);
        if (elapsed < cueTime || impact) return false;
        impact = true;
        const target = path[n];
        show("echo", false);
        setJet(flight[0], target, 0, drop);
        pads[target].classList.add("landed");
        return true;
    }
    function stamp(message) {
        $("stamp").textContent = message;
        show("stamp", true);
    }
    function showOffer() {
        remaining = booth ? CrowdCall.challengeLine(match) : [];
        offer = booth ? remaining.shift() : openCourse ? CrowdCall.pickChallenge(match) : null;
        show("relayPanel", !!offer || booth);
        if (!offer && !booth) return;
        $("relayLabel").textContent = offer ? "Crowd call · Drop " + num(offer.index+1) : "Open practice";
        $("relayTeaser").textContent = offer ?
            "Pass the missed landing to a friend. Can they save " + (offer.direct + offer.later) + " points?" :
            "Hand over a fresh practice flight.";
        show("relayTimer", booth);
        if (booth) {
            relayTimer.start();
            if (document.hidden || !document.hasFocus()) hold();
        }
    }
    // The outcome is computed from the recorded play. The visitor only gets one free try.
    function challengeIntro() {
        const {player,index,pick,current,opponent,projected} = challenge;
        const side = opponent === null ? "The last pilot" : "P" + (player+1);
        const flip = opponent !== null && projected > opponent;
        $("crowdLabel").textContent = "Crowd call · Drop " + num(index+1);
        $("crowdTitle").textContent = flip ? "Flip the" : "Save the";
        $("crowdFocus").textContent = flip ? "result." : "drop.";
        $("crowdPrompt").textContent = side + (pick === null ? " skipped this drop." : " missed this landing.") +
            " Start at the jet. Move one pad per arrow and wrap at the edges.";
        $("crowdRecord").textContent = side + " scored " + current + (opponent === null ? "." : " against " + opponent + ".") + " The real score stays locked.";
        show("crowdFlow", false);
        const clue = displayRoute(challenge.route);
        if (booth) {
            crowd.show(performance.now());
            drawBoard();
        }
        $("turn").textContent = "Crowd call";
        $("cargo").textContent = "One try";
        $("example").textContent = "Tap the landing pad or press 1, 2 or 3.";
        say($("crowdPrompt").textContent + " " + clue);
    }
    function challengeReveal(right) {
        const {player,index,pick,current,projected,opponent,direct,later,gains,boosted} = challenge;
        const side = opponent === null ? "The pilot" : "P" + (player+1);
        const delta = projected - (opponent ?? current);
        const verdict = opponent === null ? "gain " + (projected-current) + " points" :
            delta > 0 ? "win by " + delta : delta === 0 ? "tie" : "still trail by " + -delta;
        $("crowdTitle").textContent = right ? "You" : "Close";
        $("crowdFocus").textContent = right ? "got it!" : "call.";
        $("crowdPrompt").textContent = "With a hit, " + (opponent === null ? "the pilot" : side) + " would " + verdict +
            ". +" + direct + (boosted ? " on the double" : pick === null ? " on the pass" : " on this drop") +
            (later ? ", +" + later + " from later streaks." : ". No later bonus.");
        const cells = [];
        for (let i=index; i<gains.length; i++) {
            if (!gains[i]) continue;
            const cell = document.createElement("div");
            const value = document.createElement("strong");
            value.textContent = "+" + gains[i];
            cell.append("Drop " + num(i+1), value);
            cell.style.setProperty("--delay", (cells.length*65) + "ms");
            cells.push(cell);
        }
        $("crowdFlow").replaceChildren(...cells);
        show("crowdFlow", true);
        $("crowdRecord").textContent = side + " · " + current + " → " + projected + " if corrected. Real score unchanged.";
        for (const pad of pads) {
            disable(pad, true);
            pad.tabIndex = -1;
        }
        if (booth && remaining.length) {
            $("passLabel").textContent = "Next fan · " + remaining.length + " left";
            show("passFan", true);
        }
        $("again").textContent = "Free practice";
    }
    function canDemo() {
        return CrowdCall.canTeach({booth,screen,visible:!document.hidden,focused:document.hasFocus(),
            solved:!$("again").hidden,modal:$("panel").open || $("recorder").open || $("crowdBoard").open,
            reduced:reduce.matches,practicing:!!practice,challenge:!!challenge});
    }
    // Replay the visible sample quietly. No synthetic clicks, scores or answers to a Crowd Call.
    function demo() {
        if (!canDemo()) return;
        teaching = true;
        const started = performance.now();
        displayRoute(route);
        $("turn").textContent = "Demo flight";
        $("cargo").textContent = "Join in";
        $("example").textContent = "Follow the arrows. Jump in anytime.";
        $("board").classList.add("flying");
        function tick(now) {
            if (!teaching) return;
            if (!fly(now-started)) {
                raf = requestAnimationFrame(tick);
                return;
            }
            stamp("Pad " + (path.at(-1)+1));
            $("example").textContent = "Follow the route. " + path.map(x => x+1).join(" → ");
            idleTimer = setTimeout(wakeWelcome,2750);
        }
        raf = requestAnimationFrame(tick);
    }
    function wakeWelcome() {
        clearTimeout(idleTimer);
        if (teaching) {
            teaching = false;
            lesson();
            return;
        }
        if (canDemo()) idleTimer = setTimeout(demo,12000);
    }
    function lesson() {
        cancelAnimationFrame(raf);
        practice = null;
        shifted = null;
        show("shiftOpen",false);
        answered = false;
        show("passFan", false);
        show("again", false);
        show("briefing", !challenge);
        show("crowd", !!challenge);
        if (challenge) return challengeIntro();
        $("again").textContent = "Try again";
        const route = sample === 0 ? { start:1, wind:[1,1] } : buildCourse(sample)[sample % 6];
        const text = displayRoute(route);
        $("turn").textContent = "Free practice";
        $("cargo").textContent = "No timer";
        $("example").textContent = "Try a call. Tap the pad where the jet will land.";
        show("again", false);
        if (sample) say(text);
        wakeWelcome();
    }
    function tryPad(pad) {
        if (practice || answered || $("panel").open || $("crowdBoard").open || screen !== "home") return;
        if (teaching) wakeWelcome();
        const pick = pad;
        practice = {at:performance.now()};
        // The first pad settles the attempt even if a new run interrupts the jet animation.
        const tracked = challenge && booth && crowd.pending;
        if (tracked) crowd.answer(pick === path.at(-1), practice.at);
        show("again", false);
        displayRoute(route);
        pads[pad].classList.add("selected");
        press(pads[pad], true);
        $("example").textContent = "Watch the jet follow the arrows.";
        $("board").classList.add("flying");
        effect("fly");
        function tick(now) {
            if (!practice || screen !== "home") return;
            if (!fly(now - practice.at)) {
                raf = requestAnimationFrame(tick);
                return;
            }
            const target = path[path.length-1];
            const right = pick === target;
            stamp(right ? "Correct!" : "Pad " + (target + 1));
            const info = (right ? "You got it. " : "Follow the route. ") + path.map(x => x + 1).join(" → ");
            $("example").textContent = info;
            if (challenge) {
                answered = true;
                challengeReveal(right);
                if (tracked && booth && !right) offerShift();
                drawBoard();
            }
            const streakNote = tracked && booth ? " Crowd streak " + crowd.read().streak + "." : "";
            say(challenge ? info + ". " + $("crowdPrompt").textContent + streakNote : info);
            practice = null;
            show("again", true);
            effect(right ? "hit" : "tap");
        }
        raf = requestAnimationFrame(tick);
    }

    function home(nextChallenge = null) {
        cancelAnimationFrame(raf);
        challenge = nextChallenge;
        if (!challenge) remaining = [];
        offer = null;
        match = null;
        report("waiting");
        clock = null;
        switchScreen("home");
        choosePlayers(pilots);
        $("course").textContent = fixed !== null ? "Course " + fixed : "Open play";
        sample = 0;
        lesson();
    }
    function drawScores() {
        match.pilots.forEach((pilot, id) => {
            const card = $("scores").children[id];
            const latest = match.history.at(-1)?.calls[id];
            const score = card.querySelector(".scoreNum");
            const value = String(pilot.score);
            if (score.textContent !== value) {
                score.textContent = value;
                score.classList.remove("changed");
                score.getBoundingClientRect();
                score.classList.add("changed");
            }
            card.querySelector(".gain").textContent = latest ? (latest.hit ? "+" + latest.points + (latest.boosted ? " ⚡" : "") : latest.pick === null ? "No call" : "Miss") : "";
            card.querySelector(".hits").textContent = pilot.hits + "/10 hits";
            card.querySelector(".streak").textContent = pilot.streak + " streak";
            Array.from(card.querySelector(".ribbon").children).forEach((cell, i) => {
                const call = match.history[i]?.calls[id];
                cell.className = call ? (call.hit ? "hit" : "miss") : (i === match.index ? "next" : "");
                cell.textContent = call ? (call.hit ? "✓" : "×") : "";
            });
        });
    }
    function drawPicks() {
        const locked = match.phase !== "call";
        match.pilots.forEach((pilot, id) => {
            buttons[id].forEach((button, index) => {
                const boost = index === 3;
                press(button, boost ? pilot.armed : pilot.pick === index);
                disable(button, locked || (boost && !pilot.boosts));
                if (boost) {
                    button.querySelector("small").textContent = pilot.boosts;
                    button.setAttribute("aria-label", boostLabel(names,id,pilot.boosts));
                }
            });
        });
        pads.forEach((pad,i) => {
            const selected = pilots === 1 && i === match.pilots[0].pick;
            pad.classList.toggle("selected", selected);
            press(pad, selected);
            disable(pad, pilots === 2 || locked);
        });
    }
    function nextCall() {
        const clue = displayRoute(match.course[match.index]);
        $("turn").textContent = "Drop " + num(match.index+1) + " / 10";
        $("cargo").textContent = "+" + route.cargo + " pts";
        $("phase").textContent = "Call the landing";
        $("raceHint").textContent = match.index < 2 ? "One arrow, one pad. Wrap at the edges. Change your call until the bar runs out." :
            "Arm 2× before lock to double points. Each hit adds 25 to the next call, up to 75.";
        if (match.history.length) $("raceHint").textContent=lastDrop(match.history.at(-1),names);
        drawScores();
        drawPicks();
        say("Drop " + (match.index+1) + ". " + route.cargo + " points. " + clue);
    }
    function land() {
        const turn = match.history.at(-1);
        const label = "Pad " + (turn.target+1);
        const score = turn.calls.map((c,i) => (pilots === 2 ? "P" + (i+1) + " " : "") + (c.hit ? "+" + c.points : c.pick === null ? "No call" : "Miss")).join("   ");
        stamp(label + " · " + score);
        $("raceHint").textContent=lastDrop(turn,names);
        say(label + ". " + score);
        drawScores();
        drawPicks();
        if (turn.calls.some(c => c.hit)) effect("hit");
    }
    function refresh() {
        const seconds = Math.ceil((DURATION-match.elapsed)/1000);
        if (seconds !== lastSeconds) {
            $("timer").innerHTML = seconds + "<small>s</small>";
            lastSeconds = seconds;
        }
        const remaining = Math.max(0, 1 - match.local / WINDOW);
        $("fuel").style.transform = "scaleX(" + remaining + ")";
        $("fuel").classList.toggle("urgent", remaining < .25);
        if (match.phase === "reveal" && !impact && fly(match.local - WINDOW)) land();
    }
    function sync(now) {
        const previous = match.index;
        const was = match.phase;
        const settled = match.history.length;
        match.advance(clock.read(now));
        if (match.history.length !== settled && match.phase !== "over") report("playing");
        if (match.phase === "over") {
            finish();
            return false;
        }
        if (match.index !== previous) nextCall();
        if (match.phase === "reveal" && (match.index !== previous || was !== "reveal")) {
            $("phase").textContent = "Calls locked";
            $("board").classList.add("flying");
            drawPicks();
            effect("fly");
        }
        refresh();
        return match.index === previous;
    }
    function runFrame() {
        if (!active()) return;
        sync(performance.now());
        if (active()) raf = requestAnimationFrame(runFrame);
    }
    function input(player, key) {
        if (!active() || player >= pilots || !sync(performance.now())) return;
        const accepted = key === 3 ? match.toggle(player, match.elapsed) : match.call(player, key, match.elapsed);
        if (!accepted) return;
        drawPicks();
        effect();
    }
    function begin(seed) {
        if (screen === "race" || (cup && screen !== "home")) return;
        cancelAnimationFrame(raf);
        practice = null;
        challenge = offer = null;
        remaining = [];
        freshFlight = booth && seed === undefined;
        match = new Match(fixed ?? seed ?? randomSeed(), pilots);
        lastSeconds = -1;
        switchScreen("race");
        $("course").textContent = "Course " + match.seed;
        $("scores").innerHTML = match.pilots.map((_, index) =>
            '<div class="scoreCard pilot' + (index+1) + '">' +
            '<div class="scoreTop"><span class="scoreName">' + names[index] + '</span><span class="gain"></span></div>' +
            '<strong class="scoreNum">0</strong><div class="scoreSub"><span class="hits"></span><span class="streak"></span></div>' +
            '<div class="ribbon" aria-hidden="true">' + "<i></i>".repeat(10) + '</div></div>').join("");
        nextCall();
        effect();
        clock = new Clock(performance.now());
        report("playing");
        refresh();
        raf = requestAnimationFrame(runFrame);
    }
    function finish() {
        if (screen !== "race") return;
        cancelAnimationFrame(raf);
        report("final");
        flights.post(match, freshFlight);
        switchScreen("result");
        const [a,b] = match.pilots;
        const decision = b ? FlightRecorder.compare(a, b, cup) : 0;
        const headline = b ? (decision === 0 ? "Dead heat" : decision > 0 ? "P1 wins" : "P2 wins") :
            a.hits === 10 ? "Perfect run" : a.hits >= 7 ? "Sharp flying" : "Run complete";
        $("headline").textContent = headline;
        $("status").textContent = cup ? (decision ? names[decision>0?0:1] + " advances" : "Tournament result") : "10 drops complete";
        $("totals").innerHTML = match.pilots.map((p,i) =>
            '<div class="total pilot' + (i+1) + '"><div class="totalTitle"><span class="scoreName">' + names[i] +
            '</span><strong class="resultNum">' + p.score + '</strong></div><p>' + p.hits + '/10 hits · Best streak ' + p.best + '</p></div>').join("");
        best = Math.max(best, ...match.pilots.map(p => p.score));
        $("runSummary").textContent = cup ? names.join(" vs ") : "Session best " + best;
        $("flightCode").textContent = "Course " + match.seed;
        $("cargo").textContent = "Finished";
        $("headline").focus({preventScroll:true});
        say(headline + ". " + match.pilots.map((p,i) => names[i] + " scored " + p.score).join(". "));
        if (cup && b && a.score === b.score) {
            $("status").textContent = decision ? (a.hits === b.hits ? "Longer streak wins" : "More hits wins") : "One call breaks the tie";
        }
        if (cup) $("handoff").textContent = window.parent === window ? "Open tournament" : "Back to bracket →";
        showOffer();
    }
    function dialogMode(guide) {
        const running = screen === "race";
        $("panelKicker").textContent = running ? "Clock stopped" : "Flight school";
        $("panelTitle").textContent = guide ? "How to play" : "Paused";
        show("guide", guide);
        show("rules", !guide);
        show("leave", running);
        $("resume").textContent = running ? "Resume" : "Got it";
    }
    function openPanel(guide) {
        hold();
        if ($("panel").open) return;
        if (active()) {
            const now = performance.now();
            sync(now);
            if (screen !== "race") return;
            clock.pause(now);
            report("paused");
            cancelAnimationFrame(raf);
        }
        dialogMode(guide);
        $("panel").showModal();
        $("panel").scrollTop = 0;
        $("resume").focus({preventScroll:true});
    }
    function resume() {
        if (!$("panel").open || document.hidden) return;
        $("panel").close();
        if (screen === "home") wakeWelcome();
        if (screen === "race" && clock.paused) {
            clock.resume(performance.now());
            report("playing");
            raf = requestAnimationFrame(runFrame);
        }
    }
    $("panel").addEventListener("cancel", event => {
        event.preventDefault();
        resume();
    });
    $("help").addEventListener("click", () => openPanel(true));
    $("rules").addEventListener("click", () => dialogMode(true));
    $("pause").addEventListener("click", () => openPanel(false));
    $("resume").addEventListener("click", resume);
    $("leave").addEventListener("click", () => {
        if (cup) {
            if (!bridge.leave()) location.assign("./cup.html");
            return;
        }
        $("panel").close();
        home();
    });
    $("solo").addEventListener("click", () => choosePlayers(1));
    $("duel").addEventListener("click", () => choosePlayers(2));
    $("start").addEventListener("click", () => begin());
    $("retry").addEventListener("click", () => begin());
    $("same").addEventListener("click", () => begin(match.seed));
    $("back").addEventListener("click", () => { if (!cup) home(); });
    $("again").addEventListener("click", () => {
        if (challenge) {
            home();
            pads[0].focus({preventScroll:true});
            return;
        }
        sample++;
        lesson();
    });
    function pauseWhenAway() {
        hold();
        if (screen === "home") wakeWelcome();
        if (active()) openPanel(false);
    }
    document.addEventListener("visibilitychange", () => { if (document.hidden) pauseWhenAway(); else wakeWelcome(); });
    window.addEventListener("focus", wakeWelcome);
    reduce.addEventListener("change", updateBooth);
    reduce.addEventListener("change", wakeWelcome);
    window.addEventListener("blur", pauseWhenAway);
    window.addEventListener("pagehide", pauseWhenAway);
    document.addEventListener("keydown", event => {
        if ($("crowdBoard").open || shiftModal.open) return;
        if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
        if (event.repeat) {
            if (event.code === "Space") event.preventDefault();
            return;
        }
        if ($("panel").open) {
            if (event.code === "KeyP" && screen === "race") resume();
            return;
        }
        if (screen === "race" && ["Escape","KeyP"].includes(event.code)) {
            event.preventDefault();
            openPanel(false);
            return;
        }
        if (screen === "result") return;
        if (screen === "race" && soloBoost(event,pilots)) {
            event.preventDefault();
            input(0, 3);
            return;
        }
        const key = event.code.replace(/^Key/, "");
        for (let player=0; player<pilots; player++) {
            let index = hotkeys[player].indexOf(key);
            if (!player && /^(Digit|Numpad)[123]$/.test(key)) index = Number(key.at(-1))-1;
            if (index < 0) continue;
            event.preventDefault();
            if (screen === "home" && index !== 3) tryPad(index);
            else input(player, index);
            break;
        }
    });
    home();
})();
