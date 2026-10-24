export type GameScreenProps = {
  view: unknown;
  sendMove: (move: unknown) => void;
  playerId: string;
  hostId: string;
  hostHere: boolean;
  onAgain?: () => void;
  onLobby?: () => void;
};
