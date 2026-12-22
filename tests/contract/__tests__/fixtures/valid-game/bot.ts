import { createSeededRng } from '@/core';
import type { GameBotAdapter } from '@/core';
import type { ValidGameAction, ValidGameState } from './engine';

export const validGameBot: GameBotAdapter<ValidGameState, ValidGameAction> = {
  async chooseAction({ state, botSeatId, difficulty, rngSeed, signal }) {
    if (signal.aborted) {
      return null;
    }
    const rng = createSeededRng(rngSeed);
    if (difficulty === 'normal') {
      const current = state.scores[botSeatId] ?? 0;
      const amount: 1 | 2 = current + 1 >= state.targetScore ? 1 : 2;
      return { type: 'ADD_SCORE', amount };
    }
    const amount = rng.pick<1 | 2>([1, 2]);
    return { type: 'ADD_SCORE', amount };
  },
};
