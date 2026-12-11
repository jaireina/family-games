# Games

A game does not open a socket. The room accepts `join`, `choose`, `start`, `again`, `lobby`, and `move`. It passes a move into the selected module, takes back the next state, and sends each player a `state` message. `again` and `lobby` are host actions after `finished` is true.

The registry is [src/shared/games/registry.ts](../src/shared/games/registry.ts). The server and the browser both import it. The server calls `create`, `parseMove`, `apply`, and `view`, and `alarm` and `tick` when the module has them. The browser maps the same `id` to a React screen in [src/client/games/screens.tsx](../src/client/games/screens.tsx). That screen gets the view and `sendMove`. It does not touch the socket. The room shell sends `{ "type": "move", "move": ... }`.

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
};
```

`parseMove` returns `null` when the value is not a move for that game, and the room ignores it. `apply` is the only place the rules live, including a move that only the host may take. When a move changes nothing, `apply` returns the same state and the room does not send. `view` is what that player's `game.state` contains. A game can return its whole state, or it can leave out another player's cards, hand, or role.

`alarm` returns the server time for the next wake-up, or `null` when the game is not waiting. The room sets a Durable Object alarm for that time. When it fires, the room calls `tick` with the server clock. A client cannot send that wake-up. The try bench on the home screen runs the same clock in the page, so a game can be refined without a room. That bench is described in [client.md](client.md).

Until the host chooses, `gameId` is the first module in the registry, so **Start** still works.

## Multiplication

[src/shared/games/multiplication.ts](../src/shared/games/multiplication.ts) is the first module. Its id is `multiplication` and the lobby name is Multiplication.

`create` copies the players into a score list at zero and deals four problems. Each factor is a random integer from 0 through 12, chosen once on the server, so every screen in the room gets the same set. One problem is on screen at a time. Each problem lasts 10 seconds. The screen shows a countdown and an on-screen keypad, so a phone does not open its own keyboard. A laptop can still type digits.

A player sends `{ "type": "answer", "value": 42, "index": 0 }`. `index` is the problem they are answering. The value has to be an integer from 0 to 9999. The first answer from that player for that problem stands. The server marks it right when it equals the product, adds one to that player's correct count, and adds the seconds they used, rounded up to the next whole second, at least 1 and at most 10. Another answer for the same problem is ignored. An answer for an earlier problem is ignored. Someone who was not in the room when the round started is not on the list, and an answer from them is ignored. The screen tells them they can watch.

When every seated player has answered, the next problem starts immediately. If the 10 seconds run out first, the room moves on by itself. Each player who has not answered that problem gets 10 seconds added. The host does not advance the round.

At the end every screen shows the same times. The winner is the lowest total. That row is marked Winner. When the lowest time is shared, those rows are marked Tied. The correct count stays on the row so the marks are still visible.

`finished` is true once the last problem is over. The host then sees **Play again** and **Back to lobby**. Play again sends `again`. Back to lobby sends `lobby`. Everyone else sees "Waiting for the host." Those actions are ignored before the round is over.

`view` returns the full multiplication state plus `remainingMs`, the milliseconds left on the current problem when the message was sent. The screen counts down from that. Every screen in the round shows the same problem, the same marks, and the same times.

A refresh opens a new connection. That connection can see the round, and it does not take the earlier seat or score.
