import type { GameManifest } from '@/core';

export interface ValidGameConfig {
  targetScore: number;
}

export const validGameManifest: GameManifest<ValidGameConfig> = {
  id: 'valid-game',
  name: 'Trò chơi mẫu hợp lệ',
  shortDescription: 'Fixture kiểm thử hợp đồng module game.',
  rulesSummary: [
    'Mỗi lượt người chơi cộng 1 hoặc 2 điểm.',
    'Ai đạt đủ điểm mục tiêu trước sẽ thắng.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  estimatedMinutes: 5,
  tags: ['test'],
  supportsBots: true,
  botDifficulties: ['easy', 'normal'],
  renderMode: '2d',
  defaultConfig: { targetScore: 6 },
  isInternalDemo: true,
};
