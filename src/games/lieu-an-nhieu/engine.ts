import { createSeededRng, type GameEngine } from '@/core';
import type { LieuAnNhieuConfig } from './manifest';

export const COLORS = ['do', 'lam', 'luc', 'vang', 'tim'] as const;
export type CardColor = (typeof COLORS)[number];
export interface Card { color: CardColor; value: number }
export type LieuAnNhieuAction = { type: 'draw' } | { type: 'bank' } | { type: 'steal' };
export interface PlayerScore { seatId: string; seatIndex: number; displayName: string; score: number }
export interface LastMove {
  seatId: string;
  type: 'draw' | 'bank' | 'steal' | 'bust' | 'complete';
  card: Card | null;
  points: number;
}
export interface LieuAnNhieuState {
  players: PlayerScore[];
  turnIndex: number;
  turnNumber: number;
  deck: Card[];
  discard: Card[];
  hand: Card[];
  offer: Card[];
  hasDrawn: boolean;
  rngState: number;
  winnerSeatId: string | null;
  lastMove: LastMove | null;
}

export const TARGET_SCORE = 50;
export const FIVE_COLOR_BONUS = 5;
const VALUES = [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5];

export function createDeck(): Card[] {
  return COLORS.flatMap((color) => VALUES.map((value) => ({ color, value })));
}

export function handPoints(cards: readonly Card[]): number {
  return cards.reduce((sum, card) => sum + card.value, 0);
}

function nextTurn(state: LieuAnNhieuState): LieuAnNhieuState {
  return {
    ...state,
    turnIndex: (state.turnIndex + 1) % state.players.length,
    turnNumber: state.turnNumber + 1,
    hand: [],
    hasDrawn: false,
  };
}

function bank(state: LieuAnNhieuState, bonus: number, card: Card | null): LieuAnNhieuState {
  const points = handPoints(state.hand) + bonus;
  const actor = state.players[state.turnIndex];
  const players = state.players.map((p) => p.seatId === actor.seatId
    ? { ...p, score: p.score + points } : p);
  const winnerSeatId = players[state.turnIndex].score >= TARGET_SCORE ? actor.seatId : null;
  const result = {
    ...state, players, winnerSeatId,
    discard: [...state.discard, ...state.hand],
    hand: [], hasDrawn: false,
    lastMove: { seatId: actor.seatId, type: bonus ? 'complete' as const : 'bank' as const, card, points },
  };
  return winnerSeatId ? result : nextTurn(result);
}

export const lieuAnNhieuEngine: GameEngine<LieuAnNhieuState, LieuAnNhieuAction, LieuAnNhieuConfig> = {
  createInitialState({ players, rngSeed }) {
    const rng = createSeededRng(rngSeed);
    return {
      players: [...players].sort((a, b) => a.seatIndex - b.seatIndex).map((p) => ({
        seatId: p.seatId, seatIndex: p.seatIndex, displayName: p.displayName, score: 0,
      })),
      turnIndex: 0, turnNumber: 1, deck: rng.shuffle(createDeck()), discard: [],
      hand: [], offer: [], hasDrawn: false, rngState: rng.nextInt(1, 0x7fffffff),
      winnerSeatId: null, lastMove: null,
    };
  },
  validateAction(state, action, actorSeatId) {
    if (state.winnerSeatId) return { valid: false, reason: 'Ván chơi đã kết thúc.' };
    if (state.players[state.turnIndex]?.seatId !== actorSeatId) {
      return { valid: false, reason: 'Chưa tới lượt bạn.' };
    }
    if (!action || typeof action !== 'object') return { valid: false, reason: 'Hành động không hợp lệ.' };
    if (action.type === 'draw') return { valid: true };
    if (action.type === 'bank' && state.hasDrawn && state.hand.length > 0) return { valid: true };
    if (action.type === 'steal' && state.offer.length > 0 && !state.hasDrawn && state.hand.length === 0) {
      return { valid: true };
    }
    return { valid: false, reason: 'Bạn chưa thể thực hiện hành động này.' };
  },
  applyAction(state, action, actorSeatId) {
    const validation = lieuAnNhieuEngine.validateAction(state, action, actorSeatId);
    if (!validation.valid) throw new Error(validation.reason);
    if (action.type === 'bank') return bank(state, 0, null);
    if (action.type === 'steal') {
      return {
        ...state, hand: [...state.offer], offer: [], hasDrawn: false,
        lastMove: { seatId: actorSeatId, type: 'steal', card: null, points: 0 },
      };
    }

    // Drawing instead of stealing releases the offered cards into the discard pile.
    let discard = [...state.discard, ...state.offer];
    let deck = [...state.deck];
    let rngState = state.rngState;
    if (deck.length === 0) {
      if (discard.length === 0) throw new Error('Không còn bài để lật.');
      const rng = createSeededRng(rngState);
      deck = rng.shuffle(discard);
      discard = [];
      rngState = rng.nextInt(1, 0x7fffffff);
    }
    const card = deck.pop()!;
    const base = { ...state, deck, discard, rngState, offer: [] };
    if (state.hand.some((held) => held.color === card.color)) {
      return nextTurn({
        ...base, discard: [...discard, card], offer: [...state.hand],
        lastMove: { seatId: actorSeatId, type: 'bust', card, points: 0 },
      });
    }
    const drawn = { ...base, hand: [...state.hand, card], hasDrawn: true };
    if (drawn.hand.length === COLORS.length) return bank(drawn, FIVE_COLOR_BONUS, card);
    return { ...drawn, lastMove: { seatId: actorSeatId, type: 'draw', card, points: 0 } };
  },
  getPhaseStatus(state) {
    if (state.winnerSeatId) {
      const winner = state.players.find((p) => p.seatId === state.winnerSeatId);
      return {
        status: 'finished', activeSeatIds: [], winnerSeatIds: [state.winnerSeatId],
        resultSummary: `${winner?.displayName ?? 'Người chơi'} đã đạt ${TARGET_SCORE} điểm!`,
      };
    }
    const active = state.players[state.turnIndex];
    return { status: 'playing', activeSeatIds: active ? [active.seatId] : [] };
  },
};
