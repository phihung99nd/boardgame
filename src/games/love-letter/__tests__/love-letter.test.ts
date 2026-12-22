import { describe, expect, it } from 'vitest';
import { AVATARS, type GamePlayer } from '@/core';
import { deepFreeze, runGameModuleContractTests } from '../../../../tests/contract/game-module-contract';
import { loveLetterBot } from '../bot';
import {
  CARD_VALUES, TOKEN_GOALS, legalActions, loveLetterEngine as engine,
  type CardValue, type LoveLetterAction, type LoveLetterState,
} from '../engine';

runGameModuleContractTests({
  modulePath: 'src/games/love-letter',
  loadModule: async () => (await import('../index')).default,
  sampleInvalidAction: { type: 'next_round' } as const,
});

function players(count: number): GamePlayer[] {
  return Array.from({ length: count }, (_, i) => ({
    seatId: `s${i}`, seatIndex: i, displayName: `Người ${i}`, avatarId: AVATARS[i].id, isBot: false,
  }));
}

function initial(count = 3): LoveLetterState {
  return engine.createInitialState({ players: players(count), config: {}, rngSeed: 1234 });
}

function fixture(drawn: CardValue, hands: CardValue[] = [4, 5, 6]): LoveLetterState {
  const state = initial(hands.length);
  return { ...state, drawn, deck: [2, 3, 4], setAside: 8,
    players: state.players.map((p, i) => ({ ...p, hand: hands[i] })) };
}

function play(state: LoveLetterState, action: LoveLetterAction): LoveLetterState {
  return engine.applyAction(deepFreeze(state), action, state.players[state.turnIndex].seatId);
}

