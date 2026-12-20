import type { GameEngine, GamePlayer } from '@/core';
import type { NoBotConfig } from './manifest';

export interface NoBotState {
  turn: number;
  maxTurns: number;
  seatIds: string[];
}

export interface NoBotAction {
  type: 'NEXT';
}

export const noBotEngine: GameEngine<NoBotState, NoBotAction, NoBotConfig> = {
  createInitialState({
    players,
    config,
  }: {
    players: GamePlayer[];
    config: NoBotConfig;
    rngSeed: number;
  }): NoBotState {
    return {
      turn: 0,
      maxTurns: config.maxTurns,
      seatIds: players.map((p) => p.seatId),
    };
  },

  validateAction(state, action, actorSeatId) {
    if (state.turn >= state.maxTurns) {
      return { valid: false, reason: 'Đã kết thúc' };
    }
    const active = state.seatIds[state.turn % state.seatIds.length];
    if (actorSeatId !== active) {
      return { valid: false, reason: 'Sai lượt' };
    }
    if (action.type !== 'NEXT') {
      return { valid: false, reason: 'Sai hành động' };
    }
    return { valid: true };
  },

  applyAction(state) {
    return {
      ...state,
      turn: state.turn + 1,
    };
  },

  getPhaseStatus(state) {
    if (state.turn >= state.maxTurns) {
      return {
        status: 'finished',
        activeSeatIds: [],
        winnerSeatIds: [state.seatIds[0]],
      };
    }
    return {
      status: 'playing',
      activeSeatIds: [state.seatIds[state.turn % state.seatIds.length]],
    };
  },
};
