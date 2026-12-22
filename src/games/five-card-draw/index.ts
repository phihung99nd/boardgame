import type { GameModule } from '@/core';
import { fiveCardDrawBot } from './bot';
import { fiveCardDrawEngine, type DrawAction, type DrawState } from './engine';
import { manifest, type FiveCardDrawConfig } from './manifest';
import { FiveCardDrawBoard, FiveCardDrawConfigEditor } from './ui';

const fiveCardDrawModule: GameModule<DrawState, DrawAction, FiveCardDrawConfig> = {
  manifest,
  engine: fiveCardDrawEngine,
  bot: fiveCardDrawBot,
  BoardComponent: FiveCardDrawBoard,
  ConfigEditor: FiveCardDrawConfigEditor,
};

export default fiveCardDrawModule;
