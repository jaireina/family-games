# Pairs

[src/shared/games/pairs.ts](../src/shared/games/pairs.ts) is the second module. Its id is `pairs` and the lobby name is Pairs. How games plug into the room is in [games.md](games.md).

## Rules

`create` copies the players into a score list at zero and fills a 6×6 board. It draws 18 emoji from a fixed pool of common faces, animals, food, and symbols, then places each emoji on two random cells, so every cell is a card. A three-second get-ready countdown runs first. Then for three seconds every card is face up (peek). After that the cards turn face down and the first seated player may move.

A player sends `{ "type": "flip", "index": 14 }` for a cell from 0 through 35. Only the player whose turn it is may flip, and only a face-down card. The first flip shows that card to every screen. The second flip shows the other card. Both cards then stay visible for a short pause so every screen can catch up. The board stays locked during that pause: a match marks them and scores a point, a miss turns them face down afterward, and only then does the next seated player's turn begin. Someone who was not in the room when the round started is not on the list, and a flip from them is ignored. On a screen that is waiting, the face-down cards are locked and the banner says who the turn belongs to. That banner has a fixed height so the grid does not jump. A tap on a card marks it selected at once, so a slow screen can still take a second flip. When the round ends, every screen opens a short celebration: flying emoji sit on top of the dim overlay, the winner (or a tie) is named, and the ranking lists place, name, and pair count. The host can play again from there or close it to use the buttons under the board.

When every pair is found, the round ends. The winner is the highest pair count. That row is marked Winner. When the highest count is shared, those rows are marked Tied.

`finished` is true once the board is clear of unmatched cards. Every screen opens a results overlay with the winner (most pairs) and a ranked list. The host then sees **Play again** and **Back to lobby**. Play again sends `again`. Back to lobby sends `lobby`. Everyone else sees "Waiting for the host." Session wins for the room are listed under the round.

If that person disconnects on their turn, `leave` passes the turn to the next seated person who is still connected and clears any half-finished flip. A refresh on the same device takes the earlier seat and score. They play when the turn comes around again.

## Mechanics

Phases are `countdown`, `peek`, `turn`, `miss`, `match`, and `done`. `view` hides the emoji on face-down cards. Revealed and matched cells keep their kind and include the emoji. `remainingMs` is the time left on the start countdown, the peek, or a match or miss pause. Every screen in the round sees the same board. `winners` returns everyone tied for the highest pair count.

The screen is [src/client/games/pairs.tsx](../src/client/games/pairs.tsx).
