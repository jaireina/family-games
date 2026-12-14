import type { SessionWin } from "../../shared/protocol";

export type GameScreenProps = {
  view: unknown;
  sendMove: (move: unknown) => void;
  playerId: string;
  hostId: string;
  hostHere: boolean;
  /** When false, this seat can see the round but cannot send a move. */
  interactive?: boolean;
  /** Room-session win totals; empty on the try bench until rounds finish there. */
  sessionWins?: SessionWin[];
  onAgain?: () => void;
  onLobby?: () => void;
};
