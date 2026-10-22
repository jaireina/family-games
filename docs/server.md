# Room server

[src/server/index.ts](../src/server/index.ts) is the Worker entry. It exports the `GameRoom` Durable Object and a `fetch` handler.

## Routing

`fetch` calls `routePartykitRequest`. A socket to `/parties/game/<code>` is handed to the `GameRoom` object named `<code>`. Any other path that reaches the Worker gets a 404. The React page is served as a static asset and does not go through this handler. That split is set in [wrangler.jsonc](../wrangler.jsonc): `not_found_handling` is `single-page-application`, and `run_worker_first` is `/parties/*`.

The party name `game` comes from the binding name `Game`, not from the class name `GameRoom`. Renaming the binding changes the URL the client must use.

The class is registered as a SQLite Durable Object in migration `v1`. The room list itself is not written to storage yet. SQLite is required so the object can be created on the Workers free plan.

## Who is in the room

`GameRoom` keeps `#players`, a map from connection id to `{ id, name }`.

On a text message, the room parses a join. A valid join sets that connection's player and broadcasts the whole list. A second join from the same connection replaces the name.

On close, the room removes that connection and broadcasts again. It skips the removal when `getConnection` still has a different connection object for the same id, so a reconnect that reuses the id does not delete the person who just came back.

Anything that is not a string, or not a valid join, is ignored.

## What is not saved

The map lives in the object's memory. Hibernation is off, so an open socket keeps the object awake. If the object is evicted after everyone has gone, the next join starts from an empty list. Clients send `join` again whenever their socket opens, which puts them back on the list.

`broadcast` sends the state message to every connection, including the one that just joined.
