import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_THEME_ID, THEME_STORAGE_KEY } from '@/core';
import { createProfileStorage } from '../profile-storage';

describe('ProfileStorage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('persists nickname/avatar in localStorage and unique tab session in sessionStorage', () => {
    const storage = createProfileStorage();
    expect(storage.getProfile()).toBeNull();

    storage.saveProfile({ nickname: 'Lan', avatarId: 'fox' });
    expect(storage.getProfile()).toEqual({ nickname: 'Lan', avatarId: 'fox' });

    const s1 = storage.getOrCreateTabSession();
    const s2 = storage.getOrCreateTabSession();
    expect(s1).toEqual(s2);
    expect(s1.sessionId).toBeTruthy();
    expect(s1.sessionSecret).toBeTruthy();
    expect(s1.sessionId).not.toBe(s1.sessionSecret);
  });

  it('returns null when stored profile JSON is malformed or incomplete', () => {
    const storage = createProfileStorage();
    localStorage.setItem('boardgame_player_profile', '{not-json');
    expect(storage.getProfile()).toBeNull();

    localStorage.setItem('boardgame_player_profile', JSON.stringify({ nickname: '   ', avatarId: 'fox' }));
    expect(storage.getProfile()).toBeNull();
  });

  it('gets and saves themeId using THEME_STORAGE_KEY with fallback to DEFAULT_THEME_ID', () => {
    const storage = createProfileStorage();
    expect(storage.getThemeId()).toBe(DEFAULT_THEME_ID);

    storage.saveThemeId('midnight-arcade');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('midnight-arcade');
    expect(storage.getThemeId()).toBe('midnight-arcade');

    localStorage.setItem(THEME_STORAGE_KEY, 'unknown-theme');
    expect(storage.getThemeId()).toBe(DEFAULT_THEME_ID);
  });

  it('gets and sets active room code in sessionStorage per tab', () => {
    const storage = createProfileStorage();
    expect(storage.getActiveRoomCode()).toBeNull();

    storage.setActiveRoomCode('a7k9m2');
    expect(storage.getActiveRoomCode()).toBe('A7K9M2');

    storage.setActiveRoomCode(null);
    expect(storage.getActiveRoomCode()).toBeNull();
  });
});
