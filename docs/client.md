# Browser app

[src/client/main.tsx](../src/client/main.tsx) mounts [src/client/App.tsx](../src/client/App.tsx). Styles are in [src/client/styles.css](../src/client/styles.css).

The app has two screens. With no room selected, it shows the name form. With a room selected, it mounts the socket and shows the code and the player list. Leaving unmounts that socket, which closes the connection.

## Before connecting

The name starts from `sessionStorage` key `family-games-name`. The code field starts from `?room=` when that value normalizes to four characters.

**Create a room** generates a code and enters it. **Join**, and Enter inside the code field, enter the typed code. Both require a non-empty name. Entering a room saves the trimmed name and sets `?room` with `history.pushState`. The browser Back button is handled with `popstate`, which leaves the room when the address no longer has a code.

The socket is not opened on the form screen.

## In the room

`usePartySocket` connects to party `game` and room equal to the code. The host is the page host, so localhost, a Wi-Fi address, and a future deployed URL all use the same client.

When the socket is already open, or opens later, the client sends `{ type: "join", name }`. Incoming text is parsed with `parseServerMessage`. A state message replaces the player list. Other text is ignored.

`socket.id` is compared with each player's id to mark **You**.

The document title is `CODE · Family games` inside a room and `Family games` on the form.
