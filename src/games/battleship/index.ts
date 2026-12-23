import type { GameModule } from '@/core';
import { battleshipBot } from './bot';
import { battleshipEngine, type BattleshipAction, type BattleshipState } from './engine';
import { manifest, type BattleshipConfig } from './manifest';
import { BattleshipBoard, BattleshipConfigEditor } from './ui';

const battleshipModule: GameModule<BattleshipState, BattleshipAction, BattleshipConfig> = {
  manifest,
  engine: battleshipEngine,
  bot: battleshipBot,
  BoardComponent: BattleshipBoard,
  ConfigEditor: BattleshipConfigEditor,
};

export default battleshipModule;
