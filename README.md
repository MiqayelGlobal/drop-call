# Drop Call

Open [the game](index.html) or [Night Cup](cup.html) directly in a current browser. Keep all files together. No install, account, network, camera or microphone needed.

## Try the booth

1. Turn on **Booth**. Choose two players and start a run. Use A/S/D and W against J/K/L and I. W and I toggle a double. Make at least one correct and one incorrect call. A solo run works too.
2. At the result screen, choose **Next fan**. If an eligible drop was missed, the crowd gets that same route. An idle seat is excluded.
3. Miss this Crowd Call to unlock **Same wind, new start**. The jet moves to a new starting pad. Choose one of three landing pads or use 1, 2 or 3. A route strip explains each step. Closing and reopening the drill preserves the answer.
4. Return to the booth and open the streak board. The line for new-start practice counts completed attempts separately. It cannot measure unique fans or learning. Reload to clear local counts.

The booth also supports a new game after the handoff, a replay of the original call and a separate eight-player bracket. See [the gameplay guide](GAMEPLAY.md) and [PyCharm inspection evidence](AI_SHOWCASE.md).

## Verify the game

Run these commands from the project root with Node 24 and Python 3.12. The game itself requires neither.

```
node --test *.test.cjs *.test.js
python -B Booth/championship.py . --out Booth
```

The first command covers the engine, bracket, replays, boost decisions and every practice wind rotation. The second verifies the stored bracket course report using the same engine. Shared maxima do not establish identical difficulty. No audience study has been conducted.

## License

Original code and artwork are available under the [MIT License](LICENSE).
