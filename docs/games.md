# Games

A game does not open a socket. The room accepts `join`, `choose`, `start`, `again`, `lobby`, and `move`. It passes a move into the selected module, takes back the next state, and sends each player a `state` message. `again` and `lobby` are host actions after `finished` is true.

The registry is [src/shared/games/registry.ts](../src/shared/games/registry.ts). The server and the browser both import it. The server calls `create`, `parseMove`, `apply`, and `view`, and `again`, `alarm`, `tick`, and `leave` when the module has them. The browser maps the same `id` to a React screen in [src/client/games/screens.tsx](../src/client/games/screens.tsx). That screen gets the view and `sendMove`. It does not touch the socket. The room shell sends `{ "type": "move", "move": ... }`.

Adding a game is a new module plus a registry entry, a screen under the same id, and a doc page linked from the list below.

## Module

```ts
type GameModule<State, Move> = {
  id: string;
  name: string;
  create(players: { id: string; name: string }[]): State;
  again?(state: State, players: { id: string; name: string }[]): State;
  parseMove(value: unknown): Move | null;
  apply(state: State, playerId: string, hostId: string, move: Move): State;
  view(state: State, playerId: string): unknown;
  finished?(state: State): boolean;
  winners?(state: State): { playerId: string; name: string }[];
  alarm?(state: State): number | null;
  tick?(state: State, now: number): State;
  leave?(state: State, presentIds: string[]): State;
};
```

`parseMove` returns `null` when the value is not a move for that game, and the room ignores it. `apply` is the only place the rules live, including a move that only the host may take. When a move changes nothing, `apply` returns the same state and the room does not send. `view` is what that player's `game.state` contains. A game can return its whole state, or it can leave out another player's cards, hand, or role. When the host chooses **Play again**, the room calls `again` if the module has it, otherwise `create`.

Every registered game starts with a shared three-second countdown overlay (`START_COUNTDOWN_MS`), then becomes playable. When a round finishes, every screen shows a results overlay with the winner and a ranked list. The room also keeps `sessionWins`: how many times each player has finished first in this room since it was created (ties all count). That list sits under each game screen and survives **Play again**; a new empty room resets it. `winners` supplies who gets the session point when `finished` becomes true.

`alarm` returns the server time for the next wake-up, or `null` when the game is not waiting. The room sets a Durable Object alarm for that time. When it fires, the room calls `tick` with the server clock. A client cannot send that wake-up. The try bench on the home screen runs the same clock in the page, so a game can be refined without a room. That bench is described in [client.md](client.md).

`leave` is called when the set of connected people changes. `presentIds` are the client ids still in the room. A turn-based game should pass the turn if the current player is not in that list.

Until the host chooses, `gameId` is the first module in the registry, so **Start** still works.

## Registered games

| Game | Id | Doc |
| --- | --- | --- |
| Multiplication | `multiplication` | [multiplication.md](multiplication.md) |
| Pairs | `pairs` | [pairs.md](pairs.md) |
| Planes | `planes` | [planes.md](planes.md) |
