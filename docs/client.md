# Browser app

[src/client/main.tsx](../src/client/main.tsx) mounts [src/client/App.tsx](../src/client/App.tsx). Styles are in [src/client/styles.css](../src/client/styles.css).

The app has two screens. With no room selected, it shows the name form. With a room selected, it mounts the socket and shows the code and the player list. Leaving unmounts that socket, which closes the connection.

## Before connecting

The name starts from `sessionStorage` key `family-games-name`. The code field starts from `?room=` when that value normalizes to four characters.

**Create a room** generates a code and enters it. **Join**, and Enter inside the code field, enter the typed code. Both require a non-empty name. Entering a room saves the trimmed name and sets `?room` with `history.pushState`. The browser Back button is handled with `popstate`, which leaves the room when the address no longer has a code.

The socket is not opened on the form screen.

## In the room

`usePartySocket` connects to party `game` and room equal to the code. The host is the page host, so localhost, a Wi-Fi address, and a future deployed URL all use the same client.

When the socket is already open, or opens later, the client sends `{ type: "join", name }`. Incoming text is parsed with `parseServerMessage`. A state message replaces the room state: the player list, the host, the phase, the selected game, and the round view once play has started. Other text is ignored. Until the first state arrives, the screen does not show the lobby or the playing view.

`socket.id` is compared with each player's id to mark **You**, and with `hostId` to mark **Host**.

In the lobby, the room lists every game in the shared registry. The selected row is `gameId`. The host's rows are buttons. Choosing one sends `{ type: "choose", gameId }`. Everyone else sees the same list and cannot change it. The host also sees **Start**, which sends `{ type: "start" }`. Everyone else sees "Waiting for the host to start."

After the server says `phase: "playing"`, every open screen drops the lobby controls. The shell looks up `game.id` in the screen map at [src/client/games/screens.tsx](../src/client/games/screens.tsx) and renders that screen with the view, the player's id, the host's id, and `sendMove`. That screen does not use the socket. `sendMove` sends `{ type: "move", move }` from the shell. When the round is over, the host's screen also gets **Play again** and **Back to lobby**. Those send `again` and `lobby` from the shell. A person who joins a room that is already playing sees that view as soon as the state arrives. **Here now** stays under the round so the live list and the scores stay separate.

The document title is `CODE · Family games` inside a room and `Family games` on the form.
