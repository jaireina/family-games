# Multiplication

[src/shared/games/multiplication.ts](../src/shared/games/multiplication.ts) is the first module. Its id is `multiplication` and the lobby name is Multiplication. How games plug into the room is in [games.md](games.md).

## Rules

`create` copies the players into a score list at zero and deals four problems, then runs a three-second get-ready countdown before the first problem. Each factor is a random integer from 0 through 12, chosen once on the server, so every screen in the room gets the same set. One problem is on screen at a time. Each problem lasts 10 seconds. The screen shows a turn countdown and an on-screen keypad, so a phone does not open its own keyboard. A laptop can still type digits.

A player sends `{ "type": "answer", "value": 42, "index": 0 }`. `index` is the problem they are answering. The value has to be an integer from 0 to 9999. The first answer from that player for that problem stands. The server marks it right when it equals the product, adds one to that player's correct count, and adds the seconds they used, rounded up to the next whole second, at least 1 and at most 10. Another answer for the same problem is ignored. An answer for an earlier problem is ignored. Someone who was not in the room when the round started is not on the list, and an answer from them is ignored. The screen tells them they can watch.

When every seated player has answered, the next problem starts immediately. If the 10 seconds run out first, the room moves on by itself. Each player who has not answered that problem gets 10 seconds added. The host does not advance the round.

At the end every screen shows the same times. The winner is the lowest total. That row is marked Winner. When the lowest time is shared, those rows are marked Tied. The correct count stays on the row so the marks are still visible.

`finished` is true once the last problem is over. Every screen opens a results overlay with the winner (lowest time) and a ranked list. The host then sees **Play again** and **Back to lobby**. Play again sends `again`. Back to lobby sends `lobby`. Everyone else sees "Waiting for the host." Those actions are ignored before the round is over. Session wins for the room are listed under the round.

A refresh on the same device joins with the same client id and keeps that seat and score.

## Mechanics

Phases are `countdown`, `playing`, and `done`. `view` returns the full multiplication state plus `remainingMs` (countdown left, or time left on the current problem). The screen counts down from that. Every screen in the round shows the same problem, the same marks, and the same times. `winners` returns everyone tied for the lowest total time.

The screen is [src/client/games/multiplication.tsx](../src/client/games/multiplication.tsx).
