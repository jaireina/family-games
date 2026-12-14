import type { Player } from "../protocol";
import { START_COUNTDOWN_MS } from "./start-countdown";
import type { GameModule, RoundWinner } from "./types";

export const GRID_SIZE = 6;
export const CELL_COUNT = GRID_SIZE * GRID_SIZE;
export const PAIR_COUNT = CELL_COUNT / 2;
/** How many pairs start already matched. Set to 0 for a normal full round. */
export const PREMATCHED_PAIRS = 0;
export const PEEK_MS = 3_000;
/** How long both cards stay visible after a miss or a match, so slow screens can catch up. */
export const RESOLVE_MS = 1_800;

/** Common emoji that render on most phones and computers. A round draws 18 of these. */
export const EMOJI_POOL = [
  "😀",
  "😃",
  "😄",
  "😁",
  "😆",
  "😅",
  "😂",
  "🤣",
  "😊",
  "😇",
  "🙂",
  "😉",
  "😍",
  "🥰",
  "😘",
  "😜",
  "🤪",
  "😝",
  "😎",
  "🤓",
  "🧐",
  "🤠",
  "🥳",
  "😴",
  "🤤",
  "😷",
  "🤒",
  "🤕",
  "🤢",
  "🥵",
  "🥶",
  "😱",
  "😨",
  "😰",
  "😭",
  "😤",
  "😡",
  "🤯",
  "😳",
  "🥺",
  "😬",
  "🤥",
  "🤫",
  "🤭",
  "🤔",
  "🤗",
  "😏",
  "😒",
  "🙄",
  "😔",
  "😪",
  "🥱",
  "😵",
  "🤐",
  "🥴",
  "👻",
  "🤖",
  "🎃",
  "💩",
  "🤡",
  "😈",
  "👿",
  "💀",
  "😺",
  "😸",
  "😹",
  "😻",
  "🐶",
  "🐱",
  "🐭",
  "🐹",
  "🐰",
  "🦊",
  "🐻",
  "🐼",
  "🐨",
  "🐯",
  "🦁",
  "🐮",
  "🐷",
  "🐸",
  "🐵",
  "🙈",
  "🐔",
  "🐧",
  "🐦",
  "🦄",
  "🐝",
  "🦋",
  "🐢",
  "🐍",
  "🦖",
  "🐙",
  "🐠",
  "🐬",
  "🐳",
  "🦈",
  "🐘",
  "🦒",
  "🦓",
  "🍕",
  "🍔",
  "🍟",
  "🌭",
  "🌮",
  "🌯",
  "🍿",
  "🍩",
  "🍪",
  "🎂",
  "🍦",
  "🍧",
  "🍨",
  "🍫",
  "🍬",
  "🍭",
  "🍯",
  "🍎",
  "🍊",
  "🍋",
  "🍌",
  "🍉",
  "🍇",
  "🍓",
  "🍒",
  "🍑",
  "🍍",
  "🥝",
  "🥑",
  "🌽",
  "🥕",
  "🍞",
  "🧀",
  "🥚",
  "☕",
  "🍵",
  "🍺",
  "⚽",
  "🏀",
  "🏈",
  "⚾",
  "🎾",
  "🏐",
  "🎱",
  "🏓",
  "🎮",
  "🎲",
  "🎯",
  "🎸",
  "🎹",
  "🎺",
  "🎻",
  "🥁",
  "🚀",
  "✈️",
  "🚗",
  "🚕",
  "🚌",
  "🚲",
  "⛵",
  "🌈",
  "⭐",
  "🌟",
  "🔥",
  "💧",
  "❄️",
  "☀️",
  "🌙",
  "⚡",
  "💥",
  "🎉",
  "🎊",
  "🎁",
  "🎈",
  "👀",
  "🧠",
  "👋",
  "👍",
  "👎",
  "👏",
  "🙌",
  "💪",
  "❤️",
  "💛",
  "💚",
  "💙",
  "💜",
  "🖤",
  "💯",
  "👑",
  "🎩",
  "👓",
  "💍",
  "💎",
  "🔔",
  "📚",
  "✏️",
  "📌",
  "🔑",
  "🔒",
  "💡",
  "📷",
  "📱",
  "💻",
  "⌚",
  "⏰",
  "💰",
  "🧲",
] as const;

