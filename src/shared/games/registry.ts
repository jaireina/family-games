import type { Player } from "../protocol";
import { multiplication } from "./multiplication";
import type { GameModule } from "./types";

export type { GameModule };

type AnyGameModule = {
  id: string;
  name: string;
  create(players: Player[]): unknown;
  parseMove(value: unknown): unknown | null;
  apply(state: unknown, playerId: string, hostId: string, move: unknown): unknown;
  view(state: unknown, playerId: string): unknown;
  finished?(state: unknown): boolean;
  alarm?(state: unknown): number | null;
  tick?(state: unknown, now: number): unknown;
};

function publish<State, Move>(game: GameModule<State, Move>): AnyGameModule {
  return {
    id: game.id,
    name: game.name,
    create: (players) => game.create(players),
    parseMove: (value) => game.parseMove(value),
    apply: (state, playerId, hostId, move) => game.apply(state as State, playerId, hostId, move as Move),
    view: (state, playerId) => game.view(state as State, playerId),
    ...(game.finished ? { finished: (state: unknown) => game.finished!(state as State) } : {}),
    ...(game.alarm ? { alarm: (state: unknown) => game.alarm!(state as State) } : {}),
    ...(game.tick ? { tick: (state: unknown, now: number) => game.tick!(state as State, now) } : {}),
  };
}

export const games: readonly AnyGameModule[] = [publish(multiplication)];

export function getGame(id: string): AnyGameModule | undefined {
  return games.find((game) => game.id === id);
}

export function defaultGameId(): string {
  return games[0]?.id ?? "";
}
