import type { Player } from "../protocol";
import { START_COUNTDOWN_MS } from "./start-countdown";
import type { GameModule, RoundWinner } from "./types";

export const WORLD_HEIGHT = 270;
export const FINISH_X = 3520;
export const PLANE_W = 32;
export const PLANE_H = 20;
export const CEILING_H = 12;
export const GROUND_H = 16;
export const MAX_LEVEL = 2;
/** Set true to place the same hazards at new heights each round. */
export const RANDOMIZE_COURSE = false;

const TICK_MS = 40;
const FREEZE_MS = 2_000;
const INVINCIBLE_MS = 1_200;
/** Brief shield after a woodpecker knockback so the same bird does not hit again. */
const BOUNCE_INVINCIBLE_MS = 700;
const WOODPECKER_KNOCKBACK = 110;
const PLANE_START_X = 36;
const FORWARD_SPEED = 145;
/** Crows and woodpeckers fly left, a bit slower than planes fly right. */
const BIRD_SPEED = 95;
const GRAVITY = 820;
const FLAP_VELOCITY = -310;
const MAX_FALL = 340;
const STEP_MS = 20;
const BIRD_WRAP_LEFT = -100;
const BIRD_WRAP_RIGHT = FINISH_X + 140;

const PLANE_COLORS = ["#e23d3d", "#2f6fed", "#1f9d55", "#e0a106", "#9b4dca", "#e86f1a", "#0e9aa7", "#d63d7a"];

export type ObstacleKind = "cloud" | "crow" | "woodpecker";

