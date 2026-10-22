# Shared room

People in one room see the same list of names. There is no account. A person types a name, then creates a room or joins one with a code.

## Create

**Create a room** asks the browser for a four-character code and opens that room. The code is stored in the page address as `?room=CODE`, so another window on the same computer can open the same link.

The code uses the alphabet in [protocol.md](protocol.md). Letters and digits that are easy to mix up when read aloud are left out.

## Join

**Join** opens the room for the code in the form. The address `?room=CODE` fills that field in. It does not enter the room until the person chooses Join and has typed a name.

## Who is here

The list is whatever the server last sent. The row that matches this browser's socket is marked **You**.

- One connected person sees "Waiting for someone to join."
- Before the first list arrives, the page says "Connecting…" or "Joining…".
- If the socket drops and the client is trying again, the page says "Reconnecting…".

## Leave

**Leave room** clears `?room` from the address and closes the socket. The server then removes that name and tells everyone who is left.

Closing the tab or the browser does the same removal. The name is not stored on the server after the socket is gone. Opening the room again sends a new join and the name comes back as a new connection.

The name for this tab is kept in `sessionStorage` under `family-games-name`, so a refresh on the same tab still has it. Another tab has its own name.
