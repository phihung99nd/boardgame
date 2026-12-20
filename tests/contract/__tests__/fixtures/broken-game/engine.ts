import type { GameEngine } from '@/core';

export interface BrokenState {
  roll: number;
  history: number[];
}

export interface BrokenAction {
  type: 'ROLL';
}

export const brokenEngine: GameEngine<BrokenState, BrokenAction, Record<string, unknown>> = {
  createInitialState() {
    return {
      roll: Math.random(),
      history: [],
    };
  },
  validateAction() {
    return { valid: true };
  },
  applyAction(state) {
    // Intentional in-place mutation violating contract
    state.history.push(1);
    return state;
  },
  getPhaseStatus() {
    return { status: 'playing', activeSeatIds: ['seat-0'] };
  },
};
