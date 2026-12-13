---
name: Family Games Roadmap
overview: Build a name-and-room-code family game app in layers. Phase 1 is a local shared room only. Each later phase adds one capability on top of the last, from a host start button through a game-module slot, a local bench for trying any game, multiplication, reconnect, Cloudflare deploy, and pairs. Any number of games plug into one room and one socket.
todos:
  - id: phase-1-room
    content: "Local Vite + PartyServer room: name, room code, live player list, reachable from other devices on the same Wi-Fi"
    status: completed
  - id: phase-2-start
    content: Authoritative room state with hostId and lobby/playing; host Start
    status: completed
  - id: phase-3-bench
    content: Local bench that runs any registered game in the page, with two seats and both views, and no room or socket
    status: completed
  - id: phase-4-multiply
    content: Game registry and lobby picker, then a short multiplication round with shared scores
    status: completed
  - id: phase-5-rejoin
    content: Persist room state and restore the same seat after refresh
    status: pending
  - id: phase-6-deploy
    content: Log in with wrangler, build, and deploy one Worker to a workers.dev URL that serves both the page and the room
    status: pending
  - id: phase-7-pairs
    content: Register pairs as a second lobby game, with turns, hidden cards, and a winner
    status: completed
  - id: after-both-games
    content: Duplicate-name suffix, host handoff
    status: pending
isProject: false
---

# Family games, phased

One Cloudflare Worker serves a Vite + React page and a PartyServer room. Players share a display name and a short room code. There is no login. The server owns the room state and broadcasts it after every action.

Local development uses `@cloudflare/vite-plugin`, which reads the same [wrangler.jsonc](../wrangler.jsonc) that production uses. Phase 6 publishes that Worker to a `workers.dev` URL on the free plan. The page and the room stay on that one URL. Vercel stays out of this project because a Hobby WebSocket closes after 5 minutes and a room is not pinned to one function.

```mermaid
flowchart LR
  p1[Phase1_SharedRoom] --> p2[Phase2_HostStarts]
  p2 --> p3[Phase3_LocalBench]
  p3 --> p4[Phase4_Multiplication]
  p4 --> p5[Phase5_Rejoin]
  p5 --> p6[Phase6_Deploy]
  p6 --> p7[Phase7_Pairs]
  p7 --> later[DuplicateNames_and_hostHandoff]
```



Each phase ends with a check on this computer. Room phases use two browser windows. Phase 3 is one screen. From Phase 1 on, a phone or laptop on the same Wi-Fi can join that same room. The next phase starts only after the check passes.

## Layout

Single package at the repo root:

- [package.json](../package.json), [vite.config.ts](../vite.config.ts), [wrangler.jsonc](../wrangler.jsonc)
- [src/client/main.tsx](../src/client/main.tsx) — React UI
- [src/server/index.ts](../src/server/index.ts) — `GameRoom` Durable Object (`partyserver`) plus the Worker `fetch` that routes `/parties/game/:code`
- [src/shared/protocol.ts](../src/shared/protocol.ts) — actions and room state, imported by both sides

[wrangler.jsonc](../wrangler.jsonc) is written in Phase 1, so later deploys do not add a new service. It names the Worker `family-games`, points `main` at the server entry, binds `GameRoom` as a SQLite Durable Object (`new_sqlite_classes`, migration tag `v1`), and sets assets to `not_found_handling: single-page-application` with `run_worker_first: ["/parties/*"]`. Page loads are static files. A socket to `/parties/game/<code>` reaches the Worker.

The Worker `fetch` tries `routePartykitRequest` and returns 404 when the path is not a room. `partysocket` uses the page's own host, so a phone that opens the dev URL connects its socket to that same host. Scripts are `dev` (`vite`), `build` (`vite build`), `preview` (`vite preview`), and `deploy` (`wrangler deploy`). `.gitignore` includes `.wrangler`, `dist`, and `.dev.vars`.

[vite.config.ts](../vite.config.ts) sets `server.host: true`, so `npm run dev` listens on the local network and prints a `Network` URL such as `http://192.168.x.x:5173`. Dependencies stay at `@cloudflare/vite-plugin` 1.13.19 or newer and `wrangler` 4.45.4 or newer, which is the pair that proxies WebSockets when the host is a LAN address.

