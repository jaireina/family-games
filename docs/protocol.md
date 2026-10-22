# Protocol

[src/shared/protocol.ts](../src/shared/protocol.ts) is imported by the browser and by the room server. Room codes and the shape of socket messages live here so both sides agree.

## Room codes

`createRoomCode()` returns four characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. That set has no `I`, `O`, `0`, or `1`.

`normalizeRoomCode()` uppercases the input, drops any character outside that alphabet, and keeps the first four. The join field uses this on each keystroke. A code is usable only when it is four characters long.

## Names

A join name is trimmed. Empty names are rejected. Names longer than 24 characters are cut to 24. The form uses the same limit.

## Client to server

One message today:

```ts
{ "type": "join", "name": "Ada" }
```

`parseClientMessage()` returns that object, or `null` when the text is not JSON or not a join with a usable name. The server ignores `null`.

## Server to client

One message today:

```ts
{
  "type": "state",
  "state": {
    "players": [{ "id": "<socket id>", "name": "Ada" }]
  }
}
```

`parseServerMessage()` returns that object, or `null` when `players` is missing or any entry lacks a string `id` and `name`. The client ignores `null`.

`id` is the PartySocket connection id. The browser uses it to decide which row is **You**.
