import { createSeededRng } from '@/core';
import type { GameEngine, GamePhaseStatus, GamePlayer } from '@/core';
import type { ValidGameConfig } from './manifest';

export interface ValidGameState {
  scores: Record<string, number>;
  seatOrder: string[];
  turnIndex: number;
  targetScore: number;
  startingBonusSeat: string;
  winnerSeatId: string | null;
}

export interface ValidGameAction {
  type: 'ADD_SCORE';
  amount: 1 | 2;
}

export const validGameEngine: GameEngine<ValidGameState, ValidGameAction, ValidGameConfig> = {
  createInitialState({
    players,
    config,
    rngSeed,
  }: {
    players: GamePlayer[];
    config: ValidGameConfig;
    rngSeed: number;
  }): ValidGameState {
    const rng = createSeededRng(rngSeed);
    const seatOrder = players.map((p) => p.seatId);
    const scores: Record<string, number> = {};
    for (const seatId of seatOrder) {
      scores[seatId] = 0;
    }
    const startingBonusSeat = rng.pick(seatOrder);
    scores[startingBonusSeat] = 1;
    return {
      scores,
      seatOrder,
      turnIndex: 0,
      targetScore: config.targetScore,
      startingBonusSeat,
      winnerSeatId: null,
    };
  },

  validateAction(state, action, actorSeatId) {
    if (state.winnerSeatId !== null) {
      return { valid: false, reason: 'Ván đấu đã kết thúc' };
    }
    const activeSeat = state.seatOrder[state.turnIndex];
    if (actorSeatId !== activeSeat) {
      return { valid: false, reason: 'Chưa tới lượt của bạn' };
    }
    if (action.type !== 'ADD_SCORE' || (action.amount !== 1 && action.amount !== 2)) {
      return { valid: false, reason: 'Nước đi không hợp lệ' };
    }
    return { valid: true };
  },

  applyAction(state, action, actorSeatId) {
    const nextScore = (state.scores[actorSeatId] ?? 0) + action.amount;
    const scores = { ...state.scores, [actorSeatId]: nextScore };
    const won = nextScore >= state.targetScore;
    return {
      ...state,
      scores,
      turnIndex: won ? state.turnIndex : (state.turnIndex + 1) % state.seatOrder.length,
      winnerSeatId: won ? actorSeatId : null,
    };
  },

  getPhaseStatus(state): GamePhaseStatus {
    if (state.winnerSeatId !== null) {
      return {
        status: 'finished',
        activeSeatIds: [],
        winnerSeatIds: [state.winnerSeatId],
        resultSummary: `${state.winnerSeatId} thắng`,
      };
    }
    return {
      status: 'playing',
      activeSeatIds: [state.seatOrder[state.turnIndex]],
    };
  },

  getPlayerView(state, viewerSeatId) {
    return {
      ...state,
      scores: { ...state.scores },
      seatOrder: [...state.seatOrder],
      startingBonusSeat: state.startingBonusSeat === viewerSeatId ? viewerSeatId : 'hidden',
    };
  },
};
