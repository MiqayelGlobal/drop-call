# The course selector that passed its tests and still needed a fix

Drop Call runs in the browser. The harder question was outside it. Would two pairs in the same tournament have the same chance to post a top score?

Every pair gets ten drops, three optional doubles and the same cargo values in a different order. A hit builds a streak. A high-value drop late in that streak can be worth more than the same drop at the start. Shuffling cargo alone doesn't guarantee an equal maximum.

## Two ways to check the same game

Codex helped build the game, a Python course selector and the tests. The selector asks the JavaScript game engine to play a perfect pilot against one who always misses. Python separately computes the expected score and checks each result. We counted every way to spend up to three doubles over ten drops.

| Doubles spent | Placements |
| --- | ---: |
| None | 1 |
| One | 10 |
| Two | 45 |
| Three | 120 |
| **Total per course** | **176** |

Across 49 selected courses the engine played 8,624 duels. The best score on each course was 3,175. This says how many points a player can earn. We still need live play to tell us whether people find those courses equally hard.

## What PyCharm caught

We ran PyCharm's formatter and command-line inspections on the Python source using the [Booth profile](Booth/Inspection/Booth.xml). The first inspection found a missing interpreter. Other runs stalled or missed the intended file. We isolated the generator in a one-file Python 3.12 project and checked the filename in the inspection log.

The fifth attempt [flagged line 139](Booth/Inspection/PyTypeCheckerInspection.xml). PyCharm expected a numeric index or a slice where the generator looked up the key `"code"`. The tests had passed because the actual rows were dictionaries. A reader following the inferred types couldn't tell what a row contained.

We made the contract explicit in [championship.py](Booth/championship.py). Each `CourseProof` describes a course code, turns, left moves and wraps. The report's `courses` member is a list of those rows.

```python
class CourseProof(TypedDict):
    code: int
    turns: int
    left: int
    wraps: int
```

Repeating the deterministic check reproduced the course list and [full report](Booth/cup-proof.json) byte for byte. The final [inspection record](Booth/Inspection/inspection.json) identifies the checked file by SHA-256 and records no remaining code issue in that file. The log includes a background-task title warning. This work used the PyCharm IDE's command-line tools and Codex. We did not use Junie or JetBrains Air.

## How that changed the booth

An equal maximum still leaves a problem. Two perfect pilots can keep tying at the top. A queue can't wait for endless rematches. Night Cup now resolves a complete tie with a fresh five-arrow route. Both pilots signal ready, and the first call settles it. The recorded points stay put.

The same principle carries into casual play. After a miss, a spectator can try that exact landing and see what would have changed, including later streak bonuses. The original score stays the same.

To repeat the score check, use Python 3.12 and Node.js from the project root.

```sh
python -B Preparation/Booth/championship.py 04-cloud9
```

To check the types, import the linked profile into a Python 3.12 project containing the same generator and inspect that file. The [evidence notes](README.md) list what was tested and what remains unmeasured.