export type Obstacle = {
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type PlaneStatus = "flying" | "frozen" | "invincible" | "away" | "finished";

export type Plane = {
  playerId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  vy: number;
  flaps: number;
  status: PlaneStatus;
  connected: boolean;
  frozenUntil: number | null;
  invincibleUntil: number | null;
};

export type PlanesPhase = "countdown" | "flying" | "done";

export type PlanesState = {
  level: number;
  planes: Plane[];
  obstacles: Obstacle[];
  phase: PlanesPhase;
  simTime: number;
  countdownUntil: number;
  winnerId: string | null;
};

export type PlanesMove = { type: "flap" } | { type: "setLevel"; level: number };

/** Level 1 course: clouds and crows only. X positions span the doubled finish. */
const LEVEL_1_OBSTACLES: Obstacle[] = [
  { kind: "cloud", x: 560, y: 36, w: 78, h: 40 },
  { kind: "crow", x: 860, y: 168, w: 36, h: 26 },
  { kind: "cloud", x: 1120, y: 150, w: 86, h: 44 },
  { kind: "crow", x: 1440, y: 64, w: 36, h: 26 },
  { kind: "cloud", x: 1720, y: 188, w: 90, h: 42 },
  { kind: "crow", x: 2040, y: 96, w: 36, h: 26 },
  { kind: "cloud", x: 2320, y: 40, w: 74, h: 38 },
  { kind: "crow", x: 2640, y: 176, w: 36, h: 26 },
  { kind: "cloud", x: 2960, y: 112, w: 88, h: 44 },
  { kind: "crow", x: 3240, y: 48, w: 36, h: 26 },
];

/** Level 2+: denser clouds and woodpeckers that knock back, plus a few crows. */
const LEVEL_2_OBSTACLES: Obstacle[] = [
  { kind: "cloud", x: 420, y: 160, w: 82, h: 42 },
  { kind: "crow", x: 620, y: 48, w: 36, h: 26 },
  { kind: "woodpecker", x: 820, y: 130, w: 44, h: 32 },
  { kind: "cloud", x: 1020, y: 28, w: 90, h: 44 },
  { kind: "woodpecker", x: 1220, y: 180, w: 44, h: 32 },
  { kind: "cloud", x: 1420, y: 110, w: 78, h: 40 },
  { kind: "crow", x: 1580, y: 56, w: 36, h: 26 },
  { kind: "woodpecker", x: 1760, y: 150, w: 44, h: 32 },
  { kind: "cloud", x: 1940, y: 36, w: 86, h: 42 },
  { kind: "woodpecker", x: 2120, y: 88, w: 44, h: 32 },
  { kind: "cloud", x: 2300, y: 188, w: 88, h: 42 },
  { kind: "crow", x: 2460, y: 70, w: 36, h: 26 },
  { kind: "woodpecker", x: 2640, y: 160, w: 44, h: 32 },
  { kind: "cloud", x: 2820, y: 48, w: 80, h: 40 },
  { kind: "woodpecker", x: 3000, y: 120, w: 44, h: 32 },
  { kind: "cloud", x: 3180, y: 176, w: 84, h: 42 },
  { kind: "woodpecker", x: 3340, y: 54, w: 44, h: 32 },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBird(kind: ObstacleKind): boolean {
  return kind === "crow" || kind === "woodpecker";
}

function courseForLevel(level: number): Obstacle[] {
  const base = level <= 1 ? LEVEL_1_OBSTACLES : LEVEL_2_OBSTACLES;
  if (!RANDOMIZE_COURSE) return base.map((item) => ({ ...item }));
  return base.map((item) => ({
    ...item,
    y: 20 + Math.floor(Math.random() * (WORLD_HEIGHT - item.h - 48)),
  }));
}

function startY(): number {
  return WORLD_HEIGHT - GROUND_H - PLANE_H;
}

function startX(index: number): number {
  return PLANE_START_X + index * 10;
}

/** Keep the plane hitbox inside the painted body so a crash matches what you see. */
const PLANE_PAD_X = 6;
const PLANE_PAD_Y = 4;

function obstaclePad(kind: ObstacleKind): number {
  if (kind === "cloud") return 8;
  if (kind === "woodpecker") return 6;
  return 5;
}

function overlaps(x: number, y: number, obstacle: Obstacle): boolean {
  const pad = obstaclePad(obstacle.kind);
  const left = x + PLANE_PAD_X;
  const top = y + PLANE_PAD_Y;
  const right = x + PLANE_W - PLANE_PAD_X;
  const bottom = y + PLANE_H - PLANE_PAD_Y;
  const ox = obstacle.x + pad;
  const oy = obstacle.y + pad;
  const oright = obstacle.x + obstacle.w - pad;
  const obottom = obstacle.y + obstacle.h - pad;
  return left < oright && right > ox && top < obottom && bottom > oy;
}

function hitsBounds(y: number): boolean {
  return y < CEILING_H || y + PLANE_H > WORLD_HEIGHT - GROUND_H;
}

function pinY(y: number): number {
  const floor = WORLD_HEIGHT - GROUND_H - PLANE_H;
  return Math.max(CEILING_H, Math.min(floor, y));
}

function stepPlane(plane: Plane, dt: number, now: number, obstacles: Obstacle[]): Plane {
  if (plane.status === "finished") return plane;

  if (plane.status === "frozen") {
    if (now < (plane.frozenUntil ?? 0)) return plane;
    if (!plane.connected) return { ...plane, status: "away", frozenUntil: null, vy: 0 };
    return {
      ...plane,
      status: "invincible",
      invincibleUntil: now + INVINCIBLE_MS,
      frozenUntil: null,
      vy: 0,
    };
  }

  if (!plane.connected || plane.status === "away") return plane;

  // Sit on the ground until the first flap — no forward drift or gravity yet.
  if (plane.flaps === 0 && plane.status === "flying") {
    return { ...plane, y: startY(), vy: 0 };
  }

  let status: PlaneStatus = plane.status;
  if (status === "invincible" && now >= (plane.invincibleUntil ?? 0)) status = "flying";

  const vy = Math.min(MAX_FALL, plane.vy + GRAVITY * dt);
  const x = plane.x + FORWARD_SPEED * dt;
  let y = plane.y + vy * dt;

  if (x >= FINISH_X) return { ...plane, x: FINISH_X, y: pinY(y), vy, status: "finished" };

  if (status === "invincible") {
    return { ...plane, x, y: pinY(y), vy, status, invincibleUntil: plane.invincibleUntil };
  }

  if (hitsBounds(y)) {
    return { ...plane, x, y: pinY(y), vy: 0, status: "frozen", frozenUntil: now + FREEZE_MS };
  }

  for (const obstacle of obstacles) {
    if (!overlaps(x, y, obstacle)) continue;
    if (obstacle.kind === "woodpecker") {
      return {
        ...plane,
        x: Math.max(PLANE_START_X, x - WOODPECKER_KNOCKBACK),
        y: pinY(y),
        vy: Math.min(vy, FLAP_VELOCITY * 0.35),
        status: "invincible",
        invincibleUntil: now + BOUNCE_INVINCIBLE_MS,
        frozenUntil: null,
      };
    }
    return { ...plane, x, y: pinY(y), vy: 0, status: "frozen", frozenUntil: now + FREEZE_MS };
  }

  return { ...plane, x, y, vy, status, invincibleUntil: null };
}

function stepBirds(obstacles: Obstacle[], dt: number): Obstacle[] {
  return obstacles.map((obstacle) => {
    if (!isBird(obstacle.kind)) return obstacle;
    let x = obstacle.x - BIRD_SPEED * dt;
    if (x + obstacle.w < BIRD_WRAP_LEFT) x = BIRD_WRAP_RIGHT;
    return { ...obstacle, x };
  });
}

function advance(state: PlanesState, dtMs: number, now: number): PlanesState {
  if (state.phase !== "flying" || dtMs <= 0) return state;
  const dt = dtMs / 1000;
  const obstacles = stepBirds(state.obstacles, dt);
  let winnerId = state.winnerId;
  let phase: PlanesPhase = "flying";
  const planes: Plane[] = [];

  for (const plane of state.planes) {
    if (phase === "done") {
      planes.push(plane);
      continue;
    }
    const moved = stepPlane(plane, dt, now, obstacles);
    if (moved.status === "finished" && !winnerId) {
      winnerId = moved.playerId;
      phase = "done";
    }
    planes.push(moved);
  }

  return { ...state, planes, obstacles, phase, winnerId, simTime: now };
}

function run(state: PlanesState, durationMs: number): PlanesState {
  let current = state;
  let left = durationMs;
  while (left > 0 && current.phase === "flying") {
    const step = Math.min(STEP_MS, left);
    current = advance(current, step, current.simTime + step);
    left -= step;
  }
  return current;
}

function withFlap(state: PlanesState, playerId: string): PlanesState {
  const plane = state.planes.find((item) => item.playerId === playerId);
  if (!plane || !plane.connected) return state;
  if (plane.status !== "flying" && plane.status !== "invincible") return state;
  return {
    ...state,
    planes: state.planes.map((item) => (item.playerId === playerId ? { ...item, vy: FLAP_VELOCITY, flaps: item.flaps + 1 } : item)),
  };
}

/** Move the snapshot forward a little so a tap shows up before the next server tick. */
export function extrapolate(state: PlanesState, elapsedMs: number, pendingPlayerId: string | null): PlanesState {
  if (state.phase !== "flying") return state;
  const duration = Math.max(0, Math.min(120, elapsedMs));
  const flapped = pendingPlayerId ? withFlap(state, pendingPlayerId) : state;
  if (duration === 0) return flapped;
  return run(flapped, duration);
}

function createAtLevel(players: Player[], level: number): PlanesState {
  const now = Date.now();
  const safeLevel = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level) || 1));
  return {
    level: safeLevel,
    planes: players.map((player, index) => ({
      playerId: player.id,
      name: player.name,
      color: PLANE_COLORS[index % PLANE_COLORS.length] ?? "#e23d3d",
      x: startX(index),
      y: startY(),
      vy: 0,
      flaps: 0,
      status: "flying",
      connected: true,
      frozenUntil: null,
      invincibleUntil: null,
    })),
    obstacles: courseForLevel(safeLevel),
    phase: "countdown",
    simTime: now,
    countdownUntil: now + START_COUNTDOWN_MS,
    winnerId: null,
  };
}

