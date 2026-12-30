# Drop Call

[Replay the 425-point loss](https://miqayelglobal.github.io/drop-call/replay.html) · [Play the full minute](https://miqayelglobal.github.io/drop-call/?booth=1)

Player 1 finished 425 points behind. Can one landing change the winner? Pick a pad in the [interactive replay](replay.html) from the scripted demo at 1:40. The original engine scores all ten drops again. Player 2 keeps the original 2,750 points. [Check every award](replay.test.cjs).

Open [the game](index.html) or [Night Cup](cup.html) directly in a current browser. Keep all files together. No install, account, network, camera or microphone needed.

## Try the booth

1. Turn on **Booth**. Choose two players and start a run. Use A/S/D and W against J/K/L and I. W and I toggle a double. Make at least one correct and one incorrect call. A solo run works too.
2. At the result screen, choose **Next fan**. If an eligible drop was missed, the crowd gets that same route. An idle seat is excluded.
3. Miss this Crowd Call to unlock **Same wind, new start**. The jet moves to a new starting pad. Choose one of three landing pads or use 1, 2 or 3. A route strip explains each step. Closing and reopening the drill preserves the answer.
4. Return to the booth and open the streak board. The line for new-start practice counts completed attempts separately. It cannot measure unique fans or learning. Reload to clear local counts.

The booth also supports a new game after the handoff, a replay of the original call and a separate eight-player bracket. See [the gameplay guide](GAMEPLAY.md) and [PyCharm inspection evidence](AI_SHOWCASE.md).

## Run a two-person booth check

Ask two willing first-time players to try one turn each. Start with a fresh [booth window](index.html?booth=1). Keep automated checks and staff rehearsals in a different window.

1. Let the first player try a solo run without coaching. At the result screen, choose **Next fan**. If no miss qualifies, record that no challenge appeared.
2. Let the second player try the missed landing. If **Same wind, new start** appears, let them try that too. Record only whether each player needed help. Skip any question they prefer to leave unanswered.
3. Open **Booth stats → Save counts** before reloading. The browser downloads one cumulative JSON file. Keep only the last snapshot per session to prevent double counting. The file contains counts without names, times, answers, scores or device identifiers. No upload occurs.
4. Read the file locally with Python 3.12. In PowerShell, use the following from the project root, adjusting the path if needed.

```powershell
Get-Content -Raw "$HOME/Downloads/drop-call-counts.json" | python -B Booth/playtest.py
```

Fresh runs include at least one active seat. Replays stay off the pilot leaderboard. Crowd counts include repeat challenges and unanswered offers. The report separates how many offers got a response from how often those responses were right. A person can play several times. These totals alone cannot establish audience size, learning or equal difficulty.

## Pass the jet

[Play the ten-turn relay](https://miqayelglobal.github.io/drop-call/replay.html#relay). Take one turn, then pass the controls. Each call replaces the filmed choice for that drop. The score projects what happens if every remaining choice stays the same. It includes the effect of your streak on later drops. Only the last turn settles the result.

From the welcome screen, **Instant replay** and **Pass the jet** open separately so the booth keeps its local counts. The relay does not write to the booth stats. Its test covers all 1,024 hit and miss histories for the filmed course.

## Repeat the browser checks

The optional [browser script](Booth/soak.cjs) uses Node.js and Playwright. In a disposable checkout with Node installed, run the following commands.

```sh
npm install --no-save --no-package-lock playwright@1.65.1
npx playwright install chromium
node Booth/soak.cjs
node Booth/soak.cjs --published --normal-speed
```

The first run plays 32 accelerated two-player matches without reloading. Half pass the controls by button and half wait for the booth timer. The second plays one match on the public site in real time. In each match, the script deliberately misses one landing. It derives the target pads from the generated winds and calculates awards independently of the match scorer. It checks both scores, the projected rescue, the unchanged official result and the final anonymous download. These scripted checks do not measure visitor behavior.

## Verify the game

Run these commands from the project root with Node 24 and Python 3.12. The game itself requires neither.

```
node --test *.test.cjs *.test.js
python -B Booth/championship.py . --out Booth
```

The first command covers the engine, bracket, replays, boost decisions and every practice wind rotation. The second verifies the stored bracket course report using the same engine. Shared maxima do not establish identical difficulty. No audience study has been conducted.

## License

Original code and artwork are available under the [MIT License](LICENSE).
