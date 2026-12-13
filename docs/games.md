# Games

A game does not open a socket. The room accepts `join`, `choose`, `start`, `again`, `lobby`, and `move`. It passes a move into the selected module, takes back the next state, and sends each player a `state` message. `again` and `lobby` are host actions after `finished` is true.

The registry is [src/shared/games/registry.ts](../src/shared/games/registry.ts). The server and the browser both import it. The server calls `create`, `parseMove`, `apply`, and `view`, and `alarm`, `tick`, and `leave` when the module has them. The browser maps the same `id` to a React screen in [src/client/games/screens.tsx](../src/client/games/screens.tsx). That screen gets the view and `sendMove`. It does not touch the socket. The room shell sends `{ "type": "move", "move": ... }`.

Adding a game is a new module plus a registry entry, and a screen under the same id.

## Module

```ts
type GameModule<State, Move> = {
  id: string;
  name: string;
  create(players: { id: string; name: string }[]): State;
  parseMove(value: unknown): Move | null;
  apply(state: State, playerId: string, hostId: string, move: Move): State;
  view(state: State, playerId: string): unknown;
  finished?(state: State): boolean;
  alarm?(state: State): number | null;
  tick?(state: State, now: number): State;
  leave?(state: State, presentIds: string[]): State;
};
```

`parseMove` returns `null` when the value is not a move for that game, and the room ignores it. `apply` is the only place the rules live, including a move that only the host may take. When a move changes nothing, `apply` returns the same state and the room does not send. `view` is what that player's `game.state` contains. A game can return its whole state, or it can leave out another player's cards, hand, or role.

`alarm` returns the server time for the next wake-up, or `null` when the game is not waiting. The room sets a Durable Object alarm for that time. When it fires, the room calls `tick` with the server clock. A client cannot send that wake-up. The try bench on the home screen runs the same clock in the page, so a game can be refined without a room. That bench is described in [client.md](client.md).

`leave` is called when the set of connected people changes. `presentIds` are the client ids still in the room. A turn-based game should pass the turn if the current player is not in that list.

Until the host chooses, `gameId` is the first module in the registry, so **Start** still works.

## Multiplication

[src/shared/games/multiplication.ts](../src/shared/games/multiplication.ts) is the first module. Its id is `multiplication` and the lobby name is Multiplication.

`create` copies the players into a score list at zero and deals four problems. Each factor is a random integer from 0 through 12, chosen once on the server, so every screen in the room gets the same set. One problem is on screen at a time. Each problem lasts 10 seconds. The screen shows a countdown and an on-screen keypad, so a phone does not open its own keyboard. A laptop can still type digits.

A player sends `{ "type": "answer", "value": 42, "index": 0 }`. `index` is the problem they are answering. The value has to be an integer from 0 to 9999. The first answer from that player for that problem stands. The server marks it right when it equals the product, adds one to that player's correct count, and adds the seconds they used, rounded up to the next whole second, at least 1 and at most 10. Another answer for the same problem is ignored. An answer for an earlier problem is ignored. Someone who was not in the room when the round started is not on the list, and an answer from them is ignored. The screen tells them they can watch.

When every seated player has answered, the next problem starts immediately. If the 10 seconds run out first, the room moves on by itself. Each player who has not answered that problem gets 10 seconds added. The host does not advance the round.

At the end every screen shows the same times. The winner is the lowest total. That row is marked Winner. When the lowest time is shared, those rows are marked Tied. The correct count stays on the row so the marks are still visible.

`finished` is true once the last problem is over. The host then sees **Play again** and **Back to lobby**. Play again sends `again`. Back to lobby sends `lobby`. Everyone else sees "Waiting for the host." Those actions are ignored before the round is over.

`view` returns the full multiplication state plus `remainingMs`, the milliseconds left on the current problem when the message was sent. The screen counts down from that. Every screen in the round shows the same problem, the same marks, and the same times.

A refresh on the same device joins with the same client id and keeps that seat and score.

## Pairs

[src/shared/games/pairs.ts](../src/shared/games/pairs.ts) is the second module. Its id is `pairs` and the lobby name is Pairs.

`create` copies the players into a score list at zero and fills a 6×6 board. It draws 18 emoji from a fixed pool of common faces, animals, food, and symbols, then places each emoji on two random cells, so every cell is a card. For the first three seconds every card is face up. After that the cards turn face down and the first seated player may move.

A player sends `{ "type": "flip", "index": 14 }` for a cell from 0 through 35. Only the player whose turn it is may flip, and only a face-down card. The first flip shows that card to every screen. The second flip shows the other card. Both cards then stay visible for a short pause so every screen can catch up. The board stays locked during that pause: a match marks them and scores a point, a miss turns them face down afterward, and only then does the next seated player's turn begin. Someone who was not in the room when the round started is not on the list, and a flip from them is ignored. On a screen that is waiting, the face-down cards are locked and the banner says who the turn belongs to. That banner has a fixed height so the grid does not jump. A tap on a card marks it selected at once, so a slow screen can still take a second flip. When the round ends, every screen opens a short celebration: flying emoji sit on top of the dim overlay, the winner (or a tie) is named, and the ranking lists place, name, and pair count. The host can play again from there or close it to use the buttons under the board.

When every pair is found, the round ends. The winner is the highest pair count. That row is marked Winner. When the highest count is shared, those rows are marked Tied.

`finished` is true once the board is clear of unmatched cards. The host then sees **Play again** and **Back to lobby**. Play again sends `again`. Back to lobby sends `lobby`. Everyone else sees "Waiting for the host."

`view` hides the emoji on face-down cards. Revealed and matched cells keep their kind and include the emoji. `remainingMs` is the time left on the peek or on a match or miss pause. Every screen in the round sees the same board.

If that person disconnects on their turn, `leave` passes the turn to the next seated person who is still connected and clears any half-finished flip. A refresh on the same device takes the earlier seat and score. They play when the turn comes around again.

## Planes

[src/shared/games/planes.ts](../src/shared/games/planes.ts) is the third module. Its id is `planes` and the lobby name is Planes. The screen is Phaser, in [src/client/games/planes-scene.ts](../src/client/games/planes-scene.ts). Phaser draws the course. The module owns the race.

Every seated player gets a plane. Colors come from a fixed palette, in seat order. The course is a side view: planes drift forward on their own and sink unless the player taps or presses space. A tap sends `{ "type": "flap" }`. The room steps the race about every 40ms. A player's own tap is shown immediately, then matched to the server step. The first three seconds show a large countdown overlay on every screen, then the race starts together.

Hazards are clouds and birds drawn as soft shapes. Their hitboxes sit inside those shapes so a freeze lines up with a visible touch. Clouds stay put. Birds fly left, a bit slower than the planes, and wrap when they leave the course. Positions start from `FIXED_OBSTACLES`. `RANDOMIZE_COURSE` is false, so every round uses that list. Set it true to keep the same hazards and pick new heights. The ceiling and the ground also stop a plane. A crash freezes that plane for 2 seconds. It then ignores hazards for a short moment so a tap can climb clear. Other planes keep flying. If someone disconnects, their plane waits in place until that device rejoins. The course has a **Full screen** control so a phone can fill the display.

The first plane to reach the finish ends the round. The overlay names the winner and lists how far everyone else got. The host can play again from there or close it. Someone who was not in the room when the round started can watch. A refresh on the same device keeps that plane.