export type Cell = { emoji: string; matched: boolean };

export type Score = {
  playerId: string;
  name: string;
  score: number;
};

export type PairsPhase = "countdown" | "peek" | "turn" | "miss" | "match" | "done";

export type PairsState = {
  cells: Cell[];
  scores: Score[];
  turnPlayerId: string;
  revealed: number[];
  phase: PairsPhase;
  countdownUntil: number | null;
  peekUntil: number | null;
  resolveUntil: number | null;
};

export type CellView = { kind: "down" } | { kind: "up"; emoji: string } | { kind: "matched"; emoji: string };

export type PairsView = {
  cells: CellView[];
  scores: Score[];
  turnPlayerId: string;
  revealed: number[];
  phase: PairsPhase;
  remainingMs: number;
  matchedPairs: number;
  totalPairs: number;
};

export type PairsMove = { type: "flip"; index: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function shuffle<T>(items: T[]): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = next[i]!;
    next[i] = next[j]!;
    next[j] = temp;
  }
  return next;
}

function pickEmojis(): string[] {
  return shuffle([...EMOJI_POOL]).slice(0, PAIR_COUNT);
}

function dealCells(emojis: string[]): Cell[] {
  const cells = shuffle(emojis.flatMap((emoji) => [emoji, emoji])).map((emoji) => ({
    emoji,
    matched: false,
  }));
  if (PREMATCHED_PAIRS <= 0) return cells;

  const byEmoji = new Map<string, number[]>();
  cells.forEach((cell, index) => {
    const list = byEmoji.get(cell.emoji) ?? [];
    list.push(index);
    byEmoji.set(cell.emoji, list);
  });

  let matched = 0;
  for (const indices of byEmoji.values()) {
    if (matched >= PREMATCHED_PAIRS) break;
    for (const index of indices) {
      const cell = cells[index];
      if (cell) cell.matched = true;
    }
    matched += 1;
  }
  return cells;
}

function matchedPairCount(cells: Cell[]): number {
  return cells.filter((cell) => cell.matched).length / 2;
}

function allMatched(cells: Cell[]): boolean {
  return cells.every((cell) => cell.matched);
}

function nextTurnPlayerId(scores: Score[], currentId: string): string {
  if (scores.length === 0) return currentId;
  const index = scores.findIndex((score) => score.playerId === currentId);
  const next = index < 0 ? 0 : (index + 1) % scores.length;
  return scores[next]!.playerId;
}

function nextPresentPlayerId(scores: Score[], currentId: string, presentIds: string[]): string {
  if (scores.length === 0) return currentId;
  const present = new Set(presentIds);
  const start = scores.findIndex((score) => score.playerId === currentId);
  for (let step = 1; step <= scores.length; step += 1) {
    const index = (Math.max(start, 0) + step) % scores.length;
    const id = scores[index]!.playerId;
    if (present.has(id)) return id;
  }
  if (start >= 0 && present.has(currentId)) return currentId;
  return currentId;
}

function skipAway(state: PairsState, presentIds: string[]): PairsState {
  if (state.phase === "done" || state.phase === "peek" || state.phase === "countdown") return state;
  if (presentIds.includes(state.turnPlayerId)) return state;
  const nextId = nextPresentPlayerId(state.scores, state.turnPlayerId, presentIds);
  if (nextId === state.turnPlayerId && !presentIds.includes(nextId)) {
    return {
      ...state,
      phase: state.phase === "miss" || state.phase === "match" ? "turn" : state.phase,
      revealed: [],
      resolveUntil: null,
    };
  }
  return {
    ...state,
    phase: "turn",
    revealed: [],
    resolveUntil: null,
    turnPlayerId: nextId,
  };
}

