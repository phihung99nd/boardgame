import type { GameManifest } from '@/core';

export type LieuAnNhieuConfig = Record<string, never>;

export const manifest: GameManifest<LieuAnNhieuConfig> = {
  id: 'lieu-an-nhieu',
  name: 'Liều Ăn Nhiều',
  shortDescription: 'Lật bài, cân nhắc dừng đúng lúc và hôi của khi người trước nổ. Ai đạt 50 điểm trước sẽ thắng.',
  rulesSummary: [
    'Lật từng lá và chọn dừng để cộng tổng điểm hoặc lật tiếp.',
    'Nếu lật trùng màu, lượt bị nổ và bạn không nhận điểm.',
    'Người kế tiếp có thể hôi dãy vừa nổ, bỏ lá gây nổ và phải lật thêm ít nhất một lá.',
    'Đủ 5 màu khác nhau được cộng 5 điểm và tự động dừng. Người đầu tiên đạt 50 điểm thắng.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  estimatedMinutes: 10,
  tags: ['bài', 'liều lĩnh', 'đua điểm'],
  supportsBots: true,
  botDifficulties: ['easy', 'normal'],
  renderMode: '2d',
  defaultConfig: {},
};
