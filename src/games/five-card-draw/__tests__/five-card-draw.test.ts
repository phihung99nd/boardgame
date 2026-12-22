import { describe, expect, it } from 'vitest';
import { createSeededRng, type GamePlayer } from '@/core';
import { runGameModuleContractTests } from '../../../../tests/contract/game-module-contract';
import { chooseDrawIndices, fiveCardDrawBot } from '../bot';
import {
  evaluateFiveCardHand,
  fiveCardDrawEngine,
  type Card,
  type DrawState,
} from '../engine';
import fiveCardDrawModule from '../index';
import { DEFAULT_FIVE_CARD_DRAW_CONFIG } from '../manifest';

runGameModuleContractTests({
  modulePath: 'src/games/five-card-draw',
  loadModule: async () => fiveCardDrawModule,
  sampleInvalidAction: { type: 'draw', discardIndices: [99] },
});

function makePlayers(count: number): GamePlayer[] {
  return Array.from({ length: count }, (_, idx) => ({
    seatId: `seat-${idx}`,
    seatIndex: idx,
    displayName: `Người chơi ${idx + 1}`,
    avatarId: 'cat',
    isBot: false,
  }));
}

describe('Five Card Draw — Hand Evaluator', () => {
  it('ranks all standard 5-card poker hand categories in strict order', () => {
    const royalFlush: Card[] = [
      { rank: 10, suit: 'S' },
      { rank: 11, suit: 'S' },
      { rank: 12, suit: 'S' },
      { rank: 13, suit: 'S' },
      { rank: 14, suit: 'S' },
    ];
    const straightFlush: Card[] = [
      { rank: 5, suit: 'H' },
      { rank: 6, suit: 'H' },
      { rank: 7, suit: 'H' },
      { rank: 8, suit: 'H' },
      { rank: 9, suit: 'H' },
    ];
    const fourOfAKind: Card[] = [
      { rank: 13, suit: 'S' },
      { rank: 13, suit: 'H' },
      { rank: 13, suit: 'D' },
      { rank: 13, suit: 'C' },
      { rank: 2, suit: 'S' },
    ];
    const fullHouse: Card[] = [
      { rank: 12, suit: 'S' },
      { rank: 12, suit: 'H' },
      { rank: 12, suit: 'D' },
      { rank: 7, suit: 'C' },
      { rank: 7, suit: 'S' },
    ];
    const flush: Card[] = [
      { rank: 14, suit: 'D' },
      { rank: 10, suit: 'D' },
      { rank: 8, suit: 'D' },
      { rank: 4, suit: 'D' },
      { rank: 2, suit: 'D' },
    ];
    const straight: Card[] = [
      { rank: 6, suit: 'S' },
      { rank: 7, suit: 'H' },
      { rank: 8, suit: 'D' },
      { rank: 9, suit: 'C' },
      { rank: 10, suit: 'S' },
    ];
    const wheelStraight: Card[] = [
      { rank: 14, suit: 'S' },
      { rank: 2, suit: 'H' },
      { rank: 3, suit: 'D' },
      { rank: 4, suit: 'C' },
      { rank: 5, suit: 'S' },
    ];
    const threeOfAKind: Card[] = [
      { rank: 8, suit: 'S' },
      { rank: 8, suit: 'H' },
      { rank: 8, suit: 'D' },
      { rank: 14, suit: 'C' },
      { rank: 4, suit: 'S' },
    ];
    const twoPair: Card[] = [
      { rank: 11, suit: 'S' },
      { rank: 11, suit: 'H' },
      { rank: 4, suit: 'D' },
      { rank: 4, suit: 'C' },
      { rank: 13, suit: 'S' },
    ];
    const onePair: Card[] = [
      { rank: 14, suit: 'S' },
      { rank: 14, suit: 'H' },
      { rank: 10, suit: 'D' },
      { rank: 6, suit: 'C' },
      { rank: 2, suit: 'S' },
    ];
    const highCard: Card[] = [
      { rank: 14, suit: 'S' },
      { rank: 12, suit: 'H' },
      { rank: 9, suit: 'D' },
      { rank: 5, suit: 'C' },
      { rank: 2, suit: 'S' },
    ];

    const hands = [
      royalFlush,
      straightFlush,
      fourOfAKind,
      fullHouse,
      flush,
      straight,
      wheelStraight,
      threeOfAKind,
      twoPair,
      onePair,
      highCard,
    ].map((h) => evaluateFiveCardHand(h)!);

    expect(hands[0].nameVi).toBe('Sảnh chúa');
    expect(hands[1].nameVi).toBe('Thùng phá sảnh');
    expect(hands[6].nameVi).toBe('Sảnh');

    for (let i = 0; i < hands.length - 1; i += 1) {
      expect(hands[i].score).toBeGreaterThan(hands[i + 1].score);
    }
  });
});

