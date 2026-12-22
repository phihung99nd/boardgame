import type { GameManifest } from '@/core';

export interface SandboxConfig {
  targetScore: number;
}

export const manifest: GameManifest<SandboxConfig> = {
  id: '_sandbox',
  name: 'Đua Chạm Mốc 10 Điểm',
  shortDescription:
    'Module kiểm chứng nền tảng: tung xúc xắc 1–3 điểm và dùng lá thưởng bí mật +2 điểm để về đích trước.',
  rulesSummary: [
    'Mỗi lượt người chơi chọn Tung xúc xắc (+1 đến +3 điểm) hoặc Dùng lá thưởng bí mật (+2 điểm, tối đa 1 lần/ván).',
    'Trạng thái lá thưởng bí mật của đối thủ được ẩn trên bảng điểm của bạn.',
    'Người chơi đầu tiên chạm mốc điểm mục tiêu (mặc định 10 điểm) sẽ chiến thắng.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  estimatedMinutes: 5,
  tags: ['kiểm chứng', 'nhanh', 'đua điểm'],
  supportsBots: true,
  botDifficulties: ['easy', 'normal'],
  renderMode: '2d',
  defaultConfig: {
    targetScore: 10,
  },
  isInternalDemo: true,
};
