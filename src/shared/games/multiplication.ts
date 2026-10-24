import type { Player } from "../protocol";
import type { GameModule } from "./types";

export const MAX_ANSWER = 9999;
export const TURN_LIMIT_MS = 10_000;
export const TURN_LIMIT_SECONDS = 10;

const FACTOR_MAX = 12;
const PROBLEM_COUNT = 4;

function randomFactor(): number {
  return Math.floor(Math.random() * (FACTOR_MAX + 1));
}

function dealProblems(): Problem[] {
  return Array.from({ length: PROBLEM_COUNT }, () => ({
    a: randomFactor(),
    b: randomFactor(),
  }));
}

export type Problem = { a: number; b: number };

export type Score = {
  playerId: string;
  name: string;
  score: number;
  seconds: number;
};

export type Answer = {
  playerId: string;
  value: number;
  correct: boolean;
  seconds: number;
};

export type MultiplicationState = {
  problems: Problem[];
  index: number;
  scores: Score[];
  answers: Answer[];
  turnStartedAt: number | null;
};

export type MultiplicationView = MultiplicationState & {
  remainingMs: number;
};

export type MultiplicationMove = { type: "answer"; value: number; index: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseMultiplicationState(value: unknown): MultiplicationView | null {
  if (!isRecord(value)) return null;
  if (!Array.isArray(value.problems) || !Array.isArray(value.scores) || !Array.isArray(value.answers)) {
    return null;
  }
  if (typeof value.index !== "number" || !Number.isInteger(value.index) || value.index < 0) return null;
  if (typeof value.remainingMs !== "number" || !Number.isInteger(value.remainingMs) || value.remainingMs < 0) {
    return null;
  }
  if (value.turnStartedAt !== null && (typeof value.turnStartedAt !== "number" || !Number.isInteger(value.turnStartedAt))) {
    return null;
  }

  const problems: Problem[] = [];
  for (const problem of value.problems) {
    if (!isRecord(problem)) return null;
    if (typeof problem.a !== "number" || typeof problem.b !== "number") return null;
    if (!Number.isInteger(problem.a) || !Number.isInteger(problem.b)) return null;
    problems.push({ a: problem.a, b: problem.b });
  }
  if (problems.length === 0 || value.index > problems.length) return null;

  const scores: Score[] = [];
  for (const score of value.scores) {
    if (!isRecord(score)) return null;
    if (typeof score.playerId !== "string" || !score.playerId) return null;
    if (typeof score.name !== "string" || !score.name) return null;
    if (typeof score.score !== "number" || !Number.isInteger(score.score) || score.score < 0) return null;
    if (typeof score.seconds !== "number" || !Number.isInteger(score.seconds) || score.seconds < 0) return null;
    scores.push({
      playerId: score.playerId,
      name: score.name,
      score: score.score,
      seconds: score.seconds,
    });
  }

  const answers: Answer[] = [];
  for (const answer of value.answers) {
    if (!isRecord(answer)) return null;
    if (typeof answer.playerId !== "string" || !answer.playerId) return null;
    if (typeof answer.value !== "number" || !Number.isInteger(answer.value)) return null;
    if (typeof answer.correct !== "boolean") return null;
    if (typeof answer.seconds !== "number" || !Number.isInteger(answer.seconds) || answer.seconds < 0) return null;
    answers.push({
      playerId: answer.playerId,
      value: answer.value,
      correct: answer.correct,
      seconds: answer.seconds,
    });
  }

  return {
    problems,
    index: value.index,
    scores,
    answers,
    turnStartedAt: value.turnStartedAt,
    remainingMs: value.remainingMs,
  };
}

function secondsUsed(startedAt: number, now: number): number {
  const elapsed = Math.max(0, now - startedAt);
  return Math.min(TURN_LIMIT_SECONDS, Math.max(1, Math.ceil(elapsed / 1000)));
}

function withTimeouts(state: MultiplicationState): Score[] {
  const answered = new Set(state.answers.map((answer) => answer.playerId));
  return state.scores.map((score) =>
    answered.has(score.playerId) ? score : { ...score, seconds: score.seconds + TURN_LIMIT_SECONDS },
  );
}

function advance(state: MultiplicationState, now: number): MultiplicationState {
  const index = state.index + 1;
  const finished = index >= state.problems.length;
  return {
    ...state,
    index,
    scores: withTimeouts(state),
    answers: [],
    turnStartedAt: finished ? null : now,
  };
}

function create(players: Player[]): MultiplicationState {
  return {
    problems: dealProblems(),
    index: 0,
    scores: players.map((player) => ({
      playerId: player.id,
      name: player.name,
      score: 0,
      seconds: 0,
    })),
    answers: [],
    turnStartedAt: Date.now(),
  };
}

function parseMove(value: unknown): MultiplicationMove | null {
  if (!isRecord(value) || value.type !== "answer") return null;
  if (typeof value.value !== "number" || typeof value.index !== "number") return null;
  if (!Number.isInteger(value.index) || value.index < 0) return null;
  if (!Number.isSafeInteger(value.value) || value.value < 0 || value.value > MAX_ANSWER) return null;
  return { type: "answer", value: value.value, index: value.index };
}

function apply(
  state: MultiplicationState,
  playerId: string,
  _hostId: string,
  move: MultiplicationMove,
): MultiplicationState {
  if (state.turnStartedAt == null || state.index >= state.problems.length) return state;
  if (move.index !== state.index) return state;
  const problem = state.problems[state.index];
  if (!problem) return state;
  if (state.answers.some((answer) => answer.playerId === playerId)) return state;
  if (!state.scores.some((score) => score.playerId === playerId)) return state;

  const now = Date.now();
  const seconds = secondsUsed(state.turnStartedAt, now);
  const correct = move.value === problem.a * problem.b;
  const next: MultiplicationState = {
    ...state,
    scores: state.scores.map((score) =>
      score.playerId === playerId
        ? { ...score, score: score.score + (correct ? 1 : 0), seconds: score.seconds + seconds }
        : score,
    ),
    answers: [...state.answers, { playerId, value: move.value, correct, seconds }],
  };
  const everyone =
    next.scores.length > 0 && next.scores.every((score) => next.answers.some((answer) => answer.playerId === score.playerId));
  if (!everyone) return next;
  return advance(next, now);
}

function tick(state: MultiplicationState, now: number): MultiplicationState {
  if (state.turnStartedAt == null || state.index >= state.problems.length) return state;
  if (now < state.turnStartedAt + TURN_LIMIT_MS) return state;
  return advance(state, now);
}

function finished(state: MultiplicationState): boolean {
  return state.index >= state.problems.length;
}

function alarm(state: MultiplicationState): number | null {
  if (state.turnStartedAt == null || state.index >= state.problems.length) return null;
  return state.turnStartedAt + TURN_LIMIT_MS;
}

function view(state: MultiplicationState, _playerId: string): MultiplicationView {
  const remainingMs =
    state.turnStartedAt == null || state.index >= state.problems.length
      ? 0
      : Math.max(0, state.turnStartedAt + TURN_LIMIT_MS - Date.now());
  return { ...state, remainingMs };
}

export const multiplication = {
  id: "multiplication",
  name: "Multiplication",
  create,
  parseMove,
  apply,
  view,
  finished,
  alarm,
  tick,
} satisfies GameModule<MultiplicationState, MultiplicationMove>;
