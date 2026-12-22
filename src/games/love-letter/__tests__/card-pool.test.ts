import { describe, expect, it } from 'vitest';
import { AVATARS, type GamePlayer } from '@/core';
import { getCardPool } from '../card-pool';
import { loveLetterEngine } from '../engine';

const players: GamePlayer[] = [0, 1].map((i) => ({
  seatId: `s${i}`, seatIndex: i, displayName: `Người ${i}`, avatarId: AVATARS[i].id, isBot: false,
}));

describe('Theo dõi bộ bài', () => {
  it('trừ bài đã bỏ, bài mở, bài của mình và bài đã xem riêng', () => {
    const base = loveLetterEngine.createInitialState({ players, config: {}, rngSeed: 12 });
    const state = { ...base, drawn: 1 as const, faceUp: [1 as const, 2 as const],
      players: base.players.map((p, i) => ({ ...p, hand: i === 0 ? 1 as const : 3 as const,
        discards: i === 0 ? [1 as const] : [] })),
      peeks: [{ viewer: 's0', target: 's1', card: 3 as const }] };
    const pool = getCardPool(state, 's0');
    expect(pool.find((p) => p.card === 1)).toMatchObject({ total: 5, discarded: 1, faceUp: 1, held: 2, unseen: 1 });
    expect(pool.find((p) => p.card === 3)).toMatchObject({ peeked: 1, unseen: 1 });
  });

  it('không dùng bài bí mật của đối thủ hoặc thứ tự chồng rút', () => {
    const base = loveLetterEngine.createInitialState({ players, config: {}, rngSeed: 12 });
    const changed = { ...base, deck: [...base.deck].reverse(),
      players: base.players.map((p, i) => i === 1 ? { ...p, hand: 8 as const } : p) };
    expect(getCardPool(changed, 's0')).toEqual(getCardPool(base, 's0'));
    const view = loveLetterEngine.getPlayerView!(base, 's1');
    expect(getCardPool(view, 's1').reduce((n, p) => n + p.held, 0)).toBe(1);
  });
});
