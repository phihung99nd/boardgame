import {
  createSeededRng,
  type GameEngine,
  type GamePhaseStatus,
  type GamePlayer,
} from '@/core';
import type { SandboxConfig } from './manifest';

export type SandboxAction =
  | { type: 'roll' }
  | { type: 'use_bonus' };

export interface SandboxPlayerState {
  seatId: string;
  seatIndex: number;
  displayName: string;
  score: number;
  /** null khi bị ẩn khỏi góc nhìn người chơi khác qua getPlayerView */
  bonusAvailable: boolean | null;
}

export interface SandboxLastMove {
  seatId: string;
  actionType: SandboxAction['type'] | null;
  points: number;
}

export interface SandboxState {
  targetScore: number;
  round: number;
  turnIndex: number;
  turnOrder: string[];
  players: SandboxPlayerState[];
  rngState: number;
  winnerSeatId: string | null;
  lastMove: SandboxLastMove | null;
}

const DEFAULT_TARGET_SCORE = 10;
const BONUS_POINTS = 2;

function resolveTargetScore(config: SandboxConfig | undefined): number {
  if (
    config &&
    typeof config.targetScore === 'number' &&
    Number.isFinite(config.targetScore) &&
    config.targetScore >= 3
  ) {
    return Math.floor(config.targetScore);
  }
  return DEFAULT_TARGET_SCORE;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sortPlayersBySeat(players: readonly GamePlayer[]): GamePlayer[] {
  return [...players].sort((a, b) => a.seatIndex - b.seatIndex);
}

export const sandboxEngine: GameEngine<SandboxState, SandboxAction, SandboxConfig> = {
  createInitialState({ players, config, rngSeed }) {
    const orderedPlayers = sortPlayersBySeat(players);
    const seedRng = createSeededRng(rngSeed);
    const initialRngState = seedRng.nextInt(1, 0x7fffffff);

    return {
      targetScore: resolveTargetScore(config),
      round: 1,
      turnIndex: 0,
      turnOrder: orderedPlayers.map((player) => player.seatId),
      players: orderedPlayers.map((player) => ({
        seatId: player.seatId,
        seatIndex: player.seatIndex,
        displayName: player.displayName,
        score: 0,
        bonusAvailable: true,
      })),
      rngState: initialRngState,
      winnerSeatId: null,
      lastMove: null,
    };
  },

  validateAction(state, action, actorSeatId) {
    if (state.winnerSeatId !== null) {
      return { valid: false, reason: 'Ván đấu đã kết thúc' };
    }

    const activeSeatId = state.turnOrder[state.turnIndex];
    if (!activeSeatId || activeSeatId !== actorSeatId) {
      return { valid: false, reason: 'Chưa tới lượt của bạn' };
    }

    const actor = state.players.find((player) => player.seatId === actorSeatId);
    if (!actor) {
      return { valid: false, reason: 'Người chơi không tồn tại trong ván' };
    }

    if (!isPlainObject(action) || typeof action.type !== 'string') {
      return { valid: false, reason: 'Hành động không hợp lệ' };
    }

    if (action.type === 'roll') {
      return { valid: true };
    }

    if (action.type === 'use_bonus') {
      if (actor.bonusAvailable !== true) {
        return { valid: false, reason: 'Bạn đã dùng lá thưởng bí mật rồi' };
      }
      return { valid: true };
    }

    return { valid: false, reason: 'Hành động không được hỗ trợ' };
  },

  applyAction(state, action, actorSeatId) {
    const validation = sandboxEngine.validateAction(state, action, actorSeatId);
    if (!validation.valid) {
      throw new Error(validation.reason);
    }

    let gainedPoints: number;
    let nextRngState = state.rngState;
    let usedBonus = false;

    if (action.type === 'roll') {
      const rng = createSeededRng(state.rngState);
      gainedPoints = rng.nextInt(1, 3);
      nextRngState = rng.nextInt(1, 0x7fffffff);
    } else {
      gainedPoints = BONUS_POINTS;
      usedBonus = true;
    }

    let nextWinnerSeatId: string | null = null;
    const nextPlayers = state.players.map((player) => {
      if (player.seatId !== actorSeatId) {
        return { ...player };
      }
      const nextScore = player.score + gainedPoints;
      if (nextScore >= state.targetScore) {
        nextWinnerSeatId = actorSeatId;
      }
      return {
        ...player,
        score: nextScore,
        bonusAvailable: usedBonus ? false : player.bonusAvailable,
      };
    });

    const isFinished = nextWinnerSeatId !== null;
    const rawNextTurnIndex = state.turnOrder.length > 0
      ? (state.turnIndex + 1) % state.turnOrder.length
      : 0;
    const nextTurnIndex = isFinished ? state.turnIndex : rawNextTurnIndex;
    const nextRound =
      !isFinished && rawNextTurnIndex === 0 ? state.round + 1 : state.round;

    return {
      targetScore: state.targetScore,
      round: nextRound,
      turnIndex: nextTurnIndex,
      turnOrder: [...state.turnOrder],
      players: nextPlayers,
      rngState: nextRngState,
      winnerSeatId: nextWinnerSeatId,
      lastMove: {
        seatId: actorSeatId,
        actionType: action.type,
        points: gainedPoints,
      },
    };
  },

  getPhaseStatus(state): GamePhaseStatus {
    if (state.winnerSeatId !== null) {
      const winner = state.players.find((p) => p.seatId === state.winnerSeatId);
      return {
        status: 'finished',
        activeSeatIds: [],
        winnerSeatIds: [state.winnerSeatId],
        resultSummary: winner
          ? `${winner.displayName} đã chạm mốc ${state.targetScore} điểm!`
          : `Đã tìm thấy người chiến thắng!`,
      };
    }

    const activeSeatId = state.turnOrder[state.turnIndex];
    return {
      status: 'playing',
      activeSeatIds: activeSeatId ? [activeSeatId] : [],
    };
  },

  getPlayerView(state, viewerSeatId) {
    return {
      targetScore: state.targetScore,
      round: state.round,
      turnIndex: state.turnIndex,
      turnOrder: [...state.turnOrder],
      players: state.players.map((player) => ({
        ...player,
        bonusAvailable: player.seatId === viewerSeatId ? player.bonusAvailable : null,
      })),
      rngState: 0,
      winnerSeatId: state.winnerSeatId,
      lastMove: state.lastMove
        ? {
            seatId: state.lastMove.seatId,
            actionType:
              state.lastMove.seatId === viewerSeatId ? state.lastMove.actionType : null,
            points: state.lastMove.points,
          }
        : null,
    };
  },
};
