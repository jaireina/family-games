export type Player = {
  id: string;
  name: string;
};

export type RoomPhase = "lobby" | "playing";

export type RoomGame = {
  id: string;
  state: unknown;
};

/** Wins tallied in this room since the room was created (survives Play again). */
export type SessionWin = {
  playerId: string;
  name: string;
  wins: number;
};

export type RoomState = {
  players: Player[];
  hostId: string;
  phase: RoomPhase;
  gameId: string;
  game: RoomGame | null;
  sessionWins: SessionWin[];
  /** Server-only flag: wins for the current finished round were already counted. */
  winsRecorded: boolean;
};

export type ClientMessage =
  | {
      type: "join";
      name: string;
      clientId: string;
    }
  | {
      type: "choose";
      gameId: string;
    }
  | {
      type: "start";
    }
  | {
      type: "again";
    }
  | {
      type: "lobby";
    }
  | {
      type: "move";
      move: unknown;
    };

export type ServerMessage = {
  type: "state";
  state: RoomState;
};

const NAME_LIMIT = 24;
const GAME_ID_LIMIT = 40;
const ROOM_CODE_LENGTH = 4;
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function createRoomCode(): string {
  const bytes = new Uint8Array(ROOM_CODE_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => ROOM_ALPHABET[byte % ROOM_ALPHABET.length]).join("");
}

export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .split("")
    .filter((character) => ROOM_ALPHABET.includes(character))
    .slice(0, ROOM_CODE_LENGTH)
    .join("");
}

function parseGameId(value: unknown): string | null {
  if (typeof value !== "string" || !value || value.length > GAME_ID_LIMIT) return null;
  if (!/^[a-z0-9-]+$/.test(value)) return null;
  return value;
}

export function parseClientId(value: unknown): string | null {
  return parseGameId(value);
}

export function createClientId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function parseClientMessage(raw: string): ClientMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const message = value as {
    type?: unknown;
    name?: unknown;
    clientId?: unknown;
    gameId?: unknown;
    move?: unknown;
  };

  if (message.type === "start") return { type: "start" };
  if (message.type === "again") return { type: "again" };
  if (message.type === "lobby") return { type: "lobby" };

  if (message.type === "choose") {
    const gameId = parseGameId(message.gameId);
    if (!gameId) return null;
    return { type: "choose", gameId };
  }

  if (message.type === "move") {
    if (!("move" in message)) return null;
    return { type: "move", move: message.move };
  }

  if (message.type !== "join" || typeof message.name !== "string") return null;
  const name = message.name.trim().slice(0, NAME_LIMIT);
  const clientId = parseClientId(message.clientId);
  if (!name || !clientId) return null;
  return { type: "join", name, clientId };
}

function parseRoomGame(value: unknown): RoomGame | null | undefined {
  if (value === null) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  if (!("state" in value)) return undefined;
  const id = parseGameId((value as { id?: unknown }).id);
  if (!id) return undefined;
  return { id, state: (value as { state: unknown }).state };
}

function parseSessionWins(value: unknown): SessionWin[] | null {
  if (value == null) return [];
  if (!Array.isArray(value)) return null;
  const wins: SessionWin[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object") return null;
    const record = row as { playerId?: unknown; name?: unknown; wins?: unknown };
    if (typeof record.playerId !== "string" || !record.playerId) return null;
    if (typeof record.name !== "string") return null;
    if (typeof record.wins !== "number" || !Number.isInteger(record.wins) || record.wins < 0) return null;
    wins.push({ playerId: record.playerId, name: record.name, wins: record.wins });
  }
  return wins;
}

export function parseServerMessage(raw: string): ServerMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const message = value as { type?: unknown; state?: unknown };
  if (message.type !== "state" || !message.state || typeof message.state !== "object") {
    return null;
  }
  const state = message.state as {
    players?: unknown;
    hostId?: unknown;
    phase?: unknown;
    gameId?: unknown;
    game?: unknown;
    sessionWins?: unknown;
    winsRecorded?: unknown;
  };
  if (!Array.isArray(state.players)) return null;
  if (typeof state.hostId !== "string" || !state.hostId) return null;
  if (state.phase !== "lobby" && state.phase !== "playing") return null;
  const gameId = parseGameId(state.gameId);
  if (!gameId) return null;
  const game = parseRoomGame(state.game);
  if (game === undefined) return null;
  const sessionWins = parseSessionWins(state.sessionWins);
  if (!sessionWins) return null;
  const winsRecorded = state.winsRecorded == null ? false : state.winsRecorded === true;
  const players: Player[] = [];
  for (const player of state.players) {
    if (!player || typeof player !== "object") return null;
    const record = player as { id?: unknown; name?: unknown };
    if (typeof record.id !== "string" || typeof record.name !== "string") return null;
    players.push({ id: record.id, name: record.name });
  }
  return {
    type: "state",
    state: {
      players,
      hostId: state.hostId,
      phase: state.phase,
      gameId,
      game,
      sessionWins,
      winsRecorded,
    },
  };
}
