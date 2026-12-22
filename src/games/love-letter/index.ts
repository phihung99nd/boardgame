import type { GameModule } from '@/core';
import { loveLetterBot } from './bot';
import { loveLetterEngine, type LoveLetterAction, type LoveLetterState } from './engine';
import { manifest } from './manifest';
import { LoveLetterBoard } from './ui';

const loveLetter: GameModule<LoveLetterState, LoveLetterAction> = {
  manifest, engine: loveLetterEngine, bot: loveLetterBot, BoardComponent: LoveLetterBoard,
};

export default loveLetter;
