"""Build a fair, reproducible tournament for Drop Call using the shipped engine."""
import argparse
import hashlib
import itertools
import json
from pathlib import Path
import subprocess
from typing import TypedDict

ROOT = Path(__file__).resolve().parent
LENGTHS = (2, 2, 3, 3, 4, 4, 4, 5, 5, 5)
CARGO = (100, 100, 100, 150, 150, 150, 200, 200, 250, 250)
CODE_COUNT = 49
CEILING = 3175


def check(test, message):
    if not test:
        raise ValueError(message)


def paths():
    return [dict(start=s, wind=wind) for n in range(2, 6)
            for wind in itertools.product((-1, 1), repeat=n) for s in range(3)]


def expected_path(course):
    shifts = (0, *itertools.accumulate(course["wind"]))
    return [(course["start"] + d) % 3 for d in shifts]


def boosts(course):
    base = [r["cargo"] + min(i, 3) * 25 for i, r in enumerate(course)]
    best = sorted(range(10), key=base.__getitem__, reverse=True)[:3]
    return best, sum(base) + sum(base[i] for i in best)


def balance(card):
    """Return the measured difficulty features of a qualified course."""
    check(tuple(len(r["wind"]) for r in card) == LENGTHS, "Unexpected wind lengths")
    check(tuple(sorted(r["cargo"] for r in card)) == CARGO, "Cargo is unbalanced")
    check(all(r["start"] in (0, 1, 2) and set(r["wind"]) <= {-1, 1} for r in card),
          "Invalid pad or direction")
    landings = [expected_path(r)[-1] for r in card]
    distribution = sorted(landings.count(i) for i in range(3))
    if distribution != [3, 3, 4]:
        return None
    left = sum(r["wind"].count(-1) for r in card)
    changes = sum(a != b for r in card for a, b in zip(r["wind"], r["wind"][1:]))
    if left not in (18, 19) or changes != 14:
        return None
    if any(len(set(landings[i:i + 3])) == 1 for i in range(8)):
        return None
    routes = [expected_path(r) for r in card]
    wraps = sum(abs(a - b) == 2 for route in routes for a, b in zip(route, route[1:]))
    if not 10 <= wraps <= 15 or boosts(card)[1] != CEILING:
        return None
    if len({tuple(route) for route in routes}) != 10:
        return None
    return {"left": left, "turns": changes, "wraps": wraps, "pads": landings}


def run_engine(game, script, arg):
    node = "const core=require(process.argv[1]);const req=JSON.parse(require('fs').readFileSync(0,'utf8'));" + script
    response = subprocess.run(["node", "-e", node, str(game / "engine.js")],
                              input=json.dumps(arg), text=True, capture_output=True,
                              timeout=125, check=True)
    return json.loads(response.stdout)


def shortlist(game):
    # This is an inexpensive prefilter. Python recomputes all properties.
    script = """
const choices=[];
for(let seed=10000;seed<=99999;seed++){
  const card=core.buildCourse(seed)
  let left=0,changes=0
  for(const {wind} of card){
    left+=wind.filter(v=>v<0).length
    changes+=wind.slice(1).filter((v,i)=>v!==wind[i]).length
  }
  if(changes===14&&(left===18||left===19))choices.push([seed,card])
}
process.stdout.write(JSON.stringify(choices))
"""
    found = []
    seen = set()
    for code, course in run_engine(game, script, []):
        facts = balance(course)
        if facts and tuple(facts["pads"]) not in seen:
            seen.add(tuple(facts["pads"]))
            found.append((code, course, facts))
            if len(found) == CODE_COUNT:
                return found
    raise ValueError("Not enough qualifying courses")


class CourseProof(TypedDict):
    code: int
    turns: int
    left: int
    wraps: int


class TournamentProof(TypedDict):
    engineSha256: str
    routes: int
    boostSchedulesPerCourse: int
    duels: int
    maximumScore: int
    courses: list[CourseProof]


def verify(game, cards) -> TournamentProof:
    cases = paths()
    traces = run_engine(game, "console.log(JSON.stringify(req.map(core.trace)))", cases)
    check(traces == [expected_path(c) for c in cases], "Path disagreeing with independent oracle")
    script = """
const result=req.map(({code,finals})=>{
  const rows=[]
  for(let mask=0;mask<1024;mask++){
    if(mask.toString(2).split('1').length-1>3)continue
    const match=new core.Match(code,2)
    for(let i=0;i<10;i++){
      const t=i*core.ROUND+100
      if(mask&(1<<i))match.toggle(0,t)
      match.call(0,finals[i],t);match.call(1,(finals[i]+1)%3,t)
    }
    match.advance(core.DURATION)
    if(match.phase!=='over'||match.pilots[1].score||match.pilots[0].hits!==10)throw Error('Incorrect duel')
    rows.push([mask,match.pilots[0].score])
  }
  return rows
})
process.stdout.write(JSON.stringify(result))
"""
    rows = run_engine(game, script, [dict(code=c, finals=f["pads"]) for c, _, f in cards])
    check(len(rows) == len(cards) == CODE_COUNT, "Missing courses")
    witnesses: list[CourseProof] = []
    for (code, card, facts), scores in zip(cards, rows):
        check(len(scores) == len(dict(scores)) == 176, "Incomplete boost coverage")
        for mask, observed in scores:
            expected = sum((r["cargo"] + min(75, n * 25)) * (1 + ((mask >> n) & 1))
                           for n, r in enumerate(card))
            check(expected == observed, f"score mismatch on {code}, mask {mask}")
        check(max(score for _, score in scores) == CEILING, "Unfair score ceiling")
        witnesses.append({"code": code, "turns": facts["turns"],
                          "left": facts["left"], "wraps": facts["wraps"]})
    return {"engineSha256": hashlib.sha256((game / "engine.js").read_bytes()).hexdigest(),
            "routes": len(cases), "boostSchedulesPerCourse": len(rows[0]),
            "duels": sum(map(len, rows)), "maximumScore": CEILING, "courses": witnesses}


def build(game, folder, create):
    report = verify(game, shortlist(game))
    codes = [x["code"] for x in report["courses"]]
    output = {
        "cup-seeds.js": "globalThis.CUP_SEEDS=Object.freeze(" + json.dumps(codes) + ")\n",
        "cup-proof.json": json.dumps(report, indent=2) + "\n"
    }
    for file, body in output.items():
        destination = folder / file
        if create and not destination.exists():
            with destination.open("x", encoding="utf8", newline="\n") as stream:
                stream.write(body)
        check(destination.read_bytes() == body.encode(), f"{file} differs")
    print(f"PASS {report['routes']} routes, {len(codes)} equal-ceiling courses, "
          f"{report['duels']} completed two-player engine trials, ceiling {CEILING}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("game", type=Path, help="Drop Call folder containing engine.js")
    parser.add_argument("--out", type=Path, default=ROOT)
    parser.add_argument("--create", action="store_true", help="Create absent outputs only")
    args = parser.parse_args()
    build(args.game.resolve(), args.out.resolve(), args.create)
