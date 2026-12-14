# Planes

Planes is a shared side-scroll race. Every seated player flies at the same time on the same course. The first plane to the finish line wins. The rules live in [src/shared/games/planes.ts](../src/shared/games/planes.ts). Phaser only draws that state, in [src/client/games/planes-scene.ts](../src/client/games/planes-scene.ts) and [src/client/games/planes.tsx](../src/client/games/planes.tsx). How games plug into the room is in [games.md](games.md).

## Rules

### Goal

Be the first plane to reach the green finish line on the right. When someone finishes, the race ends for everyone. Progress is how far each plane got along the course. Other planes do not keep racing after the winner lands.

### Levels

There are two levels today (`MAX_LEVEL` is 2). **Start** from the lobby always opens Level 1.

The host picks the level with the **Level 1** / **Level 2** buttons:

- During the countdown, before anyone is flying
- After the race is over, before **Play again**

Changing level during countdown rebuilds that course and restarts the countdown. Changing it after the race only selects which course **Play again** will load. Finishing a level does not advance automatically. **Play again** replays the level the host has selected. **Back to lobby** then **Start** begins Level 1 again.

### Starting

Everyone who was in the room when the host pressed **Start** gets a plane. Colors come from a fixed palette in seat order. Every plane sits on the ground at the left, with a small horizontal stagger so seats are not stacked on one pixel.

A three-second countdown runs on every screen. Nothing moves during it. When the countdown hits zero, the race is live, but each plane still waits on the ground until that player’s first flap.

Someone who joins after the race has started can watch. They do not get a plane.

### Flying

Every plane starts on the ground and stays there until that player taps (or presses Space). The first flap takes off: from then on the plane drifts forward on its own and gravity pulls it down. More taps climb. Without flaps after takeoff, the plane sinks.

You can flap while waiting on the ground, while flying, or while climbing out after a crash (invincible). You cannot flap while frozen, while reconnecting, after you have finished, or if you are only watching.

### Hazards

The course has a ceiling and a ground. Hitting either one crashes you.

**Clouds** sit still. Touching a cloud crashes you.

**Crows** are the dark birds. They fly left along the course and wrap back in from the right. Touching a crow crashes you. Level 1 has only clouds and crows.

**Woodpeckers** are larger red birds. They appear on Level 2 and up. They also fly left and wrap. Touching a woodpecker does not freeze you: it knocks the plane back a short distance and gives a brief invincible window so the same bird does not hit again immediately.

A crash (bounds, cloud, or crow) freezes that plane for two seconds. It stops in place. Other planes keep flying. After the freeze, that plane is invincible for a short moment so a flap can climb clear. Hazards and bounds do not crash an invincible plane. When invincibility ends, normal flying resumes.

### Disconnects

If a seated player closes the page or loses the socket, their plane waits in place (away). It does not keep drifting. When that same device rejoins with the same client id, the plane can fly again from where it waited. A refresh on the same device keeps the seat.

### Winning and ranking

The first plane whose nose reaches the finish ends the round. That player is the winner. The results overlay lists every plane by place: the winner first, then everyone else by how far they got. Finished planes show as finished. Others show progress as a percent of the course, or Crashed / Away when that is their status.

The host can choose a level, **Play again**, or **Back to lobby**. Everyone else waits for the host. Closing the results overlay still leaves those host controls under the race list. Session wins for the room are listed under the race.

### Full screen

**Full screen** expands the course. On phones and desktops that support the Fullscreen API, the browser goes true fullscreen. On iPad and other browsers that do not, the course fills the viewport instead. Countdown and results show on top of the course in both modes. Exit with the same button, Escape (immersive fallback), or the browser’s own fullscreen exit.

## Mechanics

### Module contract

Id `planes`, lobby name Planes. Registered in [src/shared/games/registry.ts](../src/shared/games/registry.ts). Screen map entry in [src/client/games/screens.tsx](../src/client/games/screens.tsx).

| Hook | Behavior |
| --- | --- |
| `create` | Seats every lobby player, builds Level 1, starts `countdown` |
| `again` | Rebuilds the **same** selected `level` with the current players |
| `parseMove` | `{ "type": "flap" }` or host `{ "type": "setLevel", "level": 1 \| 2 }` |
| `apply` | Flap while on the ground, flying, or invincible; host `setLevel` during countdown or done |
| `view` | Returns the full shared state (nothing hidden per player) |
| `alarm` / `tick` | Countdown wake-up, then ~40ms simulation steps while flying |
| `leave` | Marks missing seats away (or reconnects them); does not end the race |
| `finished` | True when `phase` is `done` |
| `winners` | The plane that reached the finish first |

