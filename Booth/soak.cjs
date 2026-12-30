// Run a working booth without writing to the server or collecting human scores.
const { chromium } = require("playwright");
const { join } = require("node:path");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
const { buildCourse } = require("../engine.js");
const live = process.argv.includes("--published");
const normal = process.argv.includes("--normal-speed");
const url = live ? "https://miqayelglobal.github.io/drop-call/?booth=1" :
  pathToFileURL(join(__dirname, "..", "index.html")).href + "?booth=1";
const runs = normal ? 1 : 32;
// Separate scoring oracle. Do not use Match, trace, replay or the recorder.
function scores(course, miss) {
  let score = 0, streak = 0;
  for (const [i, drop] of course.entries()) {
    if (i === miss) { streak = 0; continue; }
    score += (drop.cargo + 25 * Math.min(3, streak)) * ([0,3,7].includes(i) ? 2 : 1);
    streak++;
  }
  return score;
}
async function exercise(browser) {
  const page = await browser.newPage({ viewport: {width:1280,height:800}, acceptDownloads:true });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(6500);
  const loc = id => page.locator("#"+id);
  const advance = async ms => {
    if (!normal) { await page.clock.fastForward(ms-40); await page.clock.runFor(40); }
  };
  if (!normal) {
    const epoch = Date.UTC(2026,0,1);
    await page.clock.install({time: new Date(epoch)});
    await page.clock.pauseAt(new Date(epoch+2000));
  }
  await page.goto(url, {timeout:30000});
  await loc("duel").click();
  let timed = 0;
  for(let run=0;run<runs;run++) {
    await loc("start").click();
    const started = performance.now();
    const seed = Number((await loc("course").innerText()).replace(/\D/g,""));
    const course = buildCourse(seed), miss = (run+3)%10;
    for(let i=0; i<10; i++) {
      await page.getByText("Drop "+String(i+1).padStart(2,"0")+" / 10",{exact:true}).first()
        .waitFor({state:"visible",timeout:9000}).catch(async e=>{console.log(run,i,await loc("turn").textContent(),await loc("timer").textContent(),errors);throw e;});
      const pad = course[i].wind.reduce((x,n)=>(x+n+3)%3, course[i].start);
      if ([0,3,7].includes(i)) {
        await page.keyboard.press("w");
        await page.keyboard.press("i");
      }
      await page.keyboard.press("asd"[(pad+Number(i===miss))%3]);
      await page.keyboard.press("jkl"[pad]);
      await advance(6050);
    }
    await loc("result").waitFor({state:"visible",timeout:9000});
    const elapsed = performance.now()-started;
    const official = (await page.locator(".resultNum").allTextContents()).map(Number);
    assert.deepEqual(official, [scores(course,miss), scores(course,-1)]);
    assert.match(await loc("relayLabel").innerText(),new RegExp("0?"+(miss+1)+"$"));
    assert.ok((await loc("relayTeaser").textContent()).includes(String(official[1]-official[0])));
    if(!normal && run%2) { await advance(20100); timed++; }
    else await loc("nextFan").click();
    await loc("crowd").waitFor({state:"visible"});
    const actual=course[miss].wind.reduce((x,n)=>(x+n+3)%3, course[miss].start);
    await page.keyboard.press(String(actual+1));
    await advance(2200);
    await page.getByText(/Real score unchanged/).first().waitFor({state:"visible"});
    const record=await loc("crowdRecord").innerText();
    assert.ok(official.every(n=>record.includes(String(n))), record);
    assert.deepEqual((await page.locator(".resultNum").allTextContents()).map(Number), official);
    if(normal) console.log("One normal-speed scripted run, ms", Math.round(elapsed), "course",seed,official);
  }
  await loc("openBoard").click();
  const [download] = await Promise.all([page.waitForEvent("download"),loc("saveCounts").click()]);
  let raw=""; for await(const chunk of await download.createReadStream()) raw+=chunk;
  assert.deepEqual(JSON.parse(raw),{format:"drop-call/1",runs,seats:runs*2,shown:runs,
    answered:runs,hits:runs,drills:0,recovered:0});
  assert.deepEqual(errors,[]);
  console.log("PASS",runs,"scripted games,",timed,"timer handoffs,",runs-timed,"button handoffs, scores and exports agree.");
}
(async()=>{const b=await chromium.launch();try{await exercise(b);}finally{await b.close();}})()
  .catch(e=>{console.error(e);process.exitCode=1;});