describe('Five Card Draw — Engine Gameplay', () => {
  it('deals 5 hole cards, posts ante, and completes bet_1 -> draw -> bet_2 -> showdown', () => {
    const players = makePlayers(3);
    let state = fiveCardDrawEngine.createInitialState({
      players,
      config: DEFAULT_FIVE_CARD_DRAW_CONFIG,
      rngSeed: 1234,
    });

    expect(state.stage).toBe('betting');
    expect(state.street).toBe('bet_1');
    expect(state.pot).toBe(30); // 3 * 10 ante
    for (const p of state.players) {
      expect(p.holeCards).toHaveLength(5);
      expect(p.chips).toBe(990);
    }

    // All 3 players check in bet_1
    for (let i = 0; i < 3; i += 1) {
      const actor = state.players[state.turnIndex].seatId;
      state = fiveCardDrawEngine.applyAction(state, { type: 'check' }, actor);
    }

    expect(state.stage).toBe('drawing');
    expect(state.street).toBe('draw');

    // Player 1 draws 2 cards, Player 2 stands pat (0), Player 3 draws 3 cards
    const drawCounts = [2, 0, 3];
    for (let i = 0; i < 3; i += 1) {
      const actor = state.players[state.turnIndex].seatId;
      const count = drawCounts[i];
      const discardIndices = Array.from({ length: count }, (_, k) => k);
      state = fiveCardDrawEngine.applyAction(state, { type: 'draw', discardIndices }, actor);
    }

    expect(state.stage).toBe('betting');
    expect(state.street).toBe('bet_2');
    for (const p of state.players) {
      expect(p.holeCards).toHaveLength(5);
    }

    // All 3 players check in bet_2 -> showdown
    for (let i = 0; i < 3; i += 1) {
      const actor = state.players[state.turnIndex].seatId;
      state = fiveCardDrawEngine.applyAction(state, { type: 'check' }, actor);
    }

    expect(state.stage).toBe('hand_over');
    expect(state.street).toBe('showdown');
    expect(state.lastHandSummary?.wentToShowdown).toBe(true);
    expect(state.players.reduce((sum, p) => sum + p.chips, 0)).toBe(3000);
  });

  it('reshuffles discardPile deterministically when 6 players each draw 5 cards', () => {
    const players = makePlayers(6);
    let state = fiveCardDrawEngine.createInitialState({
      players,
      config: DEFAULT_FIVE_CARD_DRAW_CONFIG,
      rngSeed: 777,
    });

    // 52 - 6*5 = 22 cards left in deck
    expect(state.deck).toHaveLength(22);

    // Everyone checks bet_1
    for (let i = 0; i < 6; i += 1) {
      const actor = state.players[state.turnIndex].seatId;
      state = fiveCardDrawEngine.applyAction(state, { type: 'check' }, actor);
    }

    expect(state.stage).toBe('drawing');

    // All 6 players discard all 5 cards (30 cards needed > 22 in deck)
    for (let i = 0; i < 6; i += 1) {
      const actor = state.players[state.turnIndex].seatId;
      state = fiveCardDrawEngine.applyAction(
        state,
        { type: 'draw', discardIndices: [0, 1, 2, 3, 4] },
        actor
      );
    }

    expect(state.stage).toBe('betting');
    expect(state.street).toBe('bet_2');
    for (const p of state.players) {
      expect(p.holeCards).toHaveLength(5);
    }
  });

  it('awards pot immediately without showdown when all opponents fold', () => {
    const players = makePlayers(2);
    let state = fiveCardDrawEngine.createInitialState({
      players,
      config: DEFAULT_FIVE_CARD_DRAW_CONFIG,
      rngSeed: 99,
    });

    const firstActor = state.players[state.turnIndex].seatId;
    state = fiveCardDrawEngine.applyAction(state, { type: 'raise', amount: 40 }, firstActor);

    const secondActor = state.players[state.turnIndex].seatId;
    state = fiveCardDrawEngine.applyAction(state, { type: 'fold' }, secondActor);

    expect(state.stage).toBe('hand_over');
    expect(state.lastHandSummary?.wentToShowdown).toBe(false);
    const winner = state.players.find((p) => p.seatId === firstActor)!;
    expect(winner.chips).toBe(1010); // 1000 + 10 ante from opponent
  });

  it('hides opponent hole cards and deck in getPlayerView until showdown', () => {
    const players = makePlayers(2);
    const state = fiveCardDrawEngine.createInitialState({
      players,
      config: DEFAULT_FIVE_CARD_DRAW_CONFIG,
      rngSeed: 555,
    });

    const view0 = fiveCardDrawEngine.getPlayerView!(state, 'seat-0');
    expect(view0.deck).toHaveLength(0);
    expect(view0.discardPile).toHaveLength(0);
    expect(view0.players[0].holeCards).toHaveLength(5);
    expect(view0.players[1].holeCards).toHaveLength(0);
  });

  it('resolves side pots accurately when a short-stack player goes all-in', () => {
    const players = makePlayers(3);
    const initial = fiveCardDrawEngine.createInitialState({
      players,
      config: { ...DEFAULT_FIVE_CARD_DRAW_CONFIG, startingChips: 100, ante: 10 },
      rngSeed: 42,
    });

    // Construct deterministic hands at showdown-ready state
    const customState: DrawState = {
      ...initial,
      stage: 'betting',
      street: 'bet_2',
      pot: 210,
      currentBet: 90,
      turnIndex: 2,
      players: [
        {
          ...initial.players[0],
          chips: 0,
          allIn: true,
          betThisStreet: 30,
          totalContributed: 40, // Short stack all-in: wins main pot (3 * 40 = 120)
          actedThisStreet: true,
          holeCards: [
            { rank: 14, suit: 'S' },
            { rank: 14, suit: 'H' },
            { rank: 14, suit: 'D' },
            { rank: 14, suit: 'C' },
            { rank: 2, suit: 'S' },
          ], // Four of a kind
        },
        {
          ...initial.players[1],
          chips: 0,
          allIn: true,
          betThisStreet: 90,
          totalContributed: 100,
          actedThisStreet: true,
          holeCards: [
            { rank: 13, suit: 'S' },
            { rank: 13, suit: 'H' },
            { rank: 13, suit: 'D' },
            { rank: 2, suit: 'C' },
            { rank: 3, suit: 'S' },
          ], // Three kings (beats seat-2 in side pot)
        },
        {
          ...initial.players[2],
          chips: 90,
          allIn: false,
          betThisStreet: 0,
          totalContributed: 10,
          actedThisStreet: false,
          holeCards: [
            { rank: 12, suit: 'S' },
            { rank: 12, suit: 'H' },
            { rank: 5, suit: 'D' },
            { rank: 6, suit: 'C' },
            { rank: 7, suit: 'S' },
          ], // One pair
        },
      ],
    };

    const finalState = fiveCardDrawEngine.applyAction(customState, { type: 'call' }, 'seat-2');
    expect(finalState.stage).toBe('hand_over');
    // Main pot = 40 * 3 = 120 -> seat-0
    // Side pot = (100 - 40) * 2 = 120 -> seat-1
    expect(finalState.players[0].chips).toBe(120);
    expect(finalState.players[1].chips).toBe(120);
    expect(finalState.players[2].chips).toBe(0);
  });
});

