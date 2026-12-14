import type { Player } from "../protocol";

export type RoundWinner = {
  playerId: string;
  name: string;
};

export type GameModule<State, Move> = {
  id: string;
  name: string;
  create(players: Player[]): State;
  /**
   * Optional next round from the finished state (for example keeping the
   * selected level). When missing, the room calls `create` again.
   */
  again?(state: State, players: Player[]): State;
  parseMove(value: unknown): Move | null;
  apply(state: State, playerId: string, hostId: string, move: Move): State;
  view(state: State, playerId: string): unknown;
  /** True when the round is over and the host may play again or return to the lobby. */
  finished?(state: State): boolean;
  /** First-place players when the round is finished (ties included). Used for session wins. */
  winners?(state: State): RoundWinner[];
  /** Epoch milliseconds for the next server alarm, or null when the game is not waiting. */
  alarm?(state: State): number | null;
  /** Called when that alarm fires. `now` is the server clock. */
  tick?(state: State, now: number): State;
  /**
   * Called when someone leaves or the present set changes. `presentIds` are
   * seated people still connected. Skip a turn that belongs to someone who is gone.
   */
  leave?(state: State, presentIds: string[]): State;
};
