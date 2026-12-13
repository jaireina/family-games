import type { ComponentType } from "react";
import { multiplication } from "../../shared/games/multiplication";
import { pairs } from "../../shared/games/pairs";
import { MultiplicationScreen } from "./multiplication";
import { PairsScreen } from "./pairs";
import type { GameScreenProps } from "./types";

export const gameScreens: Record<string, ComponentType<GameScreenProps>> = {
  [multiplication.id]: MultiplicationScreen,
  [pairs.id]: PairsScreen,
};