describe('Five Card Draw — Bot AI', () => {
  it('stands pat on straight+ and keeps pairs while discarding kickers', () => {
    const rng = createSeededRng(100);
    const flushHand: Card[] = [
      { rank: 2, suit: 'H' },
      { rank: 5, suit: 'H' },
      { rank: 9, suit: 'H' },
      { rank: 11, suit: 'H' },
      { rank: 14, suit: 'H' },
    ];
    expect(chooseDrawIndices(flushHand, 'normal', rng)).toEqual([]);

    const onePairHand: Card[] = [
      { rank: 10, suit: 'S' },
      { rank: 4, suit: 'H' },
      { rank: 10, suit: 'D' },
      { rank: 7, suit: 'C' },
      { rank: 2, suit: 'S' },
    ];
    expect(chooseDrawIndices(onePairHand, 'normal', rng)).toEqual([1, 3, 4]);
  });

  it('draws 1 card to a 4-card flush on normal difficulty', () => {
    const rng = createSeededRng(200);
    const fourFlush: Card[] = [
      { rank: 2, suit: 'D' },
      { rank: 7, suit: 'D' },
      { rank: 9, suit: 'C' },
      { rank: 11, suit: 'D' },
      { rank: 14, suit: 'D' },
    ];
    expect(chooseDrawIndices(fourFlush, 'normal', rng)).toEqual([2]);
  });

  it('returns valid draw action when in drawing stage', async () => {
    const players = makePlayers(2);
    let state = fiveCardDrawEngine.createInitialState({
      players,
      config: DEFAULT_FIVE_CARD_DRAW_CONFIG,
      rngSeed: 321,
    });

    for (let i = 0; i < 2; i += 1) {
      const actor = state.players[state.turnIndex].seatId;
      state = fiveCardDrawEngine.applyAction(state, { type: 'check' }, actor);
    }

    expect(state.stage).toBe('drawing');
    const botSeatId = state.players[state.turnIndex].seatId;
    const action = await fiveCardDrawBot.chooseAction({
      state,
      botSeatId,
      difficulty: 'normal',
      rngSeed: 42,
      signal: new AbortController().signal,
    });

    expect(action).not.toBeNull();
    expect(action?.type).toBe('draw');
    expect(fiveCardDrawEngine.validateAction(state, action!, botSeatId)).toEqual({
      valid: true,
    });
  });
});