describe('Love Letter', () => {
  it('chia bài tất định, đúng bộ 16 lá và bài mở cho hai người', () => {
    for (const count of [2, 3, 4]) {
      const state = initial(count);
      expect(state).toEqual(initial(count));
      const all = [...state.deck, ...state.faceUp, state.setAside!, state.drawn!, ...state.players.map((p) => p.hand!)];
      expect(all).toHaveLength(16);
      expect(CARD_VALUES.map((c) => all.filter((x) => x === c).length)).toEqual([5, 2, 2, 2, 2, 1, 1, 1]);
      expect(state.faceUp).toHaveLength(count === 2 ? 3 : 0);
      expect(TOKEN_GOALS[count]).toBe(count === 2 ? 7 : count === 3 ? 5 : 4);
    }
  });

  it('Cận vệ cần mục tiêu và dự đoán hợp lệ, loại khi đoán đúng', () => {
    const state = fixture(1);
    const action = { type: 'play', cardIndex: 1, targetSeatId: 's1', guess: 5 } as const;
    expect(engine.validateAction(state, action, 's1').valid).toBe(false);
    expect(engine.validateAction(state, { ...action, guess: 1 }, 's0').valid).toBe(false);
    expect(engine.validateAction(state, { ...action, targetSeatId: 's0' }, 's0').valid).toBe(false);
    const miss = play(state, { ...action, guess: 6 });
    expect(miss.players[1].eliminated).toBe(false);
    const hit = play(state, action);
    expect(hit.players[1].eliminated).toBe(true);
    expect(hit.players[1].discards).toEqual([5]);
    expect(hit.turnIndex).toBe(2);
  });

  it('Tu sĩ chỉ cho người xem thấy bài, chờ xác nhận và hủy thông tin khi bài đổi', () => {
    const resolving = play(fixture(2), { type: 'play', cardIndex: 1, targetSeatId: 's1' });
    expect(resolving.stage).toBe('resolving');
    expect(resolving.peeks).toEqual([{ viewer: 's0', target: 's1', card: 5 }]);
    const view = engine.getPlayerView!(resolving, 's0');
    expect(view.players[1].hand).toBeNull();
    expect(view.drawn).toBeNull();
    expect(view.deck).toEqual(Array(resolving.deck.length).fill(0));
    expect(view.setAside).toBeNull();
    expect(view.pendingResolution).toMatchObject({ kind: 'priest', targetCard: 5 });
    const otherView = engine.getPlayerView!(resolving, 's2');
    expect(otherView.peeks).toEqual([]);
    expect(otherView.pendingResolution).toMatchObject({ kind: 'priest', targetCard: null });
    expect(engine.validateAction(resolving, { type: 'ack_resolution' }, 's1').valid).toBe(false);
    const state = engine.applyAction(deepFreeze(resolving), { type: 'ack_resolution' }, 's0');
    expect(state.stage).toBe('playing');
    expect(state.turnIndex).toBe(1);
    const next = play(state, { type: 'play', cardIndex: 0, targetSeatId: 's1' });
    expect(next.peeks).toEqual([]);
  });

  it('Nam tước so lá còn giữ, xử lý thắng thua/hòa và ẩn bài với người thứ 3', () => {
    const action = { type: 'play', cardIndex: 1, targetSeatId: 's1' } as const;
    const resolvingWin = play(fixture(3, [8, 5, 4]), action);
    expect(resolvingWin.stage).toBe('resolving');
    expect(resolvingWin.players[1].eliminated).toBe(true);
    expect(engine.getPlayerView!(resolvingWin, 's0').pendingResolution).toMatchObject({ kind: 'baron', actorCard: 8, targetCard: 5 });
    expect(engine.getPlayerView!(resolvingWin, 's1').pendingResolution).toMatchObject({ kind: 'baron', actorCard: 8, targetCard: 5 });
    expect(engine.getPlayerView!(resolvingWin, 's2').pendingResolution).toMatchObject({ kind: 'baron', actorCard: null, targetCard: null });
    const afterAck1 = engine.applyAction(deepFreeze(resolvingWin), { type: 'ack_resolution' }, 's0');
    expect(afterAck1.stage).toBe('resolving');
    const afterAck2 = engine.applyAction(deepFreeze(afterAck1), { type: 'ack_resolution' }, 's1');
    expect(afterAck2.stage).toBe('playing');
    expect(afterAck2.turnIndex).toBe(2);

    expect(play(fixture(3, [2, 5, 4]), action).players[0].eliminated).toBe(true);
    const tie = play(fixture(3, [5, 5, 4]), action);
    expect(tie.players.every((p) => !p.eliminated)).toBe(true);
  });

  it('Hầu gái bảo hộ đến đầu lượt tiếp theo và không thể bị chọn', () => {
    const state = play({ ...fixture(4), deck: [2, 4, 4, 4, 4] }, { type: 'play', cardIndex: 1 });
    expect(state.players[0].protected).toBe(true);
    const attack = { ...state, drawn: 1 as const };
    expect(engine.validateAction(attack, { type: 'play', cardIndex: 1, targetSeatId: 's0', guess: 4 }, 's1').valid).toBe(false);
    const after = play(state, { type: 'play', cardIndex: 0, targetSeatId: 's2' });
    const next = play(after, { type: 'play', cardIndex: 1 });
    expect(next.turnIndex).toBe(0);
    expect(next.players[0].protected).toBe(false);
  });

  it('Hoàng tử buộc bỏ bài, có thể chọn mình và dùng lá dự phòng khi hết bài', () => {
    const action = { type: 'play', cardIndex: 1, targetSeatId: 's1' } as const;
    const out = play(fixture(5, [4, 8, 6]), action);
    expect(out.players[1].eliminated).toBe(true);
    expect(out.players[1].discards).toEqual([8]);
    const base = { ...fixture(5), deck: [] };
    const self = play(base, { type: 'play', cardIndex: 1, targetSeatId: 's0' });
    expect(self.players[0].discards).toEqual([5, 4]);
    expect(self.players[0].hand).toBe(8);
    expect(self.setAside).toBeNull();
    expect(self.stage).toBe('roundEnd');
    const selfOut = play(fixture(5, [8, 2, 3]), { type: 'play', cardIndex: 1, targetSeatId: 's0' });
    expect(selfOut.players[0].eliminated).toBe(true);
  });

  it('Quốc vương đổi bài và Nữ bá tước phải đánh khi giữ Hoàng tử hoặc Quốc vương', () => {
    const swapped = play(fixture(6), { type: 'play', cardIndex: 1, targetSeatId: 's1' });
    expect(swapped.players[0].hand).toBe(5);
    expect(swapped.players[1].hand).toBe(4);
    for (const drawn of [5, 6] as const) {
      const state = fixture(drawn, [7, 2, 3]);
      expect(engine.validateAction(state, { type: 'play', cardIndex: 1, targetSeatId: 's1' }, 's0').valid).toBe(false);
      expect(engine.validateAction(state, { type: 'play', cardIndex: 0 }, 's0').valid).toBe(true);
    }
  });

  it('Công chúa bị đánh sẽ loại chính mình và vòng dừng khi còn một người', () => {
    const next = play(fixture(8, [2, 4]), { type: 'play', cardIndex: 1 });
    expect(next.players[0].eliminated).toBe(true);
    expect(next.players[0].discards).toEqual([8, 2]);
    expect(next.roundWinners).toEqual(['s1']);
    expect(next.players[1].tokens).toBe(1);
  });

  it('hết bài xét lá cao nhất, hòa xét tổng bài đã đánh rồi chia token nếu vẫn hòa', () => {
    const fixtureState = fixture(4, [6, 6, 6]);
    const base = { ...fixtureState, deck: [] as CardValue[],
      players: fixtureState.players.map((p, i) => ({ ...p, discards: i ? [4 as const] : [] })) };
    const tied = play(base, { type: 'play', cardIndex: 1 });
    expect(tied.roundWinners).toEqual(['s0', 's1', 's2']);
    const withDiscards = { ...base, players: base.players.map((p, i) => ({ ...p, discards: i === 1 ? [8 as const] : p.discards })) };
    const winner = play(withDiscards, { type: 'play', cardIndex: 1 });
    expect(winner.roundWinners).toEqual(['s1']);
    expect(winner.players[1].tokens).toBe(1);
    expect(engine.validateAction(winner, { type: 'next_round' }, 's0').valid).toBe(false);
    const next = engine.applyAction(winner, { type: 'next_round' }, 's1');
    expect(next.round).toBe(2);
    expect(next.players[next.turnIndex].seatId).toBe('s1');
    expect(next.players[1].tokens).toBe(1);
  });

  it('kết thúc ván khi đạt mốc token', () => {
    const base = fixture(8, [2, 4]);
    const state = { ...base, players: base.players.map((p, i) => ({ ...p, tokens: i === 1 ? 6 : 0 })) };
    const end = play(state, { type: 'play', cardIndex: 1 });
    expect(engine.getPhaseStatus(end)).toMatchObject({ status: 'finished', winnerSeatIds: ['s1'] });
    expect(legalActions(end, 's1')).toEqual([]);
  });
});

