import { createSeededRng, type GameBotAdapter } from '@/core';
import {
  sandboxEngine,
  type SandboxAction,
  type SandboxState,
} from './engine';

const CANDIDATE_ACTIONS: readonly SandboxAction[] = [
  { type: 'roll' },
  { type: 'use_bonus' },
];

export const sandboxBot: GameBotAdapter<SandboxState, SandboxAction> = {
  async chooseAction({ state, botSeatId, difficulty, rngSeed, signal }) {
    if (signal.aborted) {
      return null;
    }

    const legalActions = CANDIDATE_ACTIONS.filter(
      (action) => sandboxEngine.validateAction(state, action, botSeatId).valid
    );
    if (legalActions.length === 0) {
      return null;
    }

    if (difficulty === 'normal') {
      const botPlayer = state.players.find((player) => player.seatId === botSeatId);
      const canFinishWithBonus =
        botPlayer !== undefined &&
        botPlayer.bonusAvailable === true &&
        botPlayer.score + 2 >= state.targetScore &&
        legalActions.some((action) => action.type === 'use_bonus');

      if (signal.aborted) {
        return null;
      }

      if (canFinishWithBonus) {
        return { type: 'use_bonus' };
      }

      const rollAction = legalActions.find((action) => action.type === 'roll');
      if (rollAction) {
        return rollAction;
      }
    }

    const rng = createSeededRng(rngSeed);
    const chosen = rng.pick(legalActions);
    return signal.aborted ? null : chosen;
  },
};
