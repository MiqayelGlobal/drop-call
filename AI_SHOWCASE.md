# Can the trailing pilot still win?

[Step through a sample duel](https://miqayelglobal.github.io/drop-call/crowd.html). After three drops the second pilot trails 1,050 to 150. The board says two good calls could be enough if the leader stops scoring. Step forward until even a perfect finish cannot catch the leader.

For a live match open **Live board** from [the main game](https://miqayelglobal.github.io/drop-call/). Move the new window to a second display, return focus to the game, keep both visible and choose two players. This works within one browser profile on HTTPS or localhost. No account, remote feed or login. Fixed courses and tournament tie breakers are excluded. The viewer receives only settled totals, best finishes, minimum hits and match status. Stale results disappear after a lost connection.

## How we verified the comeback

The [browser](crowd.js) considers a miss, a hit, or a doubled hit on each remaining drop. For every possible number of hits it keeps the highest attainable score, accounting for streaks and remaining doubles. Spending a double on a miss cannot improve the best score. A tie is possible if the trailing pilot can just equal the current lead. A smaller maximum guarantees the win even if the leader earns nothing else.

[Python](Booth/ceiling.py) uses a different method. For each hit pattern it scores the landings in order, then doubles the highest earned awards. The [unittest suite](Booth/test_ceiling.py) independently regenerates the cargo order and checks every course, suffix, capped streak and remaining double count exactly once. These include synthetic boundaries that ordinary play might never reach.

- 49 course codes × 11 suffixes × 4 streak levels × 4 double counts = 8,624 states.
- 1,604,848 hit patterns produced 51,744 score limits. All agreed with the browser algorithm.
- Reducing one two-hit maximum on course 10407 from 500 to 475 in memory triggered a failure. Disabling the validator for a separate unit test also caused the audit to fail as required.

### Where JetBrains changed the work

PyCharm Community 2025.2.6.5 inspected the audit and a separate control with a missing argument. Its argument inspection flagged the missing doubles parameter at line 51 in the control only. The edit was never shipped.

We ran PyCharm's bundled unittest and coverage runners from the command line. The first five tests covered only 78.26% of lines in `Booth/ceiling.py`. They exercised the scorer but skipped the actual command and its deliberate error check. We changed the test to execute the command and added a sixth test for a disabled validator. All six passed, with 46 of 46 executable lines and all branches covered in that one Python file. Coverage measures execution. The independent score comparison is the correctness check.

To repeat, open this repo as a PyCharm project with Python 3.12 and Node on PATH. Run `BoardAudit` in `Booth/test_ceiling.py` with coverage, working directory at the repository root and branch coverage enabled. Or use these commands from the root.

```sh
python -B -m unittest Booth.test_ceiling
python -B Booth/ceiling.py
node --test crowd.test.cjs
```

# Would you save the biggest miss?

[Play One Save](https://miqayelglobal.github.io/drop-call/rescue.html). In the opening case, a pilot has 1,325 points against 1,600. Three landings went wrong. Repairing drop 4 adds just 175 on that turn, but preserves 125 more on later landings. The final score is 1,625. The higher immediate award on drop 8 leaves the pilot at 1,575.

## How the game gets its puzzles

Codex helped implement a [Python puzzle generator](Booth/rescue.py) and the browser game. The generator asks the game's JavaScript engine for cargo sequences, then uses its own scorer to find matches with three misses and a single winning correction. The largest immediate award must lose. Four answers fall in each position. All twelve scenarios ship in [rescue.js](rescue.js).

PyCharm Community 2025.2.6.5 inspected the actual generator with the [Booth inspection profile](Booth/Inspection/Booth.xml). I checked what that inspection could detect with two deliberately changed copies. Neither change is in the game.

| Isolated input | PyCharm result | Why it matters |
| --- | --- | --- |
| Release generator | No issue file for rescue.py | The shipped engine also confirmed all 12 puzzles. |
| Remove the rank argument from find(cargo, rank) | PyArgumentListInspection, line 54, “Parameter 'rank' unfilled” | A call cannot run as written. |
| Change the streak cap from three to two | No issue file for short_streak.py | The generator still produced 12 cases. The engine rejected the first case. |

On the last control, course 780002 called drop 2 a winner. The game scored it at 1,625 against 1,650. The other two attempts earned 1,550 and 1,375. **None of the three choices could win.** This is why each release checks the generator against the exact engine players use.

### Reproduce the checks

Run these from the repository root with Python 3.12 and Node. The second command plays both pilots, then tries all three repairs for each match.

```sh
python -B Booth/rescue.py
node --test rescue.test.cjs
```

For the inspection, use the isolated Python project procedure below, with rescue.py as the single source file. Inspect each control in its own project. The initial unscoped run took too long indexing packages. The isolated run used a Python 3.12 virtual environment without additional packages. PyCharm logged package refresh and background task warnings. We verified the filename in each inspection log before interpreting the results.

To reproduce the scoring control, put copies of engine.js, rescue.test.cjs and Booth/rescue.py into a new empty directory with the same structure. In that copy only, replace `min(streak, 3)` with `min(streak, 2)`. Run both commands. The first generates a new pack in the empty copy. The second must fail.

## The course selector that passed its tests and still needed a fix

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
python -B Booth/championship.py . --out Booth
```

## Would a broken booth report still pass?

Suppose three missed landings reach the next fan. Two get an answer. One lands. Is the success rate one in two or one in three? Both are useful, but they answer different questions.

The new [booth report](Booth/playtest.py) keeps *answered out of shown* separate from *correct out of answered*. The browser exports counts only. The Python reader rejects impossible totals, unknown fields and even a Boolean masquerading as a count. The [cross-language tests](booth-report.test.cjs) feed browser-format snapshots to the reader and check rejected inputs. The numbers above are an example.

An empty inspection report once looked promising until we checked the log. PyCharm had analyzed a file called `.home` and missed both scripts. We isolated a Python 3.12 environment and scoped the inspection to the source folder.

To test the check itself, we deliberately changed `fraction(recovered, drills)` to `fraction(recovered)` in a temporary copy. PyCharm Community 2025.2.6.5 (PC-252.28539.186) returned this diagnostic.

```text
PyArgumentListInspection.xml
playtest.py, line 26
Parameter 'total' unfilled
```

This was a controlled test. The released code already had both arguments. On the unchanged files, PyCharm named both scripts and produced only inspection metadata. A background task title warning remained on standard error.

```text
Inspecting with the 'Booth' profile
Analyzing code in …\source\playtest.py
Analyzing code in …\source\championship.py
Done.
```

To reproduce, create a Python 3.12 project with a `source` directory. Copy both scripts from `Booth` there. With the IDE closed, use the JetBrains inspection launcher with absolute paths. The following PowerShell example assumes you set the launcher path, project path and an empty result directory in the indicated variables.

```powershell
$profile = (Resolve-Path Booth/Inspection/Booth.xml).Path
& $launcher $project $profile $results -v2 -d "$project/source"
```

Use PyCharm's `bin/inspect.bat` for the launcher. Repeat with the single argument removed in the copy and a new empty result directory. Check that both filenames appear on each run. The SHA-256 of the checked `playtest.py` with LF endings was `b07f547f69f1e4cb3dbbead5775f4be3c7e9367641e7f0619a4c15f1e2b0846f`.

PyCharm checked the Python tools. The browser game has its own Node.js tests. Neither type of test measures how real visitors play. The [booth protocol](README.md#run-a-two-person-booth-check) explains how to observe that locally.
