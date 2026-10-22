export type Player = {
  id: string;
  name: string;
};

export type RoomState = {
  players: Player[];
};

export type ClientMessage = {
  type: "join";
  name: string;
};

export type ServerMessage = {
  type: "state";
  state: RoomState;
};

const NAME_LIMIT = 24;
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

export function parseClientMessage(raw: string): ClientMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const message = value as { type?: unknown; name?: unknown };
  if (message.type !== "join" || typeof message.name !== "string") return null;
  const name = message.name.trim().slice(0, NAME_LIMIT);
  if (!name) return null;
  return { type: "join", name };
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
  const state = message.state as { players?: unknown };
  if (!Array.isArray(state.players)) return null;
  const players: Player[] = [];
  for (const player of state.players) {
    if (!player || typeof player !== "object") return null;
    const record = player as { id?: unknown; name?: unknown };
    if (typeof record.id !== "string" || typeof record.name !== "string") return null;
    players.push({ id: record.id, name: record.name });
  }
  return { type: "state", state: { players } };
}
