# Room server

[src/server/index.ts](../src/server/index.ts) is the Worker entry. It exports the `GameRoom` Durable Object and a `fetch` handler.

## Routing

`fetch` calls `routePartykitRequest`. A socket to `/parties/game/<code>` is handed to the `GameRoom` object named `<code>`. Any other path that reaches the Worker gets a 404. The React page is served as a static asset and does not go through this handler. That split is set in [wrangler.jsonc](../wrangler.jsonc): `not_found_handling` is `single-page-application`, and `run_worker_first` is `/parties/*`.

The party name `game` comes from the binding name `Game`, not from the class name `GameRoom`. Renaming the binding changes the URL the client must use.

The class is registered as a SQLite Durable Object in migration `v1`. The room list itself is not written to storage yet. SQLite is required so the object can be created on the Workers free plan.

## Room state

`GameRoom` keeps one `#state` object:

```ts
{
  players: { id: string; name: string }[];
  hostId: string;
  phase: "lobby" | "playing";
  gameId: string;
  game: { id: string; state: unknown } | null;
}
```

`gameId` starts as the first entry in the [game registry](games.md). `game` stays `null` until a round starts. The object inside `game.state` is the module's own state. A valid action updates that object, then the room sends a `state` message.

The room also keeps `#seats`, a map from the live socket id to that person's `clientId`. Host checks, moves, and `view` use the client id, not the socket id.

In the lobby, one `broadcast` sends the same state to every connection, including the sender. While a round is playing, the room sends each connection its own message. `game.state` in that message is `view(state, clientId)` for the module that is running. The message type is still `state`.

`join` needs a `clientId`. That id is the player's id for the rest of the session. The room maps the live socket to it. A second join with the same `clientId` (a refresh, a dropped socket, another tab on the same device) keeps the same seat and name, including the score from a round in progress. A second join from the same socket only replaces the name. The first join in an empty room sets `hostId` to that client id, sets `phase` back to `"lobby"`, sets `gameId` to the first registered game, and clears `game`. Later joins leave `hostId`, `phase`, `gameId`, and `game` as they are, including when the room is already `"playing"`. A person whose `clientId` is new during a round is on the player list and is not added to the round that already started.

`choose` sets `gameId` only when the sender is the host, the room is still `"lobby"`, and the id is in the registry. Choosing the id that is already selected does nothing. Any other sender is ignored.

`start` runs only when the sender is the host and the room is still `"lobby"`. It looks up `gameId`, or the first registered game when that id is not in the registry, calls that module's `create` with the current players, stores the result on `game`, and sets `phase` to `"playing"`. A second start is ignored.

`again` runs only when the sender is the host, a round is in progress, and that module says the round is finished. It calls `create` again with the people still in the room and keeps `phase` on `"playing"`. Someone who left is not in the new round. Someone who is still here, including a person who joined to watch the last round, is.

`lobby` runs in that same finished moment, and only for the host. It sets `phase` back to `"lobby"`, clears `game`, and leaves `gameId` as it was. The alarm is cleared with the round.

`move` runs only while a round is playing. The room asks the module to parse the payload. `null` is ignored. Otherwise `apply` returns the next state. If that is the same state as before, the move changed nothing and the room does not send again.

After a start, a play again, or a move that changed the state, the room asks the module for `alarm`. A timestamp arms a Durable Object alarm. `null` clears it. When the alarm fires, `tick` receives the server clock and returns the next state. That is how a multiplication turn ends at 10 seconds without a client message, and how a pairs match or miss pause ends. After `tick`, and after join or close, the room calls `leave` with the client ids still connected so a turn cannot sit on someone who is gone. Returning to the lobby, or the last person leaving the room, clears the alarm.

On close, the room drops that socket. If another socket still holds the same `clientId`, the person stays. Otherwise they leave **Here now**. `hostId` stays on that client id, so the host can refresh and still host. If they are gone, nobody else can start or take a host-only move until they rejoin. When a round is playing, the room then asks the module to `leave` with the client ids that are still connected, so a turn does not wait on someone who is gone. When the last person leaves, the object resets to an empty lobby so the next join becomes the host.

Anything that is not a string, or not a valid action, is ignored.

## What is not saved

`#state` lives in the object's memory, including the round in progress. Hibernation is off, so an open socket keeps the object awake. If the object is evicted after everyone has gone, the next join starts from an empty lobby. Clients send `join` again whenever their socket opens, which puts them back on the list.
