import { createSeededRng, type BotDifficulty, type GameBotAdapter } from '@/core';
import {
  evaluateFiveCardHand,
  getRaiseBounds,
  type Card,
  type DrawAction,
  type DrawState,
} from './engine';

function estimateHandStrength(cards: readonly Card[]): number {
  const evaluated = evaluateFiveCardHand(cards);
  if (!evaluated) return 0.2;

  const categoryBase: Record<number, number> = {
    0: 0.2,
    1: 0.44,
    2: 0.64,
    3: 0.77,
    4: 0.84,
    5: 0.89,
    6: 0.94,
    7: 0.97,
    8: 1.0,
  };

  const base = categoryBase[evaluated.category] ?? 0.2;
  const kickerBoost = ((evaluated.tiebreakers[0] ?? 7) / 14) * 0.07;
  return Math.min(1, base + kickerBoost);
}

function findFourToFlushIndices(cards: readonly Card[]): number[] | null {
  const bySuit = new Map<string, number[]>();
  cards.forEach((c, idx) => {
    const list = bySuit.get(c.suit) ?? [];
    list.push(idx);
    bySuit.set(c.suit, list);
  });
  for (const indices of bySuit.values()) {
    if (indices.length === 4) {
      const keepSet = new Set(indices);
      return cards.map((_, idx) => idx).filter((idx) => !keepSet.has(idx));
    }
  }
  return null;
}

function findFourToStraightIndices(cards: readonly Card[]): number[] | null {
  for (let dropIdx = 0; dropIdx < cards.length; dropIdx += 1) {
    const four = cards.filter((_, idx) => idx !== dropIdx);
    const uniqueRanks = Array.from(new Set(four.map((c) => c.rank))).sort((a, b) => a - b);
    if (uniqueRanks.length === 4 && uniqueRanks[3] - uniqueRanks[0] <= 4) {
      return [dropIdx];
    }
  }
  return null;
}

export function chooseDrawIndices(
  cards: readonly Card[],
  difficulty: BotDifficulty,
  rng: ReturnType<typeof createSeededRng>
): number[] {
  if (cards.length !== 5) return [];

  const evaluated = evaluateFiveCardHand(cards);
  if (!evaluated) return [];

  // Straight or better: stand pat
  if (evaluated.category >= 4) {
    return [];
  }

  const rankCounts = new Map<number, number[]>();
  cards.forEach((c, idx) => {
    const list = rankCounts.get(c.rank) ?? [];
    list.push(idx);
    rankCounts.set(c.rank, list);
  });

  // Keep trips, two pair, or one pair; discard kickers
  if (evaluated.category >= 1) {
    const keepSet = new Set<number>();
    for (const indices of rankCounts.values()) {
      if (indices.length >= 2) {
        for (const idx of indices) keepSet.add(idx);
      }
    }
    return cards.map((_, idx) => idx).filter((idx) => !keepSet.has(idx));
  }

  // High card: check for 4-to-flush or 4-to-straight on normal difficulty
  if (difficulty === 'normal') {
    const flushDiscard = findFourToFlushIndices(cards);
    if (flushDiscard) return flushDiscard;

    const straightDiscard = findFourToStraightIndices(cards);
    if (straightDiscard) return straightDiscard;
  }

  // Otherwise keep top 1-2 high cards (J or better), discard the rest
  const sortedByRank = cards
    .map((c, idx) => ({ rank: c.rank, idx }))
    .sort((a, b) => b.rank - a.rank);

  const keepCount =
    difficulty === 'easy'
      ? rng.next() < 0.5
        ? 2
        : 1
      : sortedByRank[1].rank >= 12
        ? 2
        : 1;

  const keepSet = new Set(sortedByRank.slice(0, keepCount).map((item) => item.idx));
  return cards.map((_, idx) => idx).filter((idx) => !keepSet.has(idx));
}

function pickRaiseAmount(
  minTotalBet: number,
  maxTotalBet: number,
  desiredTotal: number
): number {
  return Math.max(minTotalBet, Math.min(maxTotalBet, Math.round(desiredTotal)));
}

export const fiveCardDrawBot: GameBotAdapter<DrawState, DrawAction> = {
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

    if (state.stage === 'drawing') {
      const discardIndices = chooseDrawIndices(currentPlayer.holeCards, difficulty, rng);
      return { type: 'draw', discardIndices };
    }

    // Betting stage
    const toCall = Math.max(0, state.currentBet - currentPlayer.betThisStreet);
    const canCheck = toCall === 0;
    const raiseBounds = getRaiseBounds(state, botSeatId);
    const strength = estimateHandStrength(currentPlayer.holeCards);
    const roll = rng.next();

    if (difficulty === 'easy') {
      if (canCheck) {
        if (raiseBounds && strength > 0.68 && roll < 0.45) {
          const target = pickRaiseAmount(
            raiseBounds.minTotalBet,
            raiseBounds.maxTotalBet,
            state.currentBet + state.minBet
          );
          return { type: 'raise', amount: target };
        }
        return { type: 'check' };
      }

      if (toCall > currentPlayer.chips * 0.55 && strength < 0.52) {
        return { type: 'fold' };
      }
      if (strength < 0.3 && toCall > state.minBet && roll < 0.75) {
        return { type: 'fold' };
      }
      if (raiseBounds && strength > 0.82 && roll < 0.35) {
        return { type: 'raise', amount: raiseBounds.minTotalBet };
      }
      return { type: 'call' };
    }

    // Normal difficulty
    const potOdds = toCall > 0 ? toCall / Math.max(1, state.pot + toCall) : 0;

    if (canCheck) {
      if (raiseBounds && (strength > 0.62 || (strength > 0.42 && roll < 0.18))) {
        const desired =
          strength > 0.82
            ? state.currentBet + Math.max(state.minBet, Math.floor(state.pot * 0.66))
            : state.currentBet + Math.max(state.minBet, Math.floor(state.pot * 0.45));
        const amount = pickRaiseAmount(
          raiseBounds.minTotalBet,
          raiseBounds.maxTotalBet,
          desired
        );
        return { type: 'raise', amount };
      }
      return { type: 'check' };
    }

    if (strength > 0.84 && raiseBounds && roll < 0.65) {
      const desired = state.currentBet + Math.max(state.minBet, Math.floor(state.pot * 0.75));
      const amount = pickRaiseAmount(
        raiseBounds.minTotalBet,
        raiseBounds.maxTotalBet,
        desired
      );
      return { type: 'raise', amount };
    }

    if (strength + 0.12 >= potOdds || toCall <= state.ante) {
      if (
        raiseBounds &&
        state.street === 'bet_2' &&
        strength > 0.72 &&
        roll < 0.3
      ) {
        return { type: 'raise', amount: raiseBounds.minTotalBet };
      }
      return { type: 'call' };
    }

    if (roll < 0.08 && toCall <= Math.floor(currentPlayer.chips * 0.2)) {
      return { type: 'call' };
    }

    return { type: 'fold' };
  },
};
