import type { GameModule } from '@/core';
import { validGameManifest, type ValidGameConfig } from './manifest';
import { validGameEngine, type ValidGameAction, type ValidGameState } from './engine';
import { validGameBot } from './bot';

export const validGameModule: GameModule<ValidGameState, ValidGameAction, ValidGameConfig> = {
  manifest: validGameManifest,
  engine: validGameEngine,
  bot: validGameBot,
  BoardComponent: () => null,
};
