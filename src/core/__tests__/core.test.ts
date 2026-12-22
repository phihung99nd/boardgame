import { describe, it, expect } from 'vitest';
import {
  AVATARS,
  isValidAvatarId,
  THEMES,
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  isValidThemeId,
  getThemeById,
  QUICK_REACTIONS,
  createSeededRng,
  ROOM_CODE_ALPHABET,
  normalizeRoomCode,
  isValidRoomCode,
  validateNickname,
  validateManifest,
} from '@/core';

describe('core primitives', () => {
  it('provides 12 to 16 unique preset avatars', () => {
    expect(AVATARS.length).toBeGreaterThanOrEqual(12);
    expect(AVATARS.length).toBeLessThanOrEqual(16);
    const ids = new Set(AVATARS.map((a) => a.id));
    expect(ids.size).toBe(AVATARS.length);
    for (const avatar of AVATARS) {
      expect(avatar.id).toBeTruthy();
      expect(avatar.label).toBeTruthy();
      expect(avatar.emoji).toBeTruthy();
      expect(avatar.bgClass).toBeTruthy();
    }
    expect(isValidAvatarId(AVATARS[0].id)).toBe(true);
    expect(isValidAvatarId('non-existent')).toBe(false);
  });

  it('defines 4 valid Neo-Brutalism themes with exact tokens and 4 distinct seat colors each', () => {
    expect(THEMES.map((t) => t.id)).toEqual([
      'sunburst',
      'mint-pop',
      'cyber-berry',
      'midnight-arcade',
    ]);
    expect(DEFAULT_THEME_ID).toBe('sunburst');
    expect(THEME_STORAGE_KEY).toBe('boardgame_theme_id');
    expect(isValidThemeId('midnight-arcade')).toBe(true);
    expect(isValidThemeId('unknown')).toBe(false);

    const sunburst = getThemeById('sunburst');
    expect(sunburst.bg).toBe('#FFF8E7');
    expect(sunburst.primary).toBe('#FFD23F');
    expect(sunburst.seatColors).toEqual(['#FF6B6B', '#38BDF8', '#4ADE80', '#FACC15']);

    const midnight = getThemeById('midnight-arcade');
    expect(midnight.bg).toBe('#111827');
    expect(midnight.border).toBe('#F8FAFC');
    expect(midnight.shadow).toBe('#000000');

    for (const theme of THEMES) {
      expect(theme.seatColors).toHaveLength(4);
      expect(new Set(theme.seatColors).size).toBe(4);
    }
  });

  it('exports the 6 standard quick reactions', () => {
    expect(QUICK_REACTIONS).toEqual(['👍', '😂', '😱', '🔥', '👏', '😅']);
  });

  it('produces identical deterministic sequences from createSeededRng without mutating input arrays', () => {
    const a = createSeededRng(42);
    const b = createSeededRng(42);
    const input = [1, 2, 3, 4, 5];

    expect([
      a.next(),
      a.nextInt(1, 6),
      a.nextInt(1, 6),
      a.pick(input),
      a.shuffle(input),
    ]).toEqual([
      b.next(),
      b.nextInt(1, 6),
      b.nextInt(1, 6),
      b.pick(input),
      b.shuffle(input),
    ]);

    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect(() => a.pick([])).toThrow();
    expect(() => a.nextInt(5, 2)).toThrow();
  });

  it('validates 6-char room codes excluding 0, O, 1, I, L', () => {
    expect(ROOM_CODE_ALPHABET).toBe('ABCDEFGHJKMNPQRSTUVWXYZ23456789');
    expect(normalizeRoomCode(' a7k-9m2 ')).toBe('A7K9M2');
    expect(isValidRoomCode('A7K9M2')).toBe(true);
    expect(isValidRoomCode('A0K9M2')).toBe(false);
    expect(isValidRoomCode('AOK9M2')).toBe(false);
    expect(isValidRoomCode('A1K9M2')).toBe(false);
    expect(isValidRoomCode('AIK9M2')).toBe(false);
    expect(isValidRoomCode('ALK9M2')).toBe(false);
    expect(isValidRoomCode('SHORT')).toBe(false);
    expect(isValidRoomCode('a7k9m2')).toBe(false);
  });

  it('validates nickname trimming and max 24 chars', () => {
    expect(validateNickname('  Minh  ')).toEqual({ valid: true, value: 'Minh' });
    expect(validateNickname('   ').valid).toBe(false);
    expect(validateNickname('a'.repeat(24)).valid).toBe(true);
    expect(validateNickname('a'.repeat(25)).valid).toBe(false);
  });

  it('rejects invalid game manifests and accepts valid 2d/3d and _sandbox manifests', () => {
    const valid = {
      id: 'my-game_1',
      name: 'Trò thử nghiệm',
      shortDescription: 'Mô tả ngắn',
      rulesSummary: ['Luật 1'],
      minPlayers: 2,
      maxPlayers: 4,
      estimatedMinutes: 10,
      tags: ['vui'],
      supportsBots: true,
      botDifficulties: ['easy', 'normal'],
      renderMode: '3d',
      defaultConfig: {},
    };
    expect(validateManifest(valid)).toEqual({ valid: true, value: valid });
    expect(validateManifest({ ...valid, id: '_sandbox', isInternalDemo: true }).valid).toBe(true);
    expect(validateManifest({ ...valid, minPlayers: 1 }).valid).toBe(false);
    expect(validateManifest({ ...valid, maxPlayers: 6 }).valid).toBe(true);
    expect(validateManifest({ ...valid, maxPlayers: 17 }).valid).toBe(false);
    expect(validateManifest({ ...valid, minPlayers: 4, maxPlayers: 2 }).valid).toBe(false);
    expect(validateManifest({ ...valid, id: 'Bad ID!' }).valid).toBe(false);
    expect(validateManifest({ ...valid, renderMode: 'vr' }).valid).toBe(false);
    expect(validateManifest({ ...valid, rulesSummary: [] }).valid).toBe(false);
    expect(validateManifest(null).valid).toBe(false);
  });
});