function create(players: Player[]): PlanesState {
  return createAtLevel(players, 1);
}

/** Replay the same selected level. Host changes level with `setLevel` before this. */
function again(state: PlanesState, players: Player[]): PlanesState {
  return createAtLevel(players, state.level);
}

function parseMove(value: unknown): PlanesMove | null {
  if (!isRecord(value)) return null;
  if (value.type === "flap") return { type: "flap" };
  if (value.type !== "setLevel") return null;
  if (typeof value.level !== "number" || !Number.isInteger(value.level)) return null;
  if (value.level < 1 || value.level > MAX_LEVEL) return null;
  return { type: "setLevel", level: value.level };
}

function apply(state: PlanesState, playerId: string, hostId: string, move: PlanesMove): PlanesState {
  if (move.type === "flap") {
    if (state.phase !== "flying") return state;
    return withFlap(state, playerId);
  }

  if (playerId !== hostId) return state;
  if (state.phase === "flying") return state;
  if (move.level === state.level) return state;

  if (state.phase === "done") {
    return { ...state, level: move.level };
  }

  // Countdown: rebuild the course for the chosen level and restart the countdown.
  const players = state.planes.map((plane) => ({ id: plane.playerId, name: plane.name }));
  return createAtLevel(players, move.level);
}

function tick(state: PlanesState, now: number): PlanesState {
  if (state.phase === "done") return state;
  if (state.phase === "countdown") {
    if (now < state.countdownUntil) return state;
    return { ...state, phase: "flying", simTime: now };
  }
  const elapsed = Math.min(500, now - state.simTime);
  if (elapsed <= 0) return state;
  return run(state, elapsed);
}

function alarm(state: PlanesState): number | null {
  if (state.phase === "done") return null;
  if (state.phase === "countdown") return state.countdownUntil;
  return Date.now() + TICK_MS;
}

function finished(state: PlanesState): boolean {
  return state.phase === "done";
}

