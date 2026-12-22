import { describe, expect, it } from 'vitest';
import { AVATARS, type GamePlayer } from '@/core';
import { runGameModuleContractTests, deepFreeze } from '../../../../tests/contract/game-module-contract';
import { lieuAnNhieuBot } from '../bot';
import {
  COLORS, createDeck, handPoints, lieuAnNhieuEngine as engine,
  type Card, type LieuAnNhieuState,
} from '../engine';
import { manifest } from '../manifest';

runGameModuleContractTests({
  modulePath: 'src/games/lieu-an-nhieu',
  loadModule: async () => (await import('../index')).default,
  sampleInvalidAction: { type: 'bank' } as const,
});

function players(count = 2): GamePlayer[] {
  return Array.from({ length: count }, (_, i) => ({
    seatId: `seat-${i}`, seatIndex: i, displayName: `Người ${i}`,
    avatarId: AVATARS[i].id, isBot: false,
  }));
}

function initial(count = 2): LieuAnNhieuState {
  return engine.createInitialState({ players: players(count), config: manifest.defaultConfig, rngSeed: 123 });
}

// The next card is at the end of the deck.
function withNext(state: LieuAnNhieuState, ...cards: Card[]): LieuAnNhieuState {
  return { ...state, deck: [...cards].reverse() };
}

describe('Luật Liều Ăn Nhiều', () => {
  it('tạo đúng 60 lá và xáo bài theo seed cho 2–4 người', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(60);
    for (const color of COLORS) {
      expect(deck.filter((c) => c.color === color).map((c) => c.value))
        .toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5]);
    }
    for (const count of [2, 3, 4]) {
      const state = initial(count);
      expect(state).toEqual(initial(count));
      expect(state.players).toHaveLength(count);
      expect(engine.getPhaseStatus(state).activeSeatIds).toEqual(['seat-0']);
    }
    expect(engine.createInitialState({ players: players(), config: {}, rngSeed: 456 }).deck)
      .not.toEqual(initial().deck);
  });

  it('chỉ cho người tới lượt lật, không dừng hoặc hôi khi chưa có dãy', () => {
    const state = initial();
    expect(engine.validateAction(state, { type: 'draw' }, 'seat-1').valid).toBe(false);
    expect(engine.validateAction(state, { type: 'bank' }, 'seat-0').valid).toBe(false);
    expect(engine.validateAction(state, { type: 'steal' }, 'seat-0').valid).toBe(false);
    expect(engine.validateAction(state, { type: 'khac' } as never, 'seat-0').valid).toBe(false);
    expect(() => engine.applyAction(state, { type: 'bank' }, 'seat-0')).toThrow();
  });

  it('dừng cộng tổng điểm và chuyển lượt, không sửa trạng thái cũ', () => {
    const state = deepFreeze(withNext(initial(), { color: 'do', value: 3 }, { color: 'lam', value: 4 }));
    const one = engine.applyAction(state, { type: 'draw' }, 'seat-0');
    const two = engine.applyAction(one, { type: 'draw' }, 'seat-0');
    expect(handPoints(two.hand)).toBe(7);
    const banked = engine.applyAction(deepFreeze(two), { type: 'bank' }, 'seat-0');
    expect(banked.players[0].score).toBe(7);
    expect(banked.discard).toHaveLength(2);
    expect(banked.hand).toEqual([]);
    expect(banked.turnIndex).toBe(1);
    expect(state.hand).toEqual([]);
  });

  it('nổ bỏ lá trùng, cho người kế tiếp hôi và buộc lật thêm', () => {
    let state = withNext(initial(3), { color: 'do', value: 2 }, { color: 'lam', value: 3 },
      { color: 'do', value: 5 }, { color: 'luc', value: 1 });
    for (let i = 0; i < 3; i++) state = engine.applyAction(state, { type: 'draw' }, 'seat-0');
    expect(state.players[0].score).toBe(0);
    expect(state.lastMove?.type).toBe('bust');
    expect(state.discard).toEqual([{ color: 'do', value: 5 }]);
    expect(state.offer).toHaveLength(2);
    state = engine.applyAction(state, { type: 'steal' }, 'seat-1');
    expect(state.hand).toHaveLength(2);
    expect(engine.validateAction(state, { type: 'bank' }, 'seat-1').valid).toBe(false);
    expect(engine.validateAction(state, { type: 'steal' }, 'seat-1').valid).toBe(false);
    state = engine.applyAction(state, { type: 'draw' }, 'seat-1');
    state = engine.applyAction(state, { type: 'bank' }, 'seat-1');
    expect(state.players[1].score).toBe(6);
    expect(state.turnIndex).toBe(2);
  });

  it('có thể bỏ qua dãy hoặc nổ tiếp sau khi hôi', () => {
    const base = { ...initial(), turnIndex: 1, offer: [{ color: 'do' as const, value: 4 }] };
    const state = withNext(base, { color: 'do', value: 1 });
    const skipped = engine.applyAction(state, { type: 'draw' }, 'seat-1');
    expect(skipped.hand).toEqual([{ color: 'do', value: 1 }]);
    expect(skipped.discard).toEqual(base.offer);
    const stolen = engine.applyAction(state, { type: 'steal' }, 'seat-1');
    const busted = engine.applyAction(stolen, { type: 'draw' }, 'seat-1');
    expect(busted.turnIndex).toBe(0);
    expect(busted.offer).toEqual(base.offer);
    expect(busted.players[1].score).toBe(0);
  });

  it('đủ 5 màu tự cộng thưởng, dừng và xét thắng ở mốc 50', () => {
    const base = initial();
    let state = withNext({ ...base, players: base.players.map((p, i) => ({ ...p, score: i === 0 ? 30 : 0 })) },
      ...COLORS.map((color) => ({ color, value: 3 })));
    for (let i = 0; i < 5; i++) state = engine.applyAction(state, { type: 'draw' }, 'seat-0');
    expect(state.players[0].score).toBe(50);
    expect(state.lastMove?.type).toBe('complete');
    expect(state.hand).toEqual([]);
    expect(engine.getPhaseStatus(state)).toMatchObject({ status: 'finished', winnerSeatIds: ['seat-0'], activeSeatIds: [] });
    expect(engine.validateAction(state, { type: 'draw' }, 'seat-0').valid).toBe(false);
  });

  it('xáo lại bài bỏ khi hết bộ bài và giữ tính tất định', () => {
    const state = { ...initial(), deck: [], discard: createDeck() };
    const next = engine.applyAction(state, { type: 'draw' }, 'seat-0');
    expect(next.deck).toHaveLength(59);
    expect(next.discard).toEqual([]);
    expect(next.hand).toHaveLength(1);
    expect(next).toEqual(engine.applyAction(state, { type: 'draw' }, 'seat-0'));
  });

  it('giữ đủ bộ bài qua nhiều lượt và kết thúc ván bốn người', async () => {
    const inventory = (cards: Card[]) => cards.map((c) => `${c.color}:${c.value}`).sort();
    const expected = inventory(createDeck());
    let state = initial(4);
    for (let step = 0; step < 1000 && !state.winnerSeatId; step++) {
      const seat = state.players[state.turnIndex].seatId;
      const action = await lieuAnNhieuBot.chooseAction({
        state, botSeatId: seat, difficulty: 'normal', rngSeed: step,
        signal: new AbortController().signal,
      });
      expect(action).not.toBeNull();
      state = engine.applyAction(state, action!, seat);
      expect(inventory([...state.deck, ...state.discard, ...state.hand, ...state.offer])).toEqual(expected);
    }
    expect(state.winnerSeatId).not.toBeNull();
  });
});

