import type { GameManifest } from '@/core';

export type BettingLimitMode = 'no-limit' | 'pot-limit' | 'fixed-limit';

export interface PokerConfig {
  startingChips: number;
  smallBlind: number;
  bettingLimit: BettingLimitMode;
  blindEscalation: boolean;
}

export const DEFAULT_POKER_CONFIG: PokerConfig = {
  startingChips: 1000,
  smallBlind: 10,
  bettingLimit: 'no-limit',
  blindEscalation: false,
};

export const manifest: GameManifest<PokerConfig> = {
  id: 'poker',
  name: 'Poker',
  shortDescription:
    'Texas Hold’em cổ điển: ghép 2 lá tẩy với 5 lá chung, đọc vị đối thủ và quản lý chip qua từng vòng cược.',
  rulesSummary: [
    'Mỗi người được chia 2 lá bài tẩy bí mật; lần lượt mở 5 lá chung qua các vòng Flop (3 lá), Turn (1 lá) và River (1 lá).',
    'Qua mỗi vòng cược, người chơi có thể Xem (Check), Theo (Call), Cược/Tố (Raise), Tất tay (All-in) hoặc Bỏ bài (Fold).',
    'Chủ phòng cài đặt số chip khởi đầu, mức mù (Small/Big Blind) và quy tắc cược (Không giới hạn, Giới hạn Pot hoặc Cố định) trước khi bắt đầu.',
    'Người sở hữu bộ 5 lá mạnh nhất khi lật bài (hoặc người duy nhất chưa bỏ bài) thắng Pot. Người giữ toàn bộ chip thắng chung cuộc.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  estimatedMinutes: 25,
  tags: ['thẻ bài', 'chiến thuật', 'tâm lý'],
  supportsBots: true,
  botDifficulties: ['easy', 'normal'],
  renderMode: '2d',
  defaultConfig: DEFAULT_POKER_CONFIG,
};