## Other devices

Same Wi-Fi: leave `npm run dev` running on this computer. On the phone or laptop, open the `Network` URL Vite prints. Create a room on one device and join with the code on the other. That address is only reachable on the home network. macOS may ask to allow incoming connections the first time.

Someone off that network waits for Phase 6. The deployed Worker runs on Cloudflare, and the family opens the `workers.dev` URL. Their computers talk to Cloudflare, not to this machine.

No public tunnel. A Cloudflare Quick Tunnel, ngrok, and localtunnel all publish a URL on the internet that connects back to the dev server on this computer. This project does not use that. The Vite plugin tunnel shortcut stays off, and `vite.config.ts` does not allow `trycloudflare.com` hosts.

## Phase 1 — Shared room

Minimal version. No game, no scoring, no deploy.

- Name field. Create generates a short code. Join uses that code.
- On connect, the client sends `{ type: "join", name }`. The server adds the socket to `players` and broadcasts the list. `onClose` removes that socket and broadcasts again.

Room state:

```ts
type RoomState = {
  players: { id: string; name: string }[];
};
```

**Done when** two windows in the same code show both names, closing one removes that name from the other, and a phone on the same Wi-Fi can join that room through the `Network` URL.

## Phase 2 — The host can start

Clients send actions. The server updates one state object and broadcasts the whole state. The creator's connection id is `hostId`. Actions are `join` and `start` (`start` is ignored unless the sender is the host).

```ts
type RoomState = {
  players: { id: string; name: string }[];
  hostId: string;
  phase: "lobby" | "playing";
};
```

**Done when** Start switches both windows together, and a third window that joins later opens on `playing`.

## How a game plugs in

The room owns the socket. A game never reads or writes a WebSocket. The room passes a move in, the game returns the next state, and the room sends each player their view. Adding a game is a new module plus one registry entry. Join, choose, start, and move stay the only client messages.

```mermaid
flowchart LR
  shell[RoomShell]
  room[GameRoom]
  module[GameModule]
  shell -->|"join choose start move"| room
  room -->|"apply move"| module
  module -->|"next state"| room
  room -->|"view for that player"| shell
```



```ts
type GameModule<State, Move> = {
  id: string;
  name: string;
  create(players: { id: string; name: string }[]): State;
  parseMove(value: unknown): Move | null;
  apply(state: State, playerId: string, hostId: string, move: Move): State;
  view(state: State, playerId: string): unknown;
};
```

`parseMove` rejects anything that is not a move for that game. `apply` is the only place rules live, including "only the host may take this move." `view` is what that player's screen receives. A simple game can return its whole state. A complex game can hide other players' cards, hands, or roles. The room does not know which.

The registry lives in shared code and is imported by the server and the client. The server uses `create`, `parseMove`, `apply`, and `view`. The client maps the same `id` to a React screen. That screen gets the view and a `sendMove` function. It does not touch the socket. The room shell sends `{ type: "move", move }`. The local bench in Phase 3 calls those same functions in the page, so a game can be played and refined without a room.

After the room exists, the lobby lists every registered game. The host's `choose` action stores that id on the room. Other screens follow the selection. `start` calls `create` on the chosen module. Until the host picks, the selection is the first registered game, so Start still works.

`RoomState` grows two fields: `gameId` for the lobby selection, and `game: { id, state } | null` once play has started. While playing, the broadcast is per connection, because `view` can differ by player. The envelope is still one `state` message.

## Phase 3 — Try any game on this computer

A bench for seeing a game and refining it without a second window, a room code, or a phone. It is not a lobby game and it does not add a socket message. It imports the registry, the module, and the React screen the room already uses.

