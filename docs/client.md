# Browser app

[src/client/main.tsx](../src/client/main.tsx) mounts [src/client/App.tsx](../src/client/App.tsx). Styles are in [src/client/styles.css](../src/client/styles.css).

The app has the name form, a local try bench, and the room. With no room selected, it shows the name form. **Try a game** opens the bench and does not mount a socket. With a room selected, it mounts the socket and shows the code and the player list. Leaving unmounts that socket, which closes the connection.

## Before connecting

The name starts from `sessionStorage` key `family-games-name`. A stable id starts from `localStorage` key `family-games-client-id`, and is created once per browser. The code field starts from `?room=` when that value normalizes to four characters.

**Create a room** generates a code and enters it. **Join**, and Enter inside the code field, enter the typed code. Both require a non-empty name. Entering a room saves the trimmed name and sets `?room` with `history.pushState`. The browser Back button is handled with `popstate`, which leaves the room when the address no longer has a code.

The socket is not opened on the form screen or on the try bench.

## Try a game

**Try a game** on the home screen sets `?try=1` and opens [src/client/bench.tsx](../src/client/bench.tsx). The bench lists every game in the registry. One or two local names are enough. **Start** calls that module's `create` in the page. There is no Durable Object and no WebSocket.

The first name is the host. Choose which local player is acting. That seat's screen is the only one that can send a move. The move goes through `parseMove` and `apply` on this computer, then each seat renders its own `view`. With two names, the other seat stays visible so a game that hides cards can be checked from both sides. A screen that is not acting does not show its controls.

If the module has `alarm` and `tick`, the bench waits until that time and calls `tick` with the page clock. **Play again**, on the host's seat after the round is finished, calls `create` with the same local names. The bench has no **Back to lobby**. **Back** returns to the home screen. A real room is left untouched.

## In the room

`usePartySocket` connects to party `game` and room equal to the code. The host is the page host, so localhost, a Wi-Fi address, and a future deployed URL all use the same client.

When the socket is already open, or opens later, the client sends `{ type: "join", name, clientId }`. Incoming text is parsed with `parseServerMessage`. A state message replaces the room state: the player list, the host, the phase, the selected game, and the round view once play has started. Other text is ignored. Until the first state arrives, the screen does not show the lobby or the playing view.

The stored `clientId` is compared with each player's id to mark **You**, and with `hostId` to mark **Host**. A refresh on the same device joins as the same person.

In the lobby, the room lists every game in the shared registry. The selected row is `gameId`. The host's rows are buttons. Choosing one sends `{ type: "choose", gameId }`. Everyone else sees the same list and cannot change it. The host also sees **Start**, which sends `{ type: "start" }`. Everyone else sees "Waiting for the host to start."

After the server says `phase: "playing"`, every open screen drops the lobby controls. The shell looks up `game.id` in the screen map at [src/client/games/screens.tsx](../src/client/games/screens.tsx) and renders that screen with the view, the player's id, the host's id, and `sendMove`. That screen does not use the socket. `sendMove` sends `{ type: "move", move }` from the shell. When the round is over, the host's screen also gets **Play again** and **Back to lobby**. Those send `again` and `lobby` from the shell. A person who joins a room that is already playing sees that view as soon as the state arrives. **Here now** stays under the round so the live list and the scores stay separate.

The document title is `CODE · Family games` inside a room, `Try · Family games` on the bench, and `Family games` on the form.