describe('Bot Love Letter', () => {
  it('chọn hợp lệ, tất định, tôn trọng hủy và ưu tiên giữ Công chúa', async () => {
    const state = fixture(1, [8, 5, 6]);
    const params = { state, botSeatId: 's0', difficulty: 'normal' as const, rngSeed: 42, signal: new AbortController().signal };
    const action = await loveLetterBot.chooseAction(params);
    expect(action).toEqual(await loveLetterBot.chooseAction(params));
    expect(action).toMatchObject({ type: 'play', cardIndex: 1 });
    expect(engine.validateAction(state, action!, 's0')).toEqual({ valid: true });
    expect(await loveLetterBot.chooseAction({ ...params, botSeatId: 's1' })).toBeNull();
    const controller = new AbortController();
    controller.abort();
    expect(await loveLetterBot.chooseAction({ ...params, signal: controller.signal })).toBeNull();
  });

  it('chơi trọn ván với cả hai mức và số ghế khác nhau', async () => {
    for (const count of [2, 3, 4]) for (const difficulty of ['easy', 'normal'] as const) {
      let state = initial(count);
      for (let step = 0; step < 1500 && state.stage !== 'finished'; step++) {
        const seatId = engine.getPhaseStatus(state).activeSeatIds[0];
        const action = await loveLetterBot.chooseAction({ state: deepFreeze(state), botSeatId: seatId,
          difficulty, rngSeed: step + 20, signal: new AbortController().signal });
        expect(action).not.toBeNull();
        expect(engine.validateAction(state, action!, seatId).valid).toBe(true);
        state = engine.applyAction(state, action!, seatId);
      }
      expect(state.stage).toBe('finished');
      expect(state.matchWinners.length).toBeGreaterThan(0);
    }
  });
});
