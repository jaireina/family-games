import type { Player } from "../protocol";
import { multiplication } from "./multiplication";
import { pairs } from "./pairs";
import { planes } from "./planes";
import type { GameModule } from "./types";

export type { GameModule };

type AnyGameModule = {
  id: string;
  name: string;
  create(players: Player[]): unknown;
  again?(state: unknown, players: Player[]): unknown;
  parseMove(value: unknown): unknown | null;
  apply(state: unknown, playerId: string, hostId: string, move: unknown): unknown;
  view(state: unknown, playerId: string): unknown;
  finished?(state: unknown): boolean;
  winners?(state: unknown): { playerId: string; name: string }[];
  alarm?(state: unknown): number | null;
  tick?(state: unknown, now: number): unknown;
  leave?(state: unknown, presentIds: string[]): unknown;
};

function publish<State, Move>(game: GameModule<State, Move>): AnyGameModule {
  return {
    id: game.id,
    name: game.name,
    create: (players) => game.create(players),
    parseMove: (value) => game.parseMove(value),
    apply: (state, playerId, hostId, move) => game.apply(state as State, playerId, hostId, move as Move),
    view: (state, playerId) => game.view(state as State, playerId),
    ...(game.again ? { again: (state: unknown, players: Player[]) => game.again!(state as State, players) } : {}),
    ...(game.finished ? { finished: (state: unknown) => game.finished!(state as State) } : {}),
    ...(game.winners ? { winners: (state: unknown) => game.winners!(state as State) } : {}),
    ...(game.alarm ? { alarm: (state: unknown) => game.alarm!(state as State) } : {}),
    ...(game.tick ? { tick: (state: unknown, now: number) => game.tick!(state as State, now) } : {}),
    ...(game.leave ? { leave: (state: unknown, presentIds: string[]) => game.leave!(state as State, presentIds) } : {}),
  };
}

export const games: readonly AnyGameModule[] = [publish(multiplication), publish(pairs), publish(planes)];

export function getGame(id: string): AnyGameModule | undefined {
  return games.find((game) => game.id === id);
}

export function defaultGameId(): string {
  return games[0]?.id ?? "";
}
