import type { GameManifest } from '@/core';

export type BettingLimitMode = 'no-limit' | 'pot-limit' | 'fixed-limit';

export interface FiveCardDrawConfig {
  startingChips: number;
  ante: number;
  bettingLimit: BettingLimitMode;
  anteEscalation: boolean;
}

export const DEFAULT_FIVE_CARD_DRAW_CONFIG: FiveCardDrawConfig = {
  startingChips: 1000,
  ante: 10,
  bettingLimit: 'no-limit',
  anteEscalation: false,
};

export const manifest: GameManifest<FiveCardDrawConfig> = {
  id: 'five-card-draw',
  name: 'Five Card Draw',
  shortDescription:
    'Poker 5 lá rút bài cổ điển: cược vòng đầu, đổi tối đa 5 lá để nâng cấp tay bài, cược vòng cuối và lật bài so điểm.',
  rulesSummary: [
    'Mỗi người đóng tiền sàn (Ante) và được chia kín 5 lá bài riêng.',
    'Vòng cược 1: Lần lượt Xem (Check), Theo (Call), Cược/Tố (Raise) hoặc Bỏ bài (Fold).',
    'Vòng đổi bài: Mỗi người còn lại được chọn giữ nguyên bài hoặc đổi từ 1 đến 5 lá để cải thiện tay bài.',
    'Vòng cược 2 & Lật bài: Cược tiếp một vòng nữa rồi so tay bài 5 lá mạnh nhất để ăn Pot.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  estimatedMinutes: 20,
  tags: ['thẻ bài', 'chiến thuật', 'tâm lý'],
  supportsBots: true,
  botDifficulties: ['easy', 'normal'],
  renderMode: '2d',
  defaultConfig: DEFAULT_FIVE_CARD_DRAW_CONFIG,
};
