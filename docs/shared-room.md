# Shared room

People in one room see the same list of names. There is no account. A person types a name, then creates a room or joins one with a code.

## Create

**Create a room** asks the browser for a four-character code and opens that room. The code is stored in the page address as `?room=CODE`, so another window on the same computer can open the same link.

The code uses the alphabet in [protocol.md](protocol.md). Letters and digits that are easy to mix up when read aloud are left out.

## Join

**Join** opens the room for the code in the form. The address `?room=CODE` fills that field in. It does not enter the room until the person chooses Join and has typed a name.

## Who is here

The list is whatever the server last sent. The row that matches this browser's stored client id is marked **You**. The row that matches `hostId` is marked **Host**. The first person in an empty room is the host. Creating a room is that first join.

- The host, when they are the only person in the lobby, sees "Waiting for someone to join."
- Before the first state arrives, the page says "Connecting…" or "Joining…".
- If the socket drops and the client is trying again, the page says "Reconnecting…".

## Game

Under the names, the lobby lists the games from the registry. The first game is selected as soon as the room exists, before anyone presses it. The host can choose a row. That sends `choose`, and the other screens mark the same row. A person who is not the host sees the list and does not get buttons.

The list has Multiplication, Pairs, and Planes. Each game’s rules and mechanics are linked from [games.md](games.md).

## Start

The host sees **Start** in the lobby. Choosing it sends `start`. The server starts the selected game and every open screen switches together: the label becomes **Playing**, **Start** is gone, and the round replaces the lobby controls.

Someone who is not the host sees "Waiting for the host to start." Their screen switches when the host starts. A third person who joins after that opens on **Playing**. They see the round, and they are not given a score for it. The round itself is described in [games.md](games.md).

If the host leaves while other people are still in the lobby, those people see "The host has left." Start stays with that person's client id. If they open the room again on the same device, they are still the host. A host-only move during a round stays with that same client id. Multiplication does not use one while the problems are on screen: the 10-second clock moves the round on. When the round is over, **Play again** and **Back to lobby** belong to the host. Everyone else waits. The room keeps a **Session wins** tally for first-place finishes across rounds in that room; it resets when the room empties.

## Leave

**Leave room** clears `?room` from the address and closes the socket. The server then removes that name and tells everyone who is left.

Closing the tab or the browser does the same removal from **Here now**. A score earned in a round that is still going stays on that round until the room is empty. Opening the room again on the same device sends `join` with the same client id and takes the earlier seat, including that score. If it was that person's turn when they left, the turn moves on so the others are not stuck. They can watch until it comes around again.

The name for this tab is kept in `sessionStorage` under `family-games-name`, so a refresh on the same tab still has it. Another tab has its own name. The client id is kept in `localStorage` under `family-games-client-id`, so it survives a refresh.
