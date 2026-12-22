import type { GameModule } from '@/core';
import { pokerBot } from './bot';
import { pokerEngine, type PokerAction, type PokerState } from './engine';
import { manifest, type PokerConfig } from './manifest';
import { PokerBoard, PokerConfigEditor } from './ui';

const pokerModule: GameModule<PokerState, PokerAction, PokerConfig> = {
  manifest,
  engine: pokerEngine,
  bot: pokerBot,
  BoardComponent: PokerBoard,
  ConfigEditor: PokerConfigEditor,
};

export default pokerModule;
