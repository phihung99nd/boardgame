import { describe, expect, it } from 'vitest';
import { AVATARS, type GamePlayer } from '@/core';
import {
  deepFreeze,
  runGameModuleContractTests,
} from '../../../../tests/contract/game-module-contract';
import { pokerBot } from '../bot';
import {
  evaluateBestHand,
  getRaiseBounds,
  pokerEngine,
  type Card,
  type PokerAction,
  type PokerState,
} from '../engine';
import { DEFAULT_POKER_CONFIG, type PokerConfig } from '../manifest';

runGameModuleContractTests({
  modulePath: 'src/games/poker',
  loadModule: async () => (await import('../index')).default,
  sampleInvalidAction: { type: 'next_hand' } as const,
});

function createPlayers(count: number): GamePlayer[] {
  return Array.from({ length: count }, (_, i) => ({
    seatId: `seat-${i}`,
    seatIndex: i,
    displayName: `Người chơi ${i + 1}`,
    avatarId: AVATARS[i % AVATARS.length].id,
    isBot: false,
  }));
}

function createInitial(
  count = 3,
  config: Partial<PokerConfig> = {},
  rngSeed = 4242
): PokerState {
  return pokerEngine.createInitialState({
    players: createPlayers(count),
    config: { ...DEFAULT_POKER_CONFIG, ...config },
    rngSeed,
  });
}

function card(rank: Card['rank'], suit: Card['suit']): Card {
  return { rank, suit };
}

function act(state: PokerState, action: PokerAction, seatId?: string): PokerState {
  const actor = seatId ?? state.players[state.turnIndex].seatId;
  return pokerEngine.applyAction(deepFreeze(state), action, actor);
}

