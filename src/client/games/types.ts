export type GameScreenProps = {
  view: unknown;
  sendMove: (move: unknown) => void;
  playerId: string;
  hostId: string;
  hostHere: boolean;
  /** When false, this seat can see the round but cannot send a move. */
  interactive?: boolean;
  onAgain?: () => void;
  onLobby?: () => void;
};
