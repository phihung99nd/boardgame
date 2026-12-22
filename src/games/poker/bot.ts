import { createSeededRng, type GameBotAdapter } from '@/core';
import {
  evaluateBestHand,
  getRaiseBounds,
  type Card,
  type PokerAction,
  type PokerState,
} from './engine';

function estimatePreflopStrength(holeCards: readonly Card[]): number {
  if (holeCards.length < 2) return 0.2;
  const [a, b] = holeCards;
  const hi = Math.max(a.rank, b.rank);
  const lo = Math.min(a.rank, b.rank);
  const isPair = a.rank === b.rank;
  const isSuited = a.suit === b.suit;
  const gap = hi - lo;

  let score = (hi + lo) / 28; // 0.14 .. 1.0
  if (isPair) {
    score += 0.35 + (hi / 14) * 0.25;
  }
  if (isSuited) {
    score += 0.08;
  }
  if (!isPair && gap <= 2) {
    score += 0.06;
  }
  if (hi >= 12 && lo >= 10) {
    score += 0.12;
  }
  return Math.min(1, Math.max(0, score));
}

function hasDrawPotential(cards: readonly Card[]): number {
  if (cards.length < 4 || cards.length >= 7) return 0;

  const suitCounts = new Map<string, number>();
  for (const c of cards) {
    suitCounts.set(c.suit, (suitCounts.get(c.suit) ?? 0) + 1);
  }
  const hasFlushDraw = Array.from(suitCounts.values()).some((cnt) => cnt === 4);

  const uniqueRanks = Array.from(new Set(cards.map((c) => c.rank))).sort((x, y) => x - y);
  let hasStraightDraw = false;
  for (let i = 0; i <= uniqueRanks.length - 4; i += 1) {
    if (uniqueRanks[i + 3] - uniqueRanks[i] <= 4) {
      hasStraightDraw = true;
      break;
    }
  }

  let bonus = 0;
  if (hasFlushDraw) bonus += 0.18;
  if (hasStraightDraw) bonus += 0.12;
  return bonus;
}

function estimateHandStrength(state: PokerState, holeCards: readonly Card[]): number {
  if (state.communityCards.length === 0) {
    return estimatePreflopStrength(holeCards);
  }
  const allCards = [...holeCards, ...state.communityCards];
  const evaluated = evaluateBestHand(allCards);
  if (!evaluated) {
    return estimatePreflopStrength(holeCards);
  }

  // Category 0..8 -> base strength
  const categoryBase: Record<number, number> = {
    0: 0.22,
    1: 0.45,
    2: 0.64,
    3: 0.76,
    4: 0.83,
    5: 0.88,
    6: 0.93,
    7: 0.97,
    8: 1.0,
  };
  const base = categoryBase[evaluated.category] ?? 0.25;
  const kickerBoost = ((evaluated.tiebreakers[0] ?? 7) / 14) * 0.08;
  const drawBonus = hasDrawPotential(allCards);

  return Math.min(1, base + kickerBoost + drawBonus);
}

function pickRaiseAmount(
  minTotalBet: number,
  maxTotalBet: number,
  desiredTotal: number
): number {
  return Math.max(minTotalBet, Math.min(maxTotalBet, Math.round(desiredTotal)));
}

export const pokerBot: GameBotAdapter<PokerState, PokerAction> = {
  async chooseAction({ state, botSeatId, difficulty, rngSeed, signal }) {
    if (signal.aborted) {
      return null;
    }

    if (state.stage === 'match_over') {
      return null;
    }

    if (state.stage === 'hand_over') {
      return { type: 'next_hand' };
    }

    const currentPlayer = state.players[state.turnIndex];
    if (!currentPlayer || currentPlayer.seatId !== botSeatId) {
      return null;
    }

    const rng = createSeededRng(rngSeed + state.handNumber * 31 + state.pot);
    const toCall = Math.max(0, state.currentBet - currentPlayer.betThisStreet);
    const canCheck = toCall === 0;
    const raiseBounds = getRaiseBounds(state, botSeatId);
    const strength = estimateHandStrength(state, currentPlayer.holeCards);

    if (difficulty === 'easy') {
      const roll = rng.next();
      if (canCheck) {
        if (raiseBounds && strength > 0.68 && roll < 0.45) {
          const target = pickRaiseAmount(
            raiseBounds.minTotalBet,
            raiseBounds.maxTotalBet,
            state.currentBet + state.bigBlind * 2
          );
          return { type: 'raise', amount: target };
        }
        return { type: 'check' };
      }

      // Facing a bet
      if (toCall > currentPlayer.chips * 0.55 && strength < 0.52) {
        return { type: 'fold' };
      }
      if (strength < 0.3 && toCall > state.bigBlind * 2 && roll < 0.75) {
        return { type: 'fold' };
      }
      if (raiseBounds && strength > 0.8 && roll < 0.35) {
        return { type: 'raise', amount: raiseBounds.minTotalBet };
      }
      return { type: 'call' };
    }

    // Normal difficulty: pot-odds + hand-strength + controlled aggression
    const potOdds = toCall > 0 ? toCall / Math.max(1, state.pot + toCall) : 0;
    const roll = rng.next();

    if (canCheck) {
      if (raiseBounds && (strength > 0.62 || (strength > 0.42 && roll < 0.18))) {
        const desired =
          strength > 0.82
            ? state.currentBet + Math.max(state.bigBlind * 2, Math.floor(state.pot * 0.66))
            : state.currentBet + Math.max(state.bigBlind, Math.floor(state.pot * 0.45));
        const amount = pickRaiseAmount(
          raiseBounds.minTotalBet,
          raiseBounds.maxTotalBet,
          desired
        );
        return { type: 'raise', amount };
      }
      return { type: 'check' };
    }

    // Facing a bet on normal
    if (strength + 0.08 < potOdds && toCall > state.bigBlind) {
      return { type: 'fold' };
    }
    if (toCall > currentPlayer.chips * 0.65 && strength < 0.6) {
      return { type: 'fold' };
    }
    if (raiseBounds && strength > 0.76 && roll < 0.55) {
      const desired = state.currentBet + Math.max(state.minRaise, Math.floor(state.pot * 0.6));
      const amount = pickRaiseAmount(
        raiseBounds.minTotalBet,
        raiseBounds.maxTotalBet,
        desired
      );
      return { type: 'raise', amount };
    }

    return { type: 'call' };
  },
};