function remainingMs(state: PairsState, now = Date.now()): number {
  if (state.phase === "countdown" && state.countdownUntil != null) {
    return Math.max(0, state.countdownUntil - now);
  }
  if (state.phase === "peek" && state.peekUntil != null) {
    return Math.max(0, state.peekUntil - now);
  }
  if ((state.phase === "miss" || state.phase === "match") && state.resolveUntil != null) {
    return Math.max(0, state.resolveUntil - now);
  }
  return 0;
}

function create(players: Player[]): PairsState {
  const scores = players.map((player) => ({
    playerId: player.id,
    name: player.name,
    score: 0,
  }));
  return {
    cells: dealCells(pickEmojis()),
    scores,
    turnPlayerId: scores[0]?.playerId ?? "",
    revealed: [],
    phase: "countdown",
    countdownUntil: Date.now() + START_COUNTDOWN_MS,
    peekUntil: null,
    resolveUntil: null,
  };
}

function parseMove(value: unknown): PairsMove | null {
  if (!isRecord(value) || value.type !== "flip") return null;
  if (typeof value.index !== "number" || !Number.isInteger(value.index)) return null;
  if (value.index < 0 || value.index >= CELL_COUNT) return null;
  return { type: "flip", index: value.index };
}

function apply(state: PairsState, playerId: string, _hostId: string, move: PairsMove): PairsState {
  if (state.phase !== "turn") return state;
  if (playerId !== state.turnPlayerId) return state;
  if (!state.scores.some((score) => score.playerId === playerId)) return state;
  if (state.revealed.includes(move.index)) return state;

  const cell = state.cells[move.index];
  if (!cell || cell.matched) return state;
  if (state.revealed.length >= 2) return state;

  const revealed = [...state.revealed, move.index];
  if (revealed.length === 1) {
    return { ...state, revealed };
  }

  const first = state.cells[revealed[0]!];
  const second = state.cells[revealed[1]!];
  if (!first || !second) return { ...state, revealed: [] };

  if (first.emoji === second.emoji) {
    const cells = state.cells.map((entry, index) =>
      index === revealed[0] || index === revealed[1] ? { ...entry, matched: true } : entry,
    );
    const scores = state.scores.map((score) =>
      score.playerId === playerId ? { ...score, score: score.score + 1 } : score,
    );
    if (allMatched(cells)) {
      return {
        ...state,
        cells,
        scores,
        revealed,
        phase: "done",
        countdownUntil: null,
        peekUntil: null,
        resolveUntil: null,
      };
    }
    return {
      ...state,
      cells,
      scores,
      revealed,
      phase: "match",
      resolveUntil: Date.now() + RESOLVE_MS,
    };
  }

  return {
    ...state,
    revealed,
    phase: "miss",
    resolveUntil: Date.now() + RESOLVE_MS,
  };
}

function leave(state: PairsState, presentIds: string[]): PairsState {
  return skipAway(state, presentIds);
}

function tick(state: PairsState, now: number): PairsState {
  if (state.phase === "countdown") {
    if (state.countdownUntil == null || now < state.countdownUntil) return state;
    return {
      ...state,
      phase: "peek",
      countdownUntil: null,
      peekUntil: now + PEEK_MS,
      revealed: [],
    };
  }

  if (state.phase === "peek") {
    if (state.peekUntil == null || now < state.peekUntil) return state;
    return {
      ...state,
      phase: state.scores.length === 0 ? "done" : "turn",
      peekUntil: null,
      revealed: [],
    };
  }

  if (state.phase === "miss" || state.phase === "match") {
    if (state.resolveUntil == null || now < state.resolveUntil) return state;
    const currentId = state.turnPlayerId;
    return {
      ...state,
      phase: "turn",
      resolveUntil: null,
      revealed: [],
      turnPlayerId: nextTurnPlayerId(state.scores, currentId),
    };
  }

  return state;
}

