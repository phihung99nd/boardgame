import { createSeededRng, type GameBotAdapter } from '@/core';
import {
  FIVE_COLOR_BONUS, TARGET_SCORE, handPoints, lieuAnNhieuEngine,
  type LieuAnNhieuAction, type LieuAnNhieuState,
} from './engine';

export const lieuAnNhieuBot: GameBotAdapter<LieuAnNhieuState, LieuAnNhieuAction> = {
  async chooseAction({ state, botSeatId, difficulty, rngSeed, signal }) {
    if (signal.aborted || !lieuAnNhieuEngine.validateAction(state, { type: 'draw' }, botSeatId).valid) {
      return null;
    }
    if (lieuAnNhieuEngine.validateAction(state, { type: 'steal' }, botSeatId).valid) {
      return { type: 'steal' };
    }
    if (!lieuAnNhieuEngine.validateAction(state, { type: 'bank' }, botSeatId).valid) {
      return { type: 'draw' };
    }

    const points = handPoints(state.hand);
    const score = state.players[state.turnIndex].score;
    if (score + points >= TARGET_SCORE) return { type: 'bank' };

    if (difficulty === 'easy') {
      const rng = createSeededRng(rngSeed);
      return { type: points >= 10 || rng.next() < 0.35 ? 'bank' : 'draw' };
    }

    // Compare banking now with drawing once and banking on a safe draw.
    // Count remaining cards without looking at their order.
    const remaining = state.deck.length ? state.deck : state.discard;
    const colors = new Set(state.hand.map((card) => card.color));
    const expected = remaining.reduce((sum, card) => {
      if (colors.has(card.color)) return sum;
      const bonus = colors.size === 4 ? FIVE_COLOR_BONUS : 0;
      return sum + points + card.value + bonus;
    }, 0) / Math.max(1, remaining.length);
    return { type: expected > points ? 'draw' : 'bank' };
  },
};