describe('Bot Liều Ăn Nhiều', () => {
  const signal = new AbortController().signal;
  it('tôn trọng lượt, hủy và buộc lật sau khi hôi', async () => {
    const state = { ...initial(), offer: [{ color: 'do' as const, value: 5 }] };
    const params = { state, botSeatId: 'seat-0', difficulty: 'normal' as const, rngSeed: 42, signal };
    expect(await lieuAnNhieuBot.chooseAction(params)).toEqual({ type: 'steal' });
    const stolen = engine.applyAction(state, { type: 'steal' }, 'seat-0');
    expect(await lieuAnNhieuBot.chooseAction({ ...params, state: stolen })).toEqual({ type: 'draw' });
    expect(await lieuAnNhieuBot.chooseAction({ ...params, botSeatId: 'seat-1' })).toBeNull();
    const controller = new AbortController();
    controller.abort();
    expect(await lieuAnNhieuBot.chooseAction({ ...params, signal: controller.signal })).toBeNull();
  });

  it('dừng khi đủ thắng và chọn theo rủi ro ở mức thường', async () => {
    const base = initial();
    const state = { ...base, hasDrawn: true, hand: [{ color: 'do' as const, value: 5 }],
      players: base.players.map((p, i) => ({ ...p, score: i === 0 ? 45 : 0 })) };
    for (const difficulty of ['easy', 'normal'] as const) {
      expect(await lieuAnNhieuBot.chooseAction({ state, botSeatId: 'seat-0', difficulty, rngSeed: 1, signal }))
        .toEqual({ type: 'bank' });
    }
    const risky = { ...state, players: base.players, deck: [{ color: 'do' as const, value: 1 }] };
    const safe = { ...risky, deck: [{ color: 'lam' as const, value: 1 }] };
    const params = { botSeatId: 'seat-0', difficulty: 'normal' as const, rngSeed: 1, signal };
    expect(await lieuAnNhieuBot.chooseAction({ ...params, state: risky })).toEqual({ type: 'bank' });
    expect(await lieuAnNhieuBot.chooseAction({ ...params, state: safe })).toEqual({ type: 'draw' });
  });
});