describe('Poker — Engine & Luật chơi', () => {
  it('chia bài tất định cho 2..6 người chơi và đặt mù đúng vị trí', () => {
    for (const count of [2, 3, 4, 6]) {
      const s1 = createInitial(count);
      const s2 = createInitial(count);
      expect(s1).toEqual(s2);
      expect(s1.players).toHaveLength(count);

      const allHoleCards = s1.players.flatMap((p) => p.holeCards);
      expect(allHoleCards).toHaveLength(count * 2);
      expect(allHoleCards.length + s1.deck.length).toBe(52);

      // Heads-up: dealer is SB
      if (count === 2) {
        expect(s1.sbIndex).toBe(s1.dealerIndex);
        expect(s1.bbIndex).toBe(1);
        expect(s1.turnIndex).toBe(0); // SB/Dealer acts first preflop
      } else {
        expect(s1.sbIndex).toBe(1);
        expect(s1.bbIndex).toBe(2);
        expect(s1.turnIndex).toBe(3 % count);
      }

      expect(s1.pot).toBe(s1.smallBlind + s1.bigBlind);
    }
  });

  it('xếp hạng đầy đủ 9 nhóm bài Poker (kể cả sảnh nhỏ A-2-3-4-5)', () => {
    const royalFlush = evaluateBestHand([
      card(14, 'S'),
      card(13, 'S'),
      card(12, 'S'),
      card(11, 'S'),
      card(10, 'S'),
      card(2, 'H'),
      card(3, 'D'),
    ])!;
    const straightFlush = evaluateBestHand([
      card(9, 'H'),
      card(8, 'H'),
      card(7, 'H'),
      card(6, 'H'),
      card(5, 'H'),
      card(14, 'C'),
      card(2, 'D'),
    ])!;
    const quads = evaluateBestHand([
      card(10, 'S'),
      card(10, 'H'),
      card(10, 'D'),
      card(10, 'C'),
      card(14, 'S'),
      card(2, 'H'),
      card(3, 'D'),
    ])!;
    const fullHouse = evaluateBestHand([
      card(13, 'S'),
      card(13, 'H'),
      card(13, 'D'),
      card(7, 'C'),
      card(7, 'S'),
      card(2, 'H'),
      card(3, 'D'),
    ])!;
    const flush = evaluateBestHand([
      card(14, 'D'),
      card(11, 'D'),
      card(9, 'D'),
      card(6, 'D'),
      card(3, 'D'),
      card(13, 'S'),
      card(2, 'C'),
    ])!;
    const wheel = evaluateBestHand([
      card(14, 'S'),
      card(2, 'H'),
      card(3, 'D'),
      card(4, 'C'),
      card(5, 'S'),
      card(13, 'C'),
      card(9, 'H'),
    ])!;
    const trips = evaluateBestHand([
      card(8, 'S'),
      card(8, 'H'),
      card(8, 'D'),
      card(14, 'C'),
      card(10, 'S'),
    ])!;
    const twoPair = evaluateBestHand([
      card(12, 'S'),
      card(12, 'H'),
      card(4, 'D'),
      card(4, 'C'),
      card(14, 'S'),
    ])!;
    const onePair = evaluateBestHand([
      card(11, 'S'),
      card(11, 'H'),
      card(14, 'D'),
      card(9, 'C'),
      card(2, 'S'),
    ])!;
    const highCard = evaluateBestHand([
      card(14, 'S'),
      card(12, 'H'),
      card(9, 'D'),
      card(6, 'C'),
      card(2, 'S'),
    ])!;

    expect(royalFlush.score).toBeGreaterThan(straightFlush.score);
    expect(straightFlush.score).toBeGreaterThan(quads.score);
    expect(quads.score).toBeGreaterThan(fullHouse.score);
    expect(fullHouse.score).toBeGreaterThan(flush.score);
    expect(flush.score).toBeGreaterThan(wheel.score);
    expect(wheel.category).toBe(4);
    expect(wheel.tiebreakers).toEqual([5]);
    expect(wheel.score).toBeGreaterThan(trips.score);
    expect(trips.score).toBeGreaterThan(twoPair.score);
    expect(twoPair.score).toBeGreaterThan(onePair.score);
    expect(onePair.score).toBeGreaterThan(highCard.score);
  });

  it('áp dụng đúng quy tắc Pot-Limit và Fixed-Limit', () => {
    const potLimit = createInitial(2, {
      startingChips: 1000,
      smallBlind: 10,
      bettingLimit: 'pot-limit',
    });
    // Pot is 30 (SB 10 + BB 20). SB (seat-0) needs 10 to call -> pot after call = 40 -> max raise to 20 + 40 = 60
    const plBounds = getRaiseBounds(potLimit, 'seat-0')!;
    expect(plBounds.minTotalBet).toBe(40);
    expect(plBounds.maxTotalBet).toBe(60);
    expect(pokerEngine.validateAction(potLimit, { type: 'raise', amount: 61 }, 'seat-0').valid).toBe(
      false
    );

    let fixedLimit = createInitial(2, {
      startingChips: 1000,
      smallBlind: 10,
      bettingLimit: 'fixed-limit',
    });
    // Pre-flop increment is BB (20), max 4 raises
    for (let i = 0; i < 4; i += 1) {
      const seatId = fixedLimit.players[fixedLimit.turnIndex].seatId;
      const bounds = getRaiseBounds(fixedLimit, seatId)!;
      expect(bounds.minTotalBet).toBe(bounds.maxTotalBet);
      fixedLimit = act(fixedLimit, { type: 'raise', amount: bounds.minTotalBet }, seatId);
    }
    const cappedSeat = fixedLimit.players[fixedLimit.turnIndex].seatId;
    expect(getRaiseBounds(fixedLimit, cappedSeat)).toBeNull();
  });

  it('xử lý thắng do đối thủ bỏ bài và chuyển sang ván mới', () => {
    const s0 = createInitial(2, { startingChips: 500, smallBlind: 10 });
    const s1 = act(s0, { type: 'fold' }, 'seat-0');
    expect(s1.stage).toBe('hand_over');
    expect(s1.lastHandSummary?.wentToShowdown).toBe(false);
    expect(s1.players[1].chips).toBe(510);
    expect(s1.players[0].chips).toBe(490);

    const next = act(s1, { type: 'next_hand' }, 'seat-1');
    expect(next.handNumber).toBe(2);
    expect(next.dealerIndex).toBe(1);
    expect(next.stage).toBe('betting');
  });

  it('chia side pot chính xác và tự động mở đủ 5 lá khi tất tay', () => {
    const s0 = createInitial(3, { startingChips: 500, smallBlind: 10 });
    const custom: PokerState = {
      ...s0,
      pot: 30,
      currentBet: 20,
      turnIndex: 0,
      deck: [
        card(2, 'C'),
        card(7, 'D'),
        card(9, 'H'),
        card(11, 'S'),
        card(13, 'C'),
      ],
      players: [
        {
          ...s0.players[0],
          chips: 100,
          holeCards: [card(14, 'S'), card(14, 'H')], // Pocket Aces
          betThisStreet: 0,
          totalContributed: 0,
        },
        {
          ...s0.players[1],
          chips: 290,
          holeCards: [card(12, 'D'), card(12, 'C')], // Pocket Queens
          betThisStreet: 10,
          totalContributed: 10,
        },
        {
          ...s0.players[2],
          chips: 280,
          holeCards: [card(4, 'S'), card(5, 'D')],
          betThisStreet: 20,
          totalContributed: 20,
        },
      ],
    };

    // Seat 0 goes all-in for 100
    const s1 = act(custom, { type: 'raise', amount: 100 }, 'seat-0');
    // Seat 1 raises all-in for 300 total
    const s2 = act(s1, { type: 'raise', amount: 300 }, 'seat-1');
    // Seat 2 calls 300 (goes all-in too) -> auto-runout to showdown!
    const s3 = act(s2, { type: 'call' }, 'seat-2');

    expect(s3.communityCards).toHaveLength(5);
    expect(s3.street).toBe('showdown');
    expect(s3.lastHandSummary?.wentToShowdown).toBe(true);
    // Total chips must be conserved: 100 + 300 + 300 = 700
    const totalChips = s3.players.reduce((sum, p) => sum + p.chips, 0);
    expect(totalChips).toBe(700);
    // Seat 0 (Aces) wins main pot of 300
    expect(s3.players[0].chips).toBe(300);
    // Seat 1 (Queens) wins side pot of 400
    expect(s3.players[1].chips).toBe(400);
    expect(s3.players[2].chips).toBe(0);
    expect(s3.players[2].eliminated).toBe(true);
  });

  it('ẩn bộ bài và bài tẩy của đối thủ trong getPlayerView khi đang cược', () => {
    const s0 = createInitial(3);
    const view0 = pokerEngine.getPlayerView!(deepFreeze(s0), 'seat-0');
    expect(view0.deck).toEqual([]);
    expect(view0.players[0].holeCards).toHaveLength(2);
    expect(view0.players[1].holeCards).toEqual([]);
    expect(view0.players[2].holeCards).toEqual([]);
  });

  it('Bot mức Dễ và Thường chơi hợp lệ đến khi kết thúc ván', async () => {
    let state = createInitial(3, { startingChips: 200, smallBlind: 20 }, 999);
    for (let step = 0; step < 300; step += 1) {
      const phase = pokerEngine.getPhaseStatus(state);
      if (phase.status === 'finished') break;
      const actorId = phase.activeSeatIds[0];
      const difficulty = actorId === 'seat-0' ? 'easy' : 'normal';
      const action = await pokerBot.chooseAction({
        state: deepFreeze(state),
        botSeatId: actorId,
        difficulty,
        rngSeed: 500 + step,
        signal: new AbortController().signal,
      });
      expect(action).not.toBeNull();
      expect(pokerEngine.validateAction(state, action!, actorId)).toEqual({ valid: true });
      state = pokerEngine.applyAction(deepFreeze(state), action!, actorId);
    }
    const finalTotal = state.players.reduce((sum, p) => sum + p.chips, 0);
    expect(finalTotal).toBe(600);
  });
});