- The home screen has **Try a game**. It lists every game in the registry.
- Add one or two local names. The bench calls `create` with those names. There is no Durable Object and no WebSocket.
- Pick which local player is acting. A move goes through `parseMove` and `apply` in the page, then that seat's screen renders `view`.
- When there are two names, a second pane shows the other player's view, so a game that hides cards can be checked from both sides.
- If the module has `alarm` and `tick`, the bench runs that clock and calls `tick` when it is due.
- **Play again** calls `create` with the same local names. Leaving the bench returns to the home screen. The real room is unchanged.

**Done when** Multiplication opens from **Try a game**, a full round can be played as two local seats, both views update together, and going back still shows the normal create-or-join screen.

## Phase 4 — One multiplication round

First registered game, on the slot above. The lobby, codes, and host from Phases 1–2 stay as they are. The Phase 3 bench runs this same module on one screen. The lobby lists the registry. With one game, that list has one row, and the host can start it.

[src/shared/games/multiplication.ts](../src/shared/games/multiplication.ts) deals one problem at a time from a short fixed set (for example 6 × 7). A player submits an answer. The server marks it, updates that player's score, and a host move `next` advances. At the end both screens show the scores. `view` returns the full state.

**Done when** the host starts multiplication from the lobby list, two players answer a few problems, and both screens show the same scores.

## Phase 5 — Refresh keeps your seat

A device already keeps a `clientId` in `localStorage` and takes the same seat after a refresh, as long as the Durable Object is still in memory. What is still missing: write `RoomState` with `this.ctx.storage` on every change. On connect, send the saved state. Enable PartyServer hibernation so an idle room can sleep and still restore from storage.

**Done when** a refresh mid-round returns the same problem, score, and players even after the object has slept.

## Phase 6 — Other computers

One Worker on the free plan. The React build is that Worker's static assets, and `GameRoom` is its Durable Object. Family uses the `workers.dev` hostname Wrangler prints. A custom domain can wait.

```mermaid
flowchart TD
  browser[Browser]
  assets[StaticAssets]
  worker[WorkerFetch]
  room[GameRoom]
  browser -->|"GET /"| assets
  browser -->|"wss /parties/game/code"| worker
  worker --> room
```



One-time account setup, from the project directory:

1. Sign up for a free Cloudflare account if there is not one yet.
2. `npx wrangler login` and approve the browser prompt. Credentials stay in Wrangler's local config, outside the repo.
3. If Wrangler asks for a workers.dev subdomain, register one. That choice is once per account.

Publish, and repeat this for every later phase:

1. `npm run preview` and play a round against the production build on localhost.
2. `npm run build`, which writes `dist/` and an output `wrangler.json` pointing at those assets.
3. `npx wrangler deploy`. The first deploy creates the Worker and applies migration `v1`. Wrangler prints `https://family-games.<subdomain>.workers.dev`.
4. Open that URL on two computers, create a room on one, join with the code on the other, and finish a multiplication round.

The migration tag `v1` stays on later deploys. Room storage lives in the Durable Object, so a new script does not wipe games in progress. There are no API keys and no production env vars in this phase. A GitHub Action that deploys on push can wait until the manual command is boring.

**Done when** two computers on different networks finish a multiplication round on the `workers.dev` URL.

## Phase 7 — Pairs

Second module at [src/shared/games/pairs.ts](../src/shared/games/pairs.ts), registered beside multiplication. The lobby already lists games. The host's choice is stored on the room before `start`, and `create` runs the chosen module. No new socket message types.

- 6×6 board. Eighteen emoji from a pool of more than a hundred are placed twice each, so every cell is a card.
- Opening peek shows every card for three seconds, then hides them.
- A flip is a move `apply` accepts only on that player's turn. Two flips per turn. A match stays face up and scores a point. A miss stays visible for one second, then both cards turn face down. The turn then passes.
- `view` hides the identity of face-down cards. Every screen sees the same reveals.
- When every pair is found, the highest score wins. Ties are marked.

**Done when** two players finish a pairs round from the lobby or the try bench.

## After both games

Small follow-ups on the same room. None of them block the first family session.

- A duplicate name gets a numeric suffix.
- If the host disconnects, `hostId` moves to a remaining player.

Play again, back to lobby, and speakable room codes are already in the room.

Accounts, match history, matchmaking, and chat wait until a game needs them.
