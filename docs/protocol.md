# Protocol

[src/shared/protocol.ts](../src/shared/protocol.ts) is imported by the browser and by the room server. Room codes and the shape of socket messages live here so both sides agree.

## Room codes

`createRoomCode()` returns four characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. That set has no `I`, `O`, `0`, or `1`.

`normalizeRoomCode()` uppercases the input, drops any character outside that alphabet, and keeps the first four. The join field uses this on each keystroke. A code is usable only when it is four characters long.

## Names

A join name is trimmed. Empty names are rejected. Names longer than 24 characters are cut to 24. The form uses the same limit.

## Client to server

Six actions:

```ts
{ "type": "join", "name": "Ada", "clientId": "3a1f0c9e8b7d6a554433221100ffeedd" }
{ "type": "choose", "gameId": "multiplication" }
{ "type": "start" }
{ "type": "again" }
{ "type": "lobby" }
{ "type": "move", "move": { "type": "answer", "value": 42, "index": 0 } }
```

`parseClientMessage()` returns one of those objects, or `null` when the text is not JSON or not one of those actions. A join needs a usable name and a `clientId` of 1 to 40 characters from `a-z`, `0-9`, and `-` (the same shape as a game id). The browser stores that id in `localStorage` so a refresh on the same device is still the same person. It is 32 hex characters from `crypto.getRandomValues`, so it works on `http://` LAN addresses as well as localhost. A choose needs a `gameId` of that same shape. A move needs a `move` field; the value itself can be anything, and the selected game decides whether it is a real move. The server ignores `null`.

## Server to client

One message:

```ts
{
  "type": "state",
  "state": {
    "players": [{ "id": "<client id>", "name": "Ada" }],
    "hostId": "<client id>",
    "phase": "lobby",
    "gameId": "multiplication",
    "game": null
  }
}
```

`phase` is `"lobby"` or `"playing"`. `hostId` is the client id of the host. `gameId` is the game selected in the lobby. `game` is `null` until the host starts. After that it is `{ "id", "state" }`, and `state` is that player's view of the round rather than a second message type.

`parseServerMessage()` returns that object, or `null` when `players` is missing, any entry lacks a string `id` and `name`, `hostId` is missing, `phase` is neither lobby nor playing, `gameId` is not a usable id, or `game` is neither `null` nor an object with an id and a `state` field. The client ignores `null`.

`id` is the client's stored id, not the socket id. The browser uses it to decide which row is **You**, and compares it with `hostId` to decide who sees **Start**, the game choice, and host-only moves.
