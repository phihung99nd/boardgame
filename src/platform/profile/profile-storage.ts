import {
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  isValidThemeId,
  normalizeRoomCode,
  type PlayerProfile,
  type TabSession,
  type ThemeId,
} from '@/core';

const PROFILE_STORAGE_KEY = 'boardgame_player_profile';
const TAB_SESSION_STORAGE_KEY = 'boardgame_tab_session';
const ACTIVE_ROOM_CODE_STORAGE_KEY = 'boardgame_active_room_code';

export interface ProfileStorage {
  getProfile(): PlayerProfile | null;
  saveProfile(profile: PlayerProfile): void;
  getThemeId(): ThemeId;
  saveThemeId(themeId: ThemeId): void;
  getOrCreateTabSession(): TabSession;
  getActiveRoomCode(): string | null;
  setActiveRoomCode(code: string | null): void;
}

function getLocalStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function getSessionStorage(): Storage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  throw new Error('Trình duyệt không hỗ trợ crypto.randomUUID()');
}

export function createProfileStorage(): ProfileStorage {
  return {
    getProfile(): PlayerProfile | null {
      const storage = getLocalStorage();
      if (!storage) return null;

      try {
        const raw = storage.getItem(PROFILE_STORAGE_KEY);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null) return null;

        const candidate = parsed as Record<string, unknown>;
        if (!isNonEmptyString(candidate.nickname) || !isNonEmptyString(candidate.avatarId)) {
          return null;
        }

        return {
          nickname: candidate.nickname.trim(),
          avatarId: candidate.avatarId.trim(),
        };
      } catch {
        return null;
      }
    },

    saveProfile(profile: PlayerProfile): void {
      const storage = getLocalStorage();
      if (!storage) return;

      const normalized: PlayerProfile = {
        nickname: profile.nickname.trim(),
        avatarId: profile.avatarId.trim(),
      };
      storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(normalized));
    },

    getThemeId(): ThemeId {
      const storage = getLocalStorage();
      if (!storage) return DEFAULT_THEME_ID;

      const raw = storage.getItem(THEME_STORAGE_KEY);
      if (raw && isValidThemeId(raw)) {
        return raw;
      }
      return DEFAULT_THEME_ID;
    },

    saveThemeId(themeId: ThemeId): void {
      if (!isValidThemeId(themeId)) return;
      const storage = getLocalStorage();
      if (!storage) return;
      storage.setItem(THEME_STORAGE_KEY, themeId);
    },

    getOrCreateTabSession(): TabSession {
      const storage = getSessionStorage();
      if (storage) {
        try {
          const raw = storage.getItem(TAB_SESSION_STORAGE_KEY);
          if (raw) {
            const parsed: unknown = JSON.parse(raw);
            if (typeof parsed === 'object' && parsed !== null) {
              const candidate = parsed as Record<string, unknown>;
              if (
                isNonEmptyString(candidate.sessionId) &&
                isNonEmptyString(candidate.sessionSecret)
              ) {
                return {
                  sessionId: candidate.sessionId,
                  sessionSecret: candidate.sessionSecret,
                };
              }
            }
          }
        } catch {
          // Fall through and create a fresh tab session
        }
      }

      const fresh: TabSession = {
        sessionId: generateUuid(),
        sessionSecret: generateUuid(),
      };
      storage?.setItem(TAB_SESSION_STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    },

    getActiveRoomCode(): string | null {
      const storage = getSessionStorage();
      if (!storage) return null;

      const raw = storage.getItem(ACTIVE_ROOM_CODE_STORAGE_KEY);
      if (!isNonEmptyString(raw)) return null;
      return normalizeRoomCode(raw);
    },

    setActiveRoomCode(code: string | null): void {
      const storage = getSessionStorage();
      if (!storage) return;

      if (code === null || code.trim().length === 0) {
        storage.removeItem(ACTIVE_ROOM_CODE_STORAGE_KEY);
        return;
      }
      storage.setItem(ACTIVE_ROOM_CODE_STORAGE_KEY, normalizeRoomCode(code));
    },
  };
}

export const profileStorage: ProfileStorage = createProfileStorage();
