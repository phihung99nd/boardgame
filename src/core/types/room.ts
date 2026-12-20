export type RoomStatus = 'lobby' | 'playing';

export interface Room {
  id: string;
  code: string;
  name: string;
  isPublic: boolean;
  status: RoomStatus;
  hostSeatId: string;
  selectedGameId: string | null;
  gameConfig: Record<string, unknown>;
  gameState: unknown | null;
  stateVersion: number;
  maxPlayers: number;
  createdAt: string;
  updatedAt: string;
  lastActiveAt: string;
}

export interface PublicRoomSummary {
  id: string;
  code: string;
  name: string;
  selectedGameId: string | null;
  seatCount: number;
  maxPlayers: number;
  hostDisplayName: string;
  lastActiveAt: string;
}

export const QUICK_REACTIONS = ['👍', '😂', '😱', '🔥', '👏', '😅'] as const;

export type QuickReactionEmoji = (typeof QUICK_REACTIONS)[number];

export interface ChatMessage {
  id: string;
  seatId: string;
  displayName: string;
  avatarId: string;
  text: string;
  sentAt: string;
}

export interface QuickReaction {
  id: string;
  seatId: string;
  displayName: string;
  emoji: QuickReactionEmoji;
  sentAt: string;
}
