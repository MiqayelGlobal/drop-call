# Drop Call

Drop Call is an independent event prototype for the Cloud9 fan mini-game category. Two people can compete on one machine without creating profiles. The game depicts a fictional jet and three floating landing pads. All routes are generated locally. The illustrations, interface and game logic were created for this prototype.

## One-minute run

Keep the folder intact. Open `index.html` in a modern browser with JavaScript enabled. For an eight-player event, open `cup.html`. Both run from disk. The course engine, result recorder, tournament controller, styles, course list and original SVG drawings must stay together. No installation, network or account is required.

1. Try the free landing on the opening screen. The jet starts above pad 2. Two right arrows take it to 3 and then 1. Choose **Try again** for another untimed route.
2. Choose **Solo** or **2 players**. **Start run** begins immediately. Both players see the same route and share the same clock.
3. Predict the final pad. Read the arrows from left to right, moving one pad per arrow. Going left from 1 reaches 3. Going right from 3 reaches 1.
4. Each drop accepts new calls for 4.4 seconds. Your last choice before lock counts. For the remaining 1.6 seconds, watch the jet fly the route.
5. Ten drops take exactly 60 seconds of active play. An explicit pause or loss of window focus stops both clocks until someone resumes.

| Action | Player 1 | Player 2 |
| --- | --- | --- |
| Choose pad 1, 2 or 3 | A, S, D or 1, 2, 3 | J, K, L |
| Toggle double points | W | I |
| Pause and resume | P | P |

Tap your own row on a touchscreen. In solo play you can also tap the landing pads. The duel uses visible choices, so players can bluff or revise their calls. Keyboard hardware may limit simultaneous key presses. The game accepts sequential taps throughout the same decision window.

## Strategy

Every course has three 100-point drops, three worth 150, two worth 200 and two worth 250. The order varies. Each correct call earns the displayed value plus 25 for each preceding consecutive hit, capped at a 75-point bonus. A wrong or missed call breaks the streak. A double multiplies the entire award, including the bonus. Each player has three doubles. A selected pad uses an armed double at lock even on a miss. No pad selected leaves that double available.

For example, landing a 200-point call after three straight hits earns 275. A double earns 550. The player with the higher total wins. Equal totals tie in a casual duel. A cup compares points first, hits second and longest streak third.

## Get the next fan playing

Select **Booth off** to switch to **Booth on**, or open `index.html?booth=1`. Leave free practice untouched for 12 seconds to see a silent sample flight. Tap a pad or use a key to take over. Reduced motion turns off the demo.

After a casual game, **Next fan** passes one real missed route to the next person for an untimed try. We pick the miss that would recover the most points for the trailing pilot. If the duel ended level, either pilot can supply the route. We choose the earliest drop when the gains are equal. Solo runs also work. A player must have made at least one call to qualify. The spectator's answer never changes the match.

For instance, suppose a pilot doubles a 200-point drop after three hits and misses it. A hit would have earned 550. On the next three correct singles, restoring the streak would also add 75, 50 and 25. One missed call cost **700**.

In booth mode the result passes automatically after 20 seconds. **Hold** pauses the timer, as does opening the replay, interacting elsewhere on the page or losing window focus. **Restart 20s** starts a fresh countdown. When there is no eligible miss, the next person gets free practice. Leave booth mode off for a manual handoff. The crowd feature stays off in Night Cup and on fixed URLs so a new opponent doesn't see a challenge from the preceding game.

### Build a crowd streak

In booth mode, there can be more than one turn after the same match. If the answer screen offers **Next fan**, pass the controls to another person. Each new route comes from the same game. Each correction starts from the real result, so hypothetical gains never stack. The most valuable save comes first. The game drops repeated questions with the same starting pad and arrows.

The first pad pressed counts, even if someone starts a run while the jet is still moving. A correct answer extends the shared streak. A miss resets it. **Free practice** or a new round ends the remaining turns without breaking the streak. Turning booth mode off also ends the queue. Turning it back on keeps the record and counts future handoffs.

Open **Booth stats** below the pads to compare the current streak with the record. **Shown** counts actual Crowd Call screens opened while booth mode was on. **Answered** counts first choices made in that mode. **Correct** counts successful answers. Time runs from the question appearing to the first choice, including unattended time. An unanswered question adds no time to the average.