function finished(state: PairsState): boolean {
  return state.phase === "done";
}

function winners(state: PairsState): RoundWinner[] {
  if (state.phase !== "done" || state.scores.length === 0) return [];
  const best = Math.max(...state.scores.map((score) => score.score));
  return state.scores
    .filter((score) => score.score === best)
    .map((score) => ({ playerId: score.playerId, name: score.name }));
}

function alarm(state: PairsState): number | null {
  if (state.phase === "countdown") return state.countdownUntil;
  if (state.phase === "peek") return state.peekUntil;
  if (state.phase === "miss" || state.phase === "match") return state.resolveUntil;
  return null;
}

function view(state: PairsState, _playerId: string): PairsView {
  const peeking = state.phase === "peek";
  const cells: CellView[] = state.cells.map((cell, index) => {
    if (cell.matched) return { kind: "matched", emoji: cell.emoji };
    if (peeking || state.revealed.includes(index)) return { kind: "up", emoji: cell.emoji };
    return { kind: "down" };
  });

  return {
    cells,
    scores: state.scores,
    turnPlayerId: state.turnPlayerId,
    revealed: state.revealed,
    phase: state.phase,
    remainingMs: remainingMs(state),
    matchedPairs: matchedPairCount(state.cells),
    totalPairs: PAIR_COUNT,
  };
}

export function parsePairsState(value: unknown): PairsView | null {
  if (!isRecord(value)) return null;
  if (!Array.isArray(value.cells) || !Array.isArray(value.scores) || !Array.isArray(value.revealed)) {
    return null;
  }
  if (typeof value.turnPlayerId !== "string") return null;
  if (
    value.phase !== "countdown" &&
    value.phase !== "peek" &&
    value.phase !== "turn" &&
    value.phase !== "miss" &&
    value.phase !== "match" &&
    value.phase !== "done"
  ) {
    return null;
  }
  if (typeof value.remainingMs !== "number" || !Number.isInteger(value.remainingMs) || value.remainingMs < 0) {
    return null;
  }
  if (typeof value.matchedPairs !== "number" || !Number.isInteger(value.matchedPairs) || value.matchedPairs < 0) {
    return null;
  }
  if (typeof value.totalPairs !== "number" || !Number.isInteger(value.totalPairs) || value.totalPairs < 1) {
    return null;
  }

  const cells: CellView[] = [];
  for (const cell of value.cells) {
    if (!isRecord(cell) || typeof cell.kind !== "string") return null;
    if (cell.kind === "down") {
      cells.push({ kind: "down" });
      continue;
    }
    if ((cell.kind === "up" || cell.kind === "matched") && typeof cell.emoji === "string" && cell.emoji) {
      cells.push({ kind: cell.kind, emoji: cell.emoji });
      continue;
    }
    return null;
  }
  if (cells.length !== CELL_COUNT) return null;

  const scores: Score[] = [];
  for (const score of value.scores) {
    if (!isRecord(score)) return null;
    if (typeof score.playerId !== "string" || !score.playerId) return null;
    if (typeof score.name !== "string" || !score.name) return null;
    if (typeof score.score !== "number" || !Number.isInteger(score.score) || score.score < 0) return null;
    scores.push({ playerId: score.playerId, name: score.name, score: score.score });
  }

  const revealed: number[] = [];
  for (const index of value.revealed) {
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= CELL_COUNT) {
      return null;
    }
    revealed.push(index);
  }

  return {
    cells,
    scores,
    turnPlayerId: value.turnPlayerId,
    revealed,
    phase: value.phase,
    remainingMs: value.remainingMs,
    matchedPairs: value.matchedPairs,
    totalPairs: value.totalPairs,
  };
}

export const pairs = {
  id: "pairs",
  name: "Pairs",
  create,
  parseMove,
  apply,
  view,
  finished,
  winners,
  alarm,
  tick,
  leave,
} satisfies GameModule<PairsState, PairsMove>;
