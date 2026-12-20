export interface PlayerProfile {
  nickname: string;
  avatarId: string;
}

export interface TabSession {
  sessionId: string;
  sessionSecret: string;
}

export type BotDifficulty = 'easy' | 'normal';

export interface Seat {
  id: string;
  roomId: string;
  seatIndex: 0 | 1 | 2 | 3;
  isBot: boolean;
  isTempReplacement: boolean;
  botDifficulty: BotDifficulty | null;
  displayName: string;
  avatarId: string;
  isReady: boolean;
  joinedAt: string;
}
