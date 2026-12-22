import type { GameManifest } from '@/core';

export const manifest: GameManifest = {
  id: 'love-letter',
  name: 'Love Letter',
  shortDescription: 'Giữ bí mật lá bài, suy đoán ý đồ đối thủ và giành token tình cảm qua từng vòng.',
  rulesSummary: [
    'Mỗi lượt rút một lá rồi đánh một trong hai lá trên tay và thực hiện hiệu ứng.',
    'Dùng hiệu ứng để xem, đổi, ép bỏ bài hoặc loại đối thủ. Người được bảo hộ không thể bị đối thủ chọn.',
    'Vòng kết thúc khi chỉ còn một người hoặc hết chồng bài. Khi hết bài, lá trên tay cao nhất thắng.',
    'Người thắng vòng nhận một token tình cảm. Đạt 7, 5 hoặc 4 token khi chơi 2, 3 hoặc 4 người sẽ thắng ván.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  estimatedMinutes: 20,
  tags: ['suy luận', 'thẻ bài', 'đối kháng'],
  supportsBots: true,
  botDifficulties: ['easy', 'normal'],
  renderMode: '2d',
  defaultConfig: {},
};