function winners(state: PlanesState): RoundWinner[] {
  if (state.phase !== "done" || !state.winnerId) return [];
  const plane = state.planes.find((item) => item.playerId === state.winnerId);
  if (!plane) return [];
  return [{ playerId: plane.playerId, name: plane.name }];
}

function leave(state: PlanesState, presentIds: string[]): PlanesState {
  const present = new Set(presentIds);
  if (state.phase === "done") {
    let changed = false;
    const planes = state.planes.map((plane) => {
      const connected = present.has(plane.playerId);
      if (plane.connected === connected) return plane;
      changed = true;
      return { ...plane, connected };
    });
    return changed ? { ...state, planes } : state;
  }
  let changed = false;
  const planes = state.planes.map((plane) => {
    const connected = present.has(plane.playerId);
    if (plane.connected === connected) return plane;
    changed = true;
    if (!connected && (plane.status === "flying" || plane.status === "invincible")) {
      return { ...plane, connected, status: "away" as const, vy: 0 };
    }
    if (connected && plane.status === "away") {
      return { ...plane, connected, status: "flying" as const };
    }
    return { ...plane, connected };
  });
  if (!changed) return state;
  return { ...state, planes };
}

function view(state: PlanesState, _playerId: string): PlanesState {
  return state;
}

function parseObstacle(value: unknown): Obstacle | null {
  if (!isRecord(value)) return null;
  if (value.kind !== "cloud" && value.kind !== "crow" && value.kind !== "woodpecker") return null;
  if (typeof value.x !== "number" || typeof value.y !== "number") return null;
  if (typeof value.w !== "number" || typeof value.h !== "number") return null;
  if (![value.x, value.y, value.w, value.h].every((item) => Number.isFinite(item))) return null;
  return { kind: value.kind, x: value.x, y: value.y, w: value.w, h: value.h };
}

function parsePlane(value: unknown): Plane | null {
  if (!isRecord(value)) return null;
  if (typeof value.playerId !== "string" || !value.playerId) return null;
  if (typeof value.name !== "string" || !value.name) return null;
  if (typeof value.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value.color)) return null;
  if (typeof value.x !== "number" || typeof value.y !== "number" || typeof value.vy !== "number") return null;
  if (typeof value.flaps !== "number" || !Number.isInteger(value.flaps) || value.flaps < 0) return null;
  if (typeof value.connected !== "boolean") return null;
  const status = value.status;
  if (status !== "flying" && status !== "frozen" && status !== "invincible" && status !== "away" && status !== "finished") {
    return null;
  }
  const frozenUntil = value.frozenUntil;
  const invincibleUntil = value.invincibleUntil;
  if (frozenUntil !== null && (typeof frozenUntil !== "number" || !Number.isFinite(frozenUntil))) return null;
  if (invincibleUntil !== null && (typeof invincibleUntil !== "number" || !Number.isFinite(invincibleUntil))) return null;
  return {
    playerId: value.playerId,
    name: value.name,
    color: value.color,
    x: value.x,
    y: value.y,
    vy: value.vy,
    flaps: value.flaps,
    status,
    connected: value.connected,
    frozenUntil,
    invincibleUntil,
  };
}

export function parsePlanesState(value: unknown): PlanesState | null {
  if (!isRecord(value)) return null;
  if (!Array.isArray(value.planes) || !Array.isArray(value.obstacles)) return null;
  if (value.phase !== "countdown" && value.phase !== "flying" && value.phase !== "done") return null;
  if (typeof value.simTime !== "number" || !Number.isFinite(value.simTime)) return null;
  if (typeof value.countdownUntil !== "number" || !Number.isFinite(value.countdownUntil)) return null;
  if (value.winnerId !== null && (typeof value.winnerId !== "string" || !value.winnerId)) return null;
  if (typeof value.level !== "number" || !Number.isInteger(value.level) || value.level < 1) return null;

  const planes: Plane[] = [];
  for (const plane of value.planes) {
    const parsed = parsePlane(plane);
    if (!parsed) return null;
    planes.push(parsed);
  }
  const obstacles: Obstacle[] = [];
  for (const obstacle of value.obstacles) {
    const parsed = parseObstacle(obstacle);
    if (!parsed) return null;
    obstacles.push(parsed);
  }

  return {
    level: value.level,
    planes,
    obstacles,
    phase: value.phase,
    simTime: value.simTime,
    countdownUntil: value.countdownUntil,
    winnerId: value.winnerId,
  };
}

export const planes = {
  id: "planes",
  name: "Planes",
  create,
  again,
  parseMove,
  apply,
  view,
  finished,
  winners,
  alarm,
  tick,
  leave,
} satisfies GameModule<PlanesState, PlanesMove>;
