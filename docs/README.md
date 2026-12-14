# How this project works

This folder is the reference for the modules and features in the app. When a feature changes, update the matching page here in the same change.

How to run the app is in the [README](../README.md). The build order is in [roadmap.md](roadmap.md).

## Pieces

| Piece | Code | Doc |
| --- | --- | --- |
| Shared room | The screen people use | [shared-room.md](shared-room.md) |
| Messages and room codes | [src/shared/protocol.ts](../src/shared/protocol.ts) | [protocol.md](protocol.md) |
| Room server | [src/server/index.ts](../src/server/index.ts) | [server.md](server.md) |
| Browser app | [src/client/](../src/client/) | [client.md](client.md) |
| Games (module contract + index) | [src/shared/games/](../src/shared/games/) | [games.md](games.md) |
| Multiplication | [src/shared/games/multiplication.ts](../src/shared/games/multiplication.ts) | [multiplication.md](multiplication.md) |
| Pairs | [src/shared/games/pairs.ts](../src/shared/games/pairs.ts) | [pairs.md](pairs.md) |
| Planes | [src/shared/games/planes.ts](../src/shared/games/planes.ts) | [planes.md](planes.md) |

One Cloudflare Worker serves both the page and the live room. In development, `npm run dev` runs that Worker locally through the Vite plugin in [vite.config.ts](../vite.config.ts). The plugin reads [wrangler.jsonc](../wrangler.jsonc).

```text
Browser  --page-->  static files (the React app)
Browser  --socket-->  /parties/game/<code>  -->  GameRoom
```

`GameRoom` is one Durable Object per room code. Everyone who joins `YC6D` is attached to that same object. The object keeps one room state — who is here, who the host is, which game is selected, and the round once it has started — and sends a `state` message whenever that changes. In the lobby every connection gets the same message. During a round each connection gets its own view.

The binding in `wrangler.jsonc` is named `Game`. PartyServer turns that name into the party `game`, which is why the socket path is `/parties/game/<code>`. The class itself is `GameRoom`. Page loads are static files. Paths under `/parties/*` are handled by the Worker first (`run_worker_first`).

There is no login. A display name and a room code are the whole session. The host picks a game in the lobby and starts it, and every screen in that room follows. When a round is over, the host can deal it again or return the room to the lobby. The registered games are a short multiplication round, a pairs memory board, and a planes race.
