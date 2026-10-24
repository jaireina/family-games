import type { ComponentType } from "react";
import { multiplication } from "../../shared/games/multiplication";
import { MultiplicationScreen } from "./multiplication";
import type { GameScreenProps } from "./types";

export const gameScreens: Record<string, ComponentType<GameScreenProps>> = {
  [multiplication.id]: MultiplicationScreen,
};
