import { create } from 'zustand';
import {
  isValidThemeId,
  type ChatMessage,
  type PlayerProfile,
  type QuickReaction,
  type Room,
  type Seat,
  type TabSession,
  type ThemeId,
} from '@/core';
import { profileStorage } from '@/platform/profile/profile-storage';

const MAX_CHAT_MESSAGES = 50;
const MAX_REACTIONS = 20;

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  message: string;
}

export interface AppState {
  themeId: ThemeId;
  setThemeId: (themeId: ThemeId) => void;
  profile: PlayerProfile | null;
  setProfile: (profile: PlayerProfile) => void;
  tabSession: TabSession;
  pendingRedirectPath: string | null;
  setPendingRedirectPath: (path: string | null) => void;
  room: Room | null;
  seats: Seat[];
  onlineSeatIds: string[];
  messages: ChatMessage[];
  reactions: QuickReaction[];
  toast: ToastMessage | null;
  setRoomSnapshot: (room: Room | null, seats: Seat[]) => void;
  setRoom: (room: Room | null) => void;
  setSeats: (seats: Seat[]) => void;
  setOnlineSeatIds: (seatIds: string[]) => void;
  addMessage: (message: ChatMessage) => void;
  setMessages: (messages: ChatMessage[]) => void;
  addReaction: (reaction: QuickReaction) => void;
  clearRoomState: () => void;
  showToast: (message: string, tone?: ToastTone) => void;
  clearToast: () => void;
}

export function applyThemeToDocument(themeId: ThemeId): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = themeId;
  }
}

const initialThemeId = profileStorage.getThemeId();
applyThemeToDocument(initialThemeId);

export const useAppStore = create<AppState>((set) => ({
  themeId: initialThemeId,
  setThemeId: (themeId) => {
    if (!isValidThemeId(themeId)) return;
    profileStorage.saveThemeId(themeId);
    applyThemeToDocument(themeId);
    set({ themeId });
  },

  profile: profileStorage.getProfile(),
  setProfile: (profile) => {
    const normalized: PlayerProfile = {
      nickname: profile.nickname.trim(),
      avatarId: profile.avatarId.trim(),
    };
    profileStorage.saveProfile(normalized);
    set({ profile: normalized });
  },

  tabSession: profileStorage.getOrCreateTabSession(),
  pendingRedirectPath: null,
  setPendingRedirectPath: (pendingRedirectPath) => set({ pendingRedirectPath }),

  room: null,
  seats: [],
  onlineSeatIds: [],
  messages: [],
  reactions: [],
  toast: null,

  setRoomSnapshot: (room, seats) => set({ room, seats }),
  setRoom: (room) => set({ room }),
  setSeats: (seats) => set({ seats }),
  setOnlineSeatIds: (onlineSeatIds) => set({ onlineSeatIds }),

  addMessage: (message) =>
    set((state) => ({
      messages: [...state.messages, message].slice(-MAX_CHAT_MESSAGES),
    })),

  setMessages: (messages) =>
    set({ messages: messages.slice(-MAX_CHAT_MESSAGES) }),

  addReaction: (reaction) =>
    set((state) => ({
      reactions: [...state.reactions, reaction].slice(-MAX_REACTIONS),
    })),

  clearRoomState: () =>
    set({
      room: null,
      seats: [],
      onlineSeatIds: [],
      messages: [],
      reactions: [],
    }),

  showToast: (message, tone = 'info') =>
    set({
      toast: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tone,
        message,
      },
    }),

  clearToast: () => set({ toast: null }),
}));