The same person can play several times. The totals count attempts. The board keeps totals in memory, with no names or saved answers. Reload the page to clear it. You can try the sample flight without changing any totals.

### Compare pilots across courses

Open **Booth stats → Top flights** on the practice or crowd screen. The three leading seats are identified only by run number and P1 or P2. The colored bar and percentage show how many of the points available on that course the pilot earned. For example, 2,500 points on a 3,125-point course is 80%. The same 2,500 on a 3,175-point course is about 78.7%. The ranking compares exact fractions before rounding for display. The highest possible score assumes ten hits and doubling the three most valuable hits.

Finish a fresh booth run and make at least one call to qualify. Replaying the same course, walking away without making a single call, quitting mid-run or answering a Crowd Call will never post a new score. Identical fractions share a place. When a tie crosses the three-seat limit, earlier seats keep the visible spots. These are performances, so one person can appear more than once. Switching booth mode off pauses new entries. Reload the tab to clear the entire booth session. This comparison accounts for the available points. Wind patterns can still differ in difficulty. The game winner and Night Cup bracket use their own scoring rules.

## Night Cup

Assign the eight aliases in their displayed order. Each pair shares a screen for ten drops. A tie after all three comparisons leads to one fresh five-arrow route. Both players press Ready with W and I or tap the controls. The first call after the countdown is final. A hit advances that player. A miss advances their rival. The recorded scores stay the same. The operator can undo an accidental result. Undoing a tiebreak restores the tied match.

Seven results produce a champion. The bracket attempts to save locally on the current browser. If local storage is unavailable it shows a session-only notice. Browser settings may limit persistence when playing from disk. No personal information is requested.

## What changed the result?

Open **Replay my decisions** before handing off. **Move a boost** keeps every landing fixed and recomputes the result against the other pilot’s original run. **Fix one miss** keeps the actual doubles and changes just one landing. Compare the immediate pickup with the bonus on later drops. A skipped call becomes a single hit. The highlighted biggest swing is the highest point increase, with earlier drops first when tied. Neither experiment can edit the bracket.

### Can a different double win the duel?

After a duel or a completed Night Cup game, open **Replay my decisions**. Guess the fewest moves the trailing pilot would need to beat the recorded result. One move spends a spare double or shifts one used double to another call. A tie lets you work on either pilot separately. Your first answer stays visible until you close the replay.

Choose **No way** if a win would require different landings. The coach shows the strongest gain available at each step. With fixed calls, streaks stay fixed. An extra double adds the full value of a hit, including its streak bonus. A moved double also costs the points it added at its old spot. Spare doubles go first, followed by the cheapest ones to move. The largest unboosted hits receive them first. As soon as that plan wins, every shorter plan falls short. Night Cup breaks equal scores using hits and then longest streak.

Choose **Try the plan** under the answer to load it in the replay. If victory is impossible but a higher score is reachable, you can still try that alternative. **Restore play** returns the preview to what the pilot did. The exercise uses hindsight, keeps the other pilot fixed and never changes the official score, bracket or leaderboard.

## Fair courses and replays

A casual run gets a random five-digit course number. The results screen offers a fresh run and a same-course replay. Append `?seed=12345` to the game URL to fix the course. Valid course codes are decimal integers from 0 through 4294967295. Repeated courses are suitable for practice. Use a new code for competitive rounds so a returning player cannot rely on memorized answers.

The engine calculates each deadline from elapsed monotonic time. Rendering delays can reduce the time a clue is visible, but cannot create extra points or extend a lock. Scores are local and suitable for a supervised booth. They are not tamper-proof.

## Tournament integration

A trusted local bracket can embed `index.html?cup=1&seed=12345`. This fixes the course, selects two players and disables standalone retries. On completion the game sends the parent frame one `drop-call:finish` message with the seed and two sets of numeric score, hits and best streak. **Return to bracket** requests confirmation from the host through `drop-call:leave`. The bracket handles ties, advances and exits.

Served pages target their own origin. Local file frames have opaque origins and require a wildcard target. Embed only from a trusted local bracket. Ordinary standalone play does not send results. The core game has no backend, external fonts, analytics, persistent storage, microphone or account flow. Effects are optional synthesized noise bursts. There is no soundtrack.

See [verification and booth practice](README.md) for current checks.
