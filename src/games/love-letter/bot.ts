import { createSeededRng, type GameBotAdapter } from '@/core';
import {
  legalActions, playableCards,
  type CardValue, type LoveLetterAction, type LoveLetterState,
} from './engine';

function actionValue(state: LoveLetterState, action: LoveLetterAction, seatId: string): number {
  if (action.type !== 'play') return 0;
  const cards = playableCards(state);
  const played = cards[action.cardIndex]!;
  const kept = cards[1 - action.cardIndex]!;
  const target = state.players.find((p) => p.seatId === action.targetSeatId);
  const peek = state.peeks.find((p) => p.viewer === seatId && p.target === target?.seatId);
  const threat = target && target.seatId !== seatId ? target.tokens * 0.45 : 0;
  // Keeping a high card helps at the end of a round, but the effect also matters.
  let value = kept * 0.65;
  switch (played) {
    case 1: {
      if (!target) break;
      const guess = action.guess as CardValue;
      const known = [...state.faceUp, ...state.players.flatMap((p) => p.discards), ...cards.filter((c): c is CardValue => c !== null)];
      const copies: Record<CardValue, number> = { 1: 5, 2: 2, 3: 2, 4: 2, 5: 2, 6: 1, 7: 1, 8: 1 };
      const possible = copies[guess] - known.filter((c) => c === guess).length;
      value += peek ? (peek.card === guess ? 12 + threat : -5) : Math.max(0, possible) * 1.5 + threat;
      break;
    }
    case 2: value += target ? 1.8 + threat : 0; break;
    case 3: value += target ? (peek ? (kept > peek.card ? 7 + threat : kept < peek.card ? -8 : 0) : (kept - 4.5) * 1.4 + threat) : 0; break;
    case 4: value += 4; break;
    case 5:
      if (target?.seatId === seatId) value += kept <= 2 ? 3 : -2;
      else if (target) value += peek?.card === 8 ? 15 + threat : 1.5 + threat;
      break;
    case 6:
      if (target) value += peek ? (peek.card - kept) * 1.5 + threat : (4.5 - kept) * 1.3 + threat;
      break;
    case 7: value += 0.5; break;
    case 8: value -= 100; break;
  }
  return value;
}

export const loveLetterBot: GameBotAdapter<LoveLetterState, LoveLetterAction> = {
  async chooseAction({ state, botSeatId, difficulty, rngSeed, signal }) {
    if (signal.aborted) return null;
    const actions = legalActions(state, botSeatId);
    if (!actions.length) return null;
    const rng = createSeededRng(rngSeed);
    if (actions[0].type === 'next_round' || actions[0].type === 'ack_resolution') return actions[0];
    if (difficulty === 'easy') {
      const indexes = [...new Set(actions.flatMap((a) => a.type === 'play' ? [a.cardIndex] : []))];
      const index = rng.pick(indexes);
      return rng.pick(actions.filter((a) => a.type === 'play' && a.cardIndex === index));
    }
    const scored = actions.map((action) => ({ action, score: actionValue(state, action, botSeatId) }));
    const best = Math.max(...scored.map((entry) => entry.score));
    return rng.pick(scored.filter((entry) => entry.score === best)).action;
  },
};
