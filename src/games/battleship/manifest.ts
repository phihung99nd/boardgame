import type { GameManifest } from '@/core';

export interface BattleshipConfig {
  bonusShotOnHit: boolean;
}

export const DEFAULT_BATTLESHIP_CONFIG: BattleshipConfig = {
  bonusShotOnHit: false,
};

export const manifest: GameManifest<BattleshipConfig> = {
  id: 'battleship',
  name: 'Battleship',
  shortDescription:
    'Bắn tàu chiến thuật 2 người: bí mật dàn trận 5 chiến hạm trên lưới 10×10, suy luận tọa độ và đánh chìm toàn bộ hạm đội đối phương.',
  rulesSummary: [
    'Mỗi người chơi bí mật bố trí 5 con tàu (dài 5, 4, 3, 3, 2 ô) theo chiều ngang hoặc dọc trên lưới 10×10.',
    'Hai người lần lượt chọn một tọa độ trên bảng đối phương để khai hỏa và nhận kết quả Trúng hoặc Trượt.',
    'Khi toàn bộ các ô của một con tàu bị bắn trúng, con tàu đó sẽ bị đánh chìm và lộ diện.',
    'Người đầu tiên bắn chìm toàn bộ 5 tàu của đối phương sẽ giành chiến thắng.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  estimatedMinutes: 10,
  tags: ['chiến thuật', 'suy luận', '2 người'],
  supportsBots: true,
  botDifficulties: ['easy', 'normal'],
  renderMode: '2d',
  defaultConfig: DEFAULT_BATTLESHIP_CONFIG,
};
