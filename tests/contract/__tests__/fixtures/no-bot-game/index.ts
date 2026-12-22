import type { GameModule } from '@/core';
import { noBotManifest, type NoBotConfig } from './manifest';
import { noBotEngine, type NoBotAction, type NoBotState } from './engine';

export const noBotGameModule: GameModule<NoBotState, NoBotAction, NoBotConfig> = {
  manifest: noBotManifest,
  engine: noBotEngine,
  BoardComponent: () => null,
};