### Phases

- **countdown** — three seconds (`countdownUntil`). Alarm wakes at that time. `tick` then sets `phase` to `flying` and `simTime` to now. Host may `setLevel` here.
- **flying** — room alarm about every 40ms. Each `tick` advances simulation by the elapsed time, capped at 500ms per wake, in 20ms substeps. Birds move on this clock. A plane with `flaps === 0` still sits on the ground until its first flap. Level cannot change.
- **done** — set the instant the first plane reaches `FINISH_X` (3520). No further sim ticks. Alarm returns `null`. Host may `setLevel` (updates `level` for the next `again`) without rebuilding until **Play again**.

### Levels and courses

`level` is stored on the state. Both courses span the full finish at x = 3520 (double the earlier race length). Hazard x positions are stretched across that length. `courseForLevel` picks:

- **Level 1** — `LEVEL_1_OBSTACLES`: five clouds and five crows.
- **Level 2** — `LEVEL_2_OBSTACLES`: denser than Level 1 — more clouds and seven woodpeckers, with a few crows still in the mix.

`RANDOMIZE_COURSE` is false. Set it true to keep each level’s hazards and sizes and pick new heights each round.

### Flight model

World height is 270. Finish is at x = 3520 (double the original length). Plane box is 32×20. Ceiling band is 12 tall; ground band is 16 tall. Planes spawn on the ground floor with a small x stagger so seats do not stack perfectly.

While `flaps` is still 0 and status is `flying`, the plane does not advance or fall. The first flap starts normal flight.

While flying or invincible after takeoff:

- Horizontal speed is constant 145 world units per second.
- Vertical velocity gains gravity 820 per second, capped at fall speed 340.
- A flap sets vertical velocity to −310 (up).
- Position is pinned inside the ceiling and ground when needed.

Frozen planes do not move until `frozenUntil`. Then they become invincible for 1200ms with vertical velocity cleared. Away or disconnected planes do not advance.

### Collisions

Hitboxes sit inside the painted sprites so a crash matches what you see:

- Plane: 6px inset on x, 4px on y.
- Cloud: 8px inset.
- Crow: 5px inset.
- Woodpecker: 6px inset.

Bounds, clouds, and crows freeze for 2000ms. A woodpecker knockback moves the plane left by 110 (not past the start x), gives a small upward nudge, and 700ms of invincibility.

### Birds

Crows and woodpeckers move left at 95 units per second. When a bird’s right edge passes −100, it wraps to finish + 140.

Crow size on the course is 36×26. Woodpecker is 44×32.

### Client prediction

The screen counts local flaps ahead of the server. While a flap is pending, Phaser runs `extrapolate` on the last server snapshot: apply that seat’s pending flap, then simulate up to 120ms forward so the climb shows before the next room tick. The shared module owns that extrapolation so the try bench and the room match.

### Drawing

Phaser uses a 480×270 logical size, FIT scale, `expandParent: false` so mobile layout does not grow past the stage. Soft cloud ellipses, crow sprites, and red woodpecker sprites (flipped on x) are drawn from the obstacle list. Changing level clears and rebuilds that course art. The camera follows your plane, or the leader if you are watching. Labels sit above each plane. Invincible planes pulse opacity.

### UI overlays

Countdown and celebration are HTML over the stage wrap, not Phaser text, so they stay sharp and work in fullscreen.

Celebration ranks winner first, then by x position. It lives inside the stage wrap so native fullscreen still shows it. While it is open, the WebGL canvas is hidden so Android Chrome does not paint the canvas above the HTML. The host’s level picker appears on the results panel and under the stage.

### Full screen implementation

**Full screen** calls `requestFullscreen` on the stage wrap when the browser allows it. Listeners cover `fullscreenchange` and `webkitfullscreenchange`.

If native fullscreen is missing or fails (common on iPad), the wrap gets `is-immersive`: `position: fixed`, full viewport with `100dvh` and safe-area padding, high z-index, and `html.planes-immersive-open` locks page scroll. Escape clears that fallback. Phaser `scale.refresh()` runs after enter/exit so the canvas refits.

### Seats and host actions

Only people present at `create` / `again` are planes. Late joiners see the round and a watch banner. Host **Play again** / **Back to lobby** use the shared room `again` and `lobby` messages after `finished` is true. Room `again` calls the module’s `again` hook so the selected level is kept.
