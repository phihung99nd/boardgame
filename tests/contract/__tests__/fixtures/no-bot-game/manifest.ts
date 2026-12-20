import type { GameManifest } from '@/core';

export interface NoBotConfig {
  maxTurns: number;
}

export const noBotManifest: GameManifest<NoBotConfig> = {
  id: 'no-bot-game',
  name: 'Trò chơi không có Bot',
  shortDescription: 'Fixture kiểm thử module không hỗ trợ Bot.',
  rulesSummary: ['Người chơi luân phiên bấm tiếp tục.'],
  minPlayers: 2,
  maxPlayers: 2,
  estimatedMinutes: 3,
  tags: ['test'],
  supportsBots: false,
  defaultConfig: { maxTurns: 2 },
  isInternalDemo: true,
};
