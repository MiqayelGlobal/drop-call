"""Audit the spectator display with an exhaustive, independent scoring method."""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROBE = """
const {buildCourse} = require('./engine.js');
const {frontier} = require('./crowd.js');
const {courses} = require('./Booth/cup-proof.json');
const cases = [];
for (const {code} of courses) {
  const flight = buildCourse(code).map(x => x.cargo);
  for (let i = 0; i <= flight.length; i++)
    for (let streak = 0; streak < 4; streak++)
      for (let doubles = 0; doubles < 4; doubles++) {
        const tail = flight.slice(i);
        cases.push([code, tail, streak, doubles, frontier(tail, streak, doubles)]);
      }
}
console.log(JSON.stringify(cases));
"""


def reference(cargo, streak, doubles):
    """Enumerate hit sets. Double the largest earned awards in each set."""
    best = [0] * (len(cargo) + 1)
    for mask in range(1 << len(cargo)):
        awards = []
        run = streak
        for index, value in enumerate(cargo):
            if mask & (1 << index):
                awards.append(value + min(75, run * 25))
                run += 1
            else:
                run = 0
        awards.sort(reverse=True)
        points = sum(awards) + sum(awards[:doubles])
        hits = len(awards)
        best[hits] = max(best[hits], points)
    return best


def check(cases):
    """Raise with a reproducible course and boundary on disagreement."""
    masks = cells = 0
    seen = set()
    for code, tail, streak, doubles, actual in cases:
        key = (code, len(tail), streak, doubles)
        seen.add(key)
        expected = reference(tail, streak, doubles)
        if actual != expected:
            raise ValueError(f"{key} expected {expected}, got {actual}")
        cells += len(expected)
        masks += 1 << len(tail)
    if len(seen) != 49 * 11 * 4 * 4 or len(cases) != len(seen):
        raise ValueError("Missing or duplicated course or boundary")
    return f"{len(seen)} states, {cells} maxima, {masks} hit patterns"


def main():
    output = subprocess.check_output(
        ["node", "-e", PROBE], cwd=ROOT, timeout=60, text=True
    )
    cases = json.loads(output)
    print("PASS", check(cases))
    # An incorrect two-hit maximum must be detected. Only mutate in memory.
    cases[0][-1][2] -= 25
    try:
        check(cases)
    except ValueError as error:
        print("Detected deliberate 25-point error", error)
    else:
        raise RuntimeError("A faulty frontier escaped the audit")


if __name__ == "__main__":
    main()
