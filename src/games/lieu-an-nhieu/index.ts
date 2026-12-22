import type { GameModule } from '@/core';
import { lieuAnNhieuBot } from './bot';
import { lieuAnNhieuEngine, type LieuAnNhieuAction, type LieuAnNhieuState } from './engine';
import { manifest, type LieuAnNhieuConfig } from './manifest';
import { LieuAnNhieuBoard } from './ui';

const module: GameModule<LieuAnNhieuState, LieuAnNhieuAction, LieuAnNhieuConfig> = {
  manifest,
  engine: lieuAnNhieuEngine,
  bot: lieuAnNhieuBot,
  BoardComponent: LieuAnNhieuBoard,
};

export default module;
