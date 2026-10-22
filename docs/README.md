# How this project works

This folder is the reference for the modules and features in the app. When a feature changes, update the matching page here in the same change.

How to run the app is in the [README](../README.md).

## Pieces

| Piece | Code | Doc |
| --- | --- | --- |
| Shared room | The screen people use | [shared-room.md](shared-room.md) |
| Messages and room codes | [src/shared/protocol.ts](../src/shared/protocol.ts) | [protocol.md](protocol.md) |
| Room server | [src/server/index.ts](../src/server/index.ts) | [server.md](server.md) |
| Browser app | [src/client/](../src/client/) | [client.md](client.md) |

One Cloudflare Worker serves both the page and the live room. In development, `npm run dev` runs that Worker locally through the Vite plugin in [vite.config.ts](../vite.config.ts). The plugin reads [wrangler.jsonc](../wrangler.jsonc).

```text
Browser  --page-->  static files (the React app)
Browser  --socket-->  /parties/game/<code>  -->  GameRoom
```

`GameRoom` is one Durable Object per room code. Everyone who joins `YC6D` is attached to that same object. The object keeps the list of names and sends the full list to every connection whenever it changes.

The binding in `wrangler.jsonc` is named `Game`. PartyServer turns that name into the party `game`, which is why the socket path is `/parties/game/<code>`. The class itself is `GameRoom`. Page loads are static files. Paths under `/parties/*` are handled by the Worker first (`run_worker_first`).

There is no login and no game yet. A display name and a room code are the whole session.
