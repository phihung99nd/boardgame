import {
  createSeededRng,
  type GameEngine,
  type GamePhaseStatus,
  type GamePlayer,
} from '@/core';
import {
  DEFAULT_FIVE_CARD_DRAW_CONFIG,
  type BettingLimitMode,
  type FiveCardDrawConfig,
} from './manifest';

export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  rank: Rank;
  suit: Suit;
}

export type DrawStreet = 'bet_1' | 'draw' | 'bet_2' | 'showdown';
export type DrawStage = 'betting' | 'drawing' | 'hand_over' | 'match_over';

export interface HandEvaluation {
  category: number;
  tiebreakers: number[];
  score: number;
  nameVi: string;
  bestCards: Card[];
}

export interface DrawPlayerState {
  seatId: string;
  seatIndex: number;
  displayName: string;
  chips: number;
  holeCards: Card[];
  betThisStreet: number;
  totalContributed: number;
  folded: boolean;
  allIn: boolean;
  eliminated: boolean;
  actedThisStreet: boolean;
  drewThisHand: boolean;
  lastDrawCount?: number;
  lastActionLabel?: string;
}

export interface PotWinnerInfo {
  seatId: string;
  amount: number;
  handNameVi?: string;
}

export interface HandSummary {
  handNumber: number;
  wentToShowdown: boolean;
  winners: PotWinnerInfo[];
  message: string;
}

export interface DrawState {
  config: FiveCardDrawConfig;
  rngSeed: number;
  handNumber: number;
  stage: DrawStage;
  street: DrawStreet;
  dealerIndex: number;
  turnIndex: number;
  ante: number;
  minBet: number;
  pot: number;
  currentBet: number;
  minRaise: number;
  raisesThisStreet: number;
  deck: Card[];
  discardPile: Card[];
  players: DrawPlayerState[];
  lastHandSummary: HandSummary | null;
  winnerSeatIds: string[];
}

export type DrawAction =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  | { type: 'raise'; amount: number }
  | { type: 'draw'; discardIndices: number[] }
  | { type: 'next_hand' };

export interface RaiseBounds {
  minTotalBet: number;
  maxTotalBet: number;
  step: number;
}

const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const FIXED_LIMIT_MAX_RAISES = 4;

const HAND_CATEGORY_NAMES_VI: Record<number, string> = {
  8: 'Thùng phá sảnh',
  7: 'Tứ quý',
  6: 'Cù lũ',
  5: 'Thùng',
  4: 'Sảnh',
  3: 'Sám cô',
  2: 'Hai đôi',
  1: 'Một đôi',
  0: 'Mậu thầu',
};

export function sanitizeFiveCardDrawConfig(
  raw: Partial<FiveCardDrawConfig> | undefined
): FiveCardDrawConfig {
  const startingChips =
    typeof raw?.startingChips === 'number' &&
    Number.isFinite(raw.startingChips) &&
    raw.startingChips >= 100 &&
    raw.startingChips <= 100_000
      ? Math.floor(raw.startingChips)
      : DEFAULT_FIVE_CARD_DRAW_CONFIG.startingChips;

  const ante =
    typeof raw?.ante === 'number' &&
    Number.isFinite(raw.ante) &&
    raw.ante >= 5 &&
    raw.ante <= Math.max(5, Math.floor(startingChips / 10))
      ? Math.floor(raw.ante)
      : DEFAULT_FIVE_CARD_DRAW_CONFIG.ante;

  const bettingLimit: BettingLimitMode =
    raw?.bettingLimit === 'no-limit' ||
    raw?.bettingLimit === 'pot-limit' ||
    raw?.bettingLimit === 'fixed-limit'
      ? raw.bettingLimit
      : DEFAULT_FIVE_CARD_DRAW_CONFIG.bettingLimit;

  const anteEscalation = Boolean(
    raw?.anteEscalation ?? DEFAULT_FIVE_CARD_DRAW_CONFIG.anteEscalation
  );

  return {
    startingChips,
    ante,
    bettingLimit,
    anteEscalation,
  };
}

export function formatRank(rank: Rank): string {
  switch (rank) {
    case 14:
      return 'A';
    case 13:
      return 'K';
    case 12:
      return 'Q';
    case 11:
      return 'J';
    default:
      return String(rank);
  }
}

export function formatSuitSymbol(suit: Suit): string {
  switch (suit) {
    case 'S':
      return '♠';
    case 'H':
      return '♥';
    case 'D':
      return '♦';
    case 'C':
      return '♣';
  }
}

function createShuffledDeck(seed: number): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }
  return createSeededRng(seed).shuffle(deck);
}

function encodeHandScore(category: number, tiebreakers: number[]): number {
  let score = category;
  for (let i = 0; i < 5; i += 1) {
    score = score * 15 + (tiebreakers[i] ?? 0);
  }
  return score;
}

export function evaluateFiveCardHand(cards: readonly Card[]): HandEvaluation | null {
  if (cards.length !== 5) {
    return null;
  }

  const sorted = [...cards].sort((a, b) => b.rank - a.rank);
  const ranks = sorted.map((c) => c.rank);
  const isFlush = sorted.every((c) => c.suit === sorted[0].suit);

  let straightHigh = 0;
  const uniqueRanks = Array.from(new Set(ranks));
  if (uniqueRanks.length === 5) {
    if (uniqueRanks[0] - uniqueRanks[4] === 4) {
      straightHigh = uniqueRanks[0];
    } else if (
      uniqueRanks[0] === 14 &&
      uniqueRanks[1] === 5 &&
      uniqueRanks[2] === 4 &&
      uniqueRanks[3] === 3 &&
      uniqueRanks[4] === 2
    ) {
      // Wheel straight A-2-3-4-5
      straightHigh = 5;
    }
  }

  const countMap = new Map<Rank, number>();
  for (const r of ranks) {
    countMap.set(r, (countMap.get(r) ?? 0) + 1);
  }

  const groups = Array.from(countMap.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  let category = 0;
  let tiebreakers: number[] = [];

  if (isFlush && straightHigh > 0) {
    category = 8;
    tiebreakers = [straightHigh];
  } else if (groups[0][1] === 4) {
    category = 7;
    tiebreakers = [groups[0][0], groups[1][0]];
  } else if (groups[0][1] === 3 && groups[1][1] === 2) {
    category = 6;
    tiebreakers = [groups[0][0], groups[1][0]];
  } else if (isFlush) {
    category = 5;
    tiebreakers = ranks;
  } else if (straightHigh > 0) {
    category = 4;
    tiebreakers = [straightHigh];
  } else if (groups[0][1] === 3) {
    category = 3;
    tiebreakers = [groups[0][0], groups[1][0], groups[2][0]];
  } else if (groups[0][1] === 2 && groups[1][1] === 2) {
    category = 2;
    const highPair = Math.max(groups[0][0], groups[1][0]);
    const lowPair = Math.min(groups[0][0], groups[1][0]);
    tiebreakers = [highPair, lowPair, groups[2][0]];
  } else if (groups[0][1] === 2) {
    category = 1;
    tiebreakers = [groups[0][0], groups[1][0], groups[2][0], groups[3][0]];
  } else {
    category = 0;
    tiebreakers = ranks;
  }

  const nameVi =
    category === 8 && straightHigh === 14
      ? 'Sảnh chúa'
      : HAND_CATEGORY_NAMES_VI[category];

  return {
    category,
    tiebreakers,
    score: encodeHandScore(category, tiebreakers),
    nameVi,
    bestCards: sorted,
  };
}

function findNextIndex(
  players: readonly DrawPlayerState[],
  fromIndex: number,
  predicate: (p: DrawPlayerState, index: number) => boolean
): number {
  const n = players.length;
  for (let offset = 1; offset <= n; offset += 1) {
    const idx = (fromIndex + offset) % n;
    if (predicate(players[idx], idx)) {
      return idx;
    }
  }
  return -1;
}

function countNonFolded(players: readonly DrawPlayerState[]): number {
  return players.filter((p) => !p.eliminated && !p.folded).length;
}

function countAbleToBet(players: readonly DrawPlayerState[]): number {
  return players.filter((p) => !p.eliminated && !p.folded && !p.allIn).length;
}

export function getRaiseBounds(state: DrawState, actorSeatId: string): RaiseBounds | null {
  if (state.stage !== 'betting') return null;

  const actor = state.players.find((p) => p.seatId === actorSeatId);
  if (!actor || actor.eliminated || actor.folded || actor.allIn || actor.chips <= 0) {
    return null;
  }

  const maxTotalBet = actor.betThisStreet + actor.chips;
  if (maxTotalBet <= state.currentBet) {
    return null;
  }

  if (state.config.bettingLimit === 'fixed-limit') {
    if (state.raisesThisStreet >= FIXED_LIMIT_MAX_RAISES) {
      return null;
    }
    const increment = state.street === 'bet_2' ? state.minBet * 2 : state.minBet;
    const fixedTarget = Math.min(maxTotalBet, state.currentBet + increment);
    if (fixedTarget <= state.currentBet) {
      return null;
    }
    return {
      minTotalBet: fixedTarget,
      maxTotalBet: fixedTarget,
      step: increment,
    };
  }

  const minRaiseDelta = state.currentBet === 0 ? state.minBet : Math.max(state.minRaise, state.minBet);
  let minTotalBet = Math.min(maxTotalBet, state.currentBet + minRaiseDelta);

  let effectiveMaxTotal = maxTotalBet;
  if (state.config.bettingLimit === 'pot-limit') {
    const toCall = Math.max(0, state.currentBet - actor.betThisStreet);
    const potAfterCall = state.pot + toCall;
    const potLimitTotal = state.currentBet + Math.max(state.minBet, potAfterCall);
    effectiveMaxTotal = Math.min(maxTotalBet, potLimitTotal);
    minTotalBet = Math.min(minTotalBet, effectiveMaxTotal);
  }

  if (effectiveMaxTotal <= state.currentBet) {
    return null;
  }

  return {
    minTotalBet,
    maxTotalBet: effectiveMaxTotal,
    step: Math.max(1, Math.min(state.ante, effectiveMaxTotal - minTotalBet || 1)),
  };
}

function finalizeHandAndCheckMatch(
  state: DrawState,
  players: DrawPlayerState[],
  summary: HandSummary
): DrawState {
  const updatedPlayers = players.map((p) => {
    const isEliminated = p.chips <= 0;
    return {
      ...p,
      eliminated: isEliminated,
      betThisStreet: 0,
      lastActionLabel: isEliminated ? 'Hết chip' : p.lastActionLabel,
    };
  });

  const survivors = updatedPlayers.filter((p) => !p.eliminated);
  if (survivors.length <= 1) {
    return {
      ...state,
      stage: 'match_over',
      street: 'showdown',
      pot: 0,
      currentBet: 0,
      players: updatedPlayers,
      lastHandSummary: summary,
      winnerSeatIds: survivors.map((s) => s.seatId),
    };
  }

  return {
    ...state,
    stage: 'hand_over',
    street: 'showdown',
    pot: 0,
    currentBet: 0,
    players: updatedPlayers,
    lastHandSummary: summary,
    winnerSeatIds: [],
  };
}

function resolveFoldWin(state: DrawState): DrawState {
  const players = state.players.map((p) => ({ ...p }));
  const winner = players.find((p) => !p.eliminated && !p.folded);
  if (!winner) {
    return finalizeHandAndCheckMatch(state, players, {
      handNumber: state.handNumber,
      wentToShowdown: false,
      winners: [],
      message: 'Ván bài kết thúc.',
    });
  }

  winner.chips += state.pot;
  const summary: HandSummary = {
    handNumber: state.handNumber,
    wentToShowdown: false,
    winners: [{ seatId: winner.seatId, amount: state.pot }],
    message: `${winner.displayName} thắng ${state.pot} chip (đối thủ bỏ bài).`,
  };

  return finalizeHandAndCheckMatch(state, players, summary);
}

function resolveShowdown(state: DrawState): DrawState {
  const players = state.players.map((p) => ({ ...p }));
  const activeContenders = players.filter((p) => !p.eliminated && !p.folded);

  const evaluations = new Map<string, HandEvaluation>();
  for (const p of activeContenders) {
    const evalResult = evaluateFiveCardHand(p.holeCards);
    if (evalResult) {
      evaluations.set(p.seatId, evalResult);
      p.lastActionLabel = evalResult.nameVi;
    }
  }

  const levels = Array.from(
    new Set(players.filter((p) => p.totalContributed > 0).map((p) => p.totalContributed))
  ).sort((a, b) => a - b);

  const winningsBySeat = new Map<string, number>();
  let prevLevel = 0;

  for (const level of levels) {
    const slice = level - prevLevel;
    prevLevel = level;
    if (slice <= 0) continue;

    let potSegment = 0;
    for (const p of players) {
      if (p.totalContributed >= level) {
        potSegment += slice;
      } else if (p.totalContributed > level - slice) {
        potSegment += p.totalContributed - (level - slice);
      }
    }

    if (potSegment <= 0) continue;

    const eligible = activeContenders.filter((p) => p.totalContributed >= level);
    if (eligible.length === 0) continue;

    let bestScore = -1;
    let potWinners: DrawPlayerState[] = [];
    for (const contender of eligible) {
      const score = evaluations.get(contender.seatId)?.score ?? -1;
      if (score > bestScore) {
        bestScore = score;
        potWinners = [contender];
      } else if (score === bestScore) {
        potWinners.push(contender);
      }
    }

    const share = Math.floor(potSegment / potWinners.length);
    let remainder = potSegment % potWinners.length;

    for (const w of potWinners) {
      winningsBySeat.set(w.seatId, (winningsBySeat.get(w.seatId) ?? 0) + share);
    }

    if (remainder > 0) {
      for (let offset = 1; offset <= players.length && remainder > 0; offset += 1) {
        const idx = (state.dealerIndex + offset) % players.length;
        const candidate = players[idx];
        if (potWinners.some((w) => w.seatId === candidate.seatId)) {
          winningsBySeat.set(
            candidate.seatId,
            (winningsBySeat.get(candidate.seatId) ?? 0) + 1
          );
          remainder -= 1;
        }
      }
    }
  }

  const winners: PotWinnerInfo[] = [];
  for (const p of players) {
    const won = winningsBySeat.get(p.seatId) ?? 0;
    if (won > 0) {
      p.chips += won;
      winners.push({
        seatId: p.seatId,
        amount: won,
        handNameVi: evaluations.get(p.seatId)?.nameVi,
      });
    }
  }

  const winnerParts = winners.map((w) => {
    const p = players.find((item) => item.seatId === w.seatId);
    const name = p?.displayName ?? w.seatId;
    return `${name} (+${w.amount}${w.handNameVi ? ` • ${w.handNameVi}` : ''})`;
  });

  const summary: HandSummary = {
    handNumber: state.handNumber,
    wentToShowdown: true,
    winners,
    message:
      winnerParts.length > 0
        ? `Lật bài: ${winnerParts.join(', ')}`
        : 'Ván bài kết thúc.',
  };

  return finalizeHandAndCheckMatch(state, players, summary);
}

function dealNewHand(
  existingPlayers: readonly DrawPlayerState[],
  config: FiveCardDrawConfig,
  rngSeed: number,
  handNumber: number,
  dealerIndex: number
): DrawState {
  const multiplier = config.anteEscalation ? Math.pow(2, Math.floor((handNumber - 1) / 5)) : 1;
  const ante = config.ante * multiplier;
  const minBet = ante * 2;
  const deck = createShuffledDeck(rngSeed + handNumber * 7919);
  let deckCursor = 0;

  let pot = 0;
  const players: DrawPlayerState[] = existingPlayers.map((p) => {
    const eliminated = p.chips <= 0;
    if (eliminated) {
      return {
        ...p,
        holeCards: [],
        betThisStreet: 0,
        totalContributed: 0,
        folded: true,
        allIn: false,
        eliminated: true,
        actedThisStreet: true,
        drewThisHand: true,
        lastDrawCount: undefined,
        lastActionLabel: 'Hết chip',
      };
    }

    const paidAnte = Math.min(p.chips, ante);
    const remaining = p.chips - paidAnte;
    const isAllIn = remaining === 0;
    pot += paidAnte;

    const holeCards = deck.slice(deckCursor, deckCursor + 5);
    deckCursor += 5;

    return {
      ...p,
      chips: remaining,
      holeCards,
      betThisStreet: 0,
      totalContributed: paidAnte,
      folded: false,
      allIn: isAllIn,
      eliminated: false,
      actedThisStreet: false,
      drewThisHand: false,
      lastDrawCount: undefined,
      lastActionLabel: isAllIn ? `Tất tay sàn (${paidAnte})` : `Sàn ${paidAnte}`,
    };
  });

  const remainingDeck = deck.slice(deckCursor);

  const baseState: DrawState = {
    config,
    rngSeed,
    handNumber,
    stage: 'betting',
    street: 'bet_1',
    dealerIndex,
    turnIndex: 0,
    ante,
    minBet,
    pot,
    currentBet: 0,
    minRaise: minBet,
    raisesThisStreet: 0,
    deck: remainingDeck,
    discardPile: [],
    players,
    lastHandSummary: null,
    winnerSeatIds: [],
  };

  if (countAbleToBet(players) < 2) {
    // Everyone or all-but-one all-in from the ante: go straight to draw or showdown
    return enterDrawPhaseOrShowdown(baseState);
  }

  const firstTurn = findNextIndex(
    players,
    dealerIndex,
    (p) => !p.eliminated && !p.folded && !p.allIn
  );

  return {
    ...baseState,
    turnIndex: firstTurn >= 0 ? firstTurn : 0,
  };
}

function enterDrawPhaseOrShowdown(state: DrawState): DrawState {
  if (countNonFolded(state.players) <= 1) {
    return resolveFoldWin(state);
  }

  const firstDrawer = findNextIndex(
    state.players,
    state.dealerIndex,
    (p) => !p.eliminated && !p.folded && !p.drewThisHand
  );

  if (firstDrawer === -1) {
    return resolveShowdown(state);
  }

  const resetPlayers = state.players.map((p) => ({
    ...p,
    betThisStreet: 0,
    actedThisStreet: false,
  }));

  return {
    ...state,
    stage: 'drawing',
    street: 'draw',
    currentBet: 0,
    minRaise: state.minBet,
    raisesThisStreet: 0,
    turnIndex: firstDrawer,
    players: resetPlayers,
  };
}

function enterSecondBettingOrShowdown(state: DrawState): DrawState {
  if (countNonFolded(state.players) <= 1) {
    return resolveFoldWin(state);
  }

  if (countAbleToBet(state.players) < 2) {
    return resolveShowdown(state);
  }

  const resetPlayers = state.players.map((p) => ({
    ...p,
    betThisStreet: 0,
    actedThisStreet: false,
  }));

  const firstTurn = findNextIndex(
    resetPlayers,
    state.dealerIndex,
    (p) => !p.eliminated && !p.folded && !p.allIn
  );

  if (firstTurn === -1) {
    return resolveShowdown(state);
  }

  return {
    ...state,
    stage: 'betting',
    street: 'bet_2',
    currentBet: 0,
    minRaise: state.minBet,
    raisesThisStreet: 0,
    turnIndex: firstTurn,
    players: resetPlayers,
  };
}

function isBettingRoundComplete(state: DrawState): boolean {
  const active = state.players.filter((p) => !p.eliminated && !p.folded && !p.allIn);
  return active.every((p) => p.actedThisStreet && p.betThisStreet === state.currentBet);
}

export const fiveCardDrawEngine: GameEngine<DrawState, DrawAction, FiveCardDrawConfig> = {
  createInitialState({ players, config, rngSeed }) {
    const sanitized = sanitizeFiveCardDrawConfig(config);
    const orderedPlayers = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
    const initialPlayers: DrawPlayerState[] = orderedPlayers.map((p: GamePlayer) => ({
      seatId: p.seatId,
      seatIndex: p.seatIndex,
      displayName: p.displayName,
      chips: sanitized.startingChips,
      holeCards: [],
      betThisStreet: 0,
      totalContributed: 0,
      folded: false,
      allIn: false,
      eliminated: false,
      actedThisStreet: false,
      drewThisHand: false,
    }));

    return dealNewHand(initialPlayers, sanitized, rngSeed, 1, 0);
  },

  validateAction(state, action, actorSeatId) {
    if (state.stage === 'match_over') {
      return { valid: false, reason: 'Trận đấu đã kết thúc' };
    }

    if (state.stage === 'hand_over') {
      if (action.type !== 'next_hand') {
        return { valid: false, reason: 'Ván bài đã xong, hãy chia ván tiếp theo' };
      }
      const actor = state.players.find((p) => p.seatId === actorSeatId && !p.eliminated);
      if (!actor) {
        return { valid: false, reason: 'Bạn không còn chip để tiếp tục' };
      }
      return { valid: true };
    }

    const currentPlayer = state.players[state.turnIndex];
    if (!currentPlayer || currentPlayer.seatId !== actorSeatId) {
      return { valid: false, reason: 'Chưa tới lượt của bạn' };
    }

    if (state.stage === 'drawing') {
      if (action.type !== 'draw') {
        return { valid: false, reason: 'Đang ở vòng đổi bài, hãy chọn lá muốn đổi hoặc giữ nguyên bài' };
      }
      if (!Array.isArray(action.discardIndices)) {
        return { valid: false, reason: 'Danh sách lá bài đổi không hợp lệ' };
      }
      if (action.discardIndices.length > 5) {
        return { valid: false, reason: 'Chỉ được đổi tối đa 5 lá bài' };
      }
      const seen = new Set<number>();
      for (const idx of action.discardIndices) {
        if (
          typeof idx !== 'number' ||
          !Number.isInteger(idx) ||
          idx < 0 ||
          idx >= currentPlayer.holeCards.length
        ) {
          return { valid: false, reason: 'Vị trí lá bài đổi không hợp lệ' };
        }
        if (seen.has(idx)) {
          return { valid: false, reason: 'Không được chọn trùng cùng một lá bài' };
        }
        seen.add(idx);
      }
      return { valid: true };
    }

    // stage === 'betting'
    const toCall = Math.max(0, state.currentBet - currentPlayer.betThisStreet);

    switch (action.type) {
      case 'fold':
        return { valid: true };

      case 'check':
        if (toCall > 0) {
          return { valid: false, reason: `Không thể Xem khi cần Theo ${toCall} chip` };
        }
        return { valid: true };

      case 'call':
        if (toCall <= 0) {
          return { valid: false, reason: 'Không có mức cược cần Theo, hãy chọn Xem hoặc Cược' };
        }
        return { valid: true };

      case 'raise': {
        if (typeof action.amount !== 'number' || !Number.isInteger(action.amount)) {
          return { valid: false, reason: 'Mức cược phải là số nguyên hợp lệ' };
        }
        const bounds = getRaiseBounds(state, actorSeatId);
        if (!bounds) {
          return { valid: false, reason: 'Không thể tăng cược ở thời điểm này' };
        }
        if (action.amount < bounds.minTotalBet || action.amount > bounds.maxTotalBet) {
          return {
            valid: false,
            reason: `Mức cược phải từ ${bounds.minTotalBet} đến ${bounds.maxTotalBet} chip`,
          };
        }
        return { valid: true };
      }

      default:
        return { valid: false, reason: 'Hành động không hợp lệ ở vòng cược' };
    }
  },

  applyAction(state, action, actorSeatId) {
    const check = this.validateAction(state, action, actorSeatId);
    if (!check.valid) {
      throw new Error(check.reason);
    }

    if (action.type === 'next_hand') {
      const nextDealer = findNextIndex(
        state.players,
        state.dealerIndex,
        (p) => p.chips > 0
      );
      return dealNewHand(
        state.players,
        state.config,
        state.rngSeed,
        state.handNumber + 1,
        nextDealer >= 0 ? nextDealer : 0
      );
    }

    const players = state.players.map((p) => ({
      ...p,
      holeCards: [...p.holeCards],
    }));
    const actor = players[state.turnIndex];

    if (action.type === 'draw') {
      const discardSet = new Set(action.discardIndices);
      const keptCards = actor.holeCards.filter((_, idx) => !discardSet.has(idx));
      const discardedCards = actor.holeCards.filter((_, idx) => discardSet.has(idx));
      const needed = discardedCards.length;

      let deck = [...state.deck];
      let discardPile = [...state.discardPile, ...discardedCards];

      if (deck.length < needed && discardPile.length > 0) {
        const reshuffleSeed =
          state.rngSeed + state.handNumber * 997 + state.turnIndex * 37 + deck.length;
        const reshuffled = createSeededRng(reshuffleSeed).shuffle(discardPile);
        deck = [...deck, ...reshuffled];
        discardPile = [];
      }

      const drawnCards = deck.slice(0, needed);
      deck = deck.slice(needed);

      actor.holeCards = [...keptCards, ...drawnCards];
      actor.drewThisHand = true;
      actor.lastDrawCount = needed;
      actor.lastActionLabel = needed === 0 ? 'Giữ nguyên bài' : `Đổi ${needed} lá`;

      const updatedState: DrawState = {
        ...state,
        deck,
        discardPile,
        players,
      };

      const nextDrawer = findNextIndex(
        players,
        state.turnIndex,
        (p) => !p.eliminated && !p.folded && !p.drewThisHand
      );

      if (nextDrawer === -1) {
        return enterSecondBettingOrShowdown(updatedState);
      }

      return {
        ...updatedState,
        turnIndex: nextDrawer,
      };
    }

    let pot = state.pot;
    let currentBet = state.currentBet;
    let minRaise = state.minRaise;
    let raisesThisStreet = state.raisesThisStreet;

    if (action.type === 'fold') {
      actor.folded = true;
      actor.actedThisStreet = true;
      actor.lastActionLabel = 'Bỏ bài';
    } else if (action.type === 'check') {
      actor.actedThisStreet = true;
      actor.lastActionLabel = 'Xem';
    } else if (action.type === 'call') {
      const toCall = Math.max(0, currentBet - actor.betThisStreet);
      const paid = Math.min(actor.chips, toCall);
      actor.chips -= paid;
      actor.betThisStreet += paid;
      actor.totalContributed += paid;
      pot += paid;
      actor.actedThisStreet = true;
      if (actor.chips === 0) {
        actor.allIn = true;
        actor.lastActionLabel = `Tất tay (${actor.betThisStreet})`;
      } else {
        actor.lastActionLabel = `Theo ${paid}`;
      }
    } else if (action.type === 'raise') {
      const targetBet = action.amount;
      const added = targetBet - actor.betThisStreet;
      const raiseDelta = targetBet - currentBet;
      const wasZeroBet = currentBet === 0;

      actor.chips -= added;
      actor.betThisStreet = targetBet;
      actor.totalContributed += added;
      pot += added;
      actor.actedThisStreet = true;

      if (raiseDelta >= minRaise) {
        minRaise = raiseDelta;
      }
      currentBet = targetBet;
      raisesThisStreet += 1;

      for (const other of players) {
        if (other.seatId !== actor.seatId && !other.eliminated && !other.folded && !other.allIn) {
          other.actedThisStreet = false;
        }
      }

      if (actor.chips === 0) {
        actor.allIn = true;
        actor.lastActionLabel = `Tất tay (${targetBet})`;
      } else {
        actor.lastActionLabel = `${wasZeroBet ? 'Cược' : 'Tố'} ${targetBet}`;
      }
    }

    const updatedState: DrawState = {
      ...state,
      pot,
      currentBet,
      minRaise,
      raisesThisStreet,
      players,
    };

    if (countNonFolded(players) === 1) {
      return resolveFoldWin(updatedState);
    }

    if (isBettingRoundComplete(updatedState)) {
      return state.street === 'bet_1'
        ? enterDrawPhaseOrShowdown(updatedState)
        : resolveShowdown(updatedState);
    }

    const nextTurn = findNextIndex(
      players,
      state.turnIndex,
      (p) => !p.eliminated && !p.folded && !p.allIn
    );

    if (nextTurn === -1) {
      return state.street === 'bet_1'
        ? enterDrawPhaseOrShowdown(updatedState)
        : resolveShowdown(updatedState);
    }

    return {
      ...updatedState,
      turnIndex: nextTurn,
    };
  },

  getPhaseStatus(state): GamePhaseStatus {
    if (state.stage === 'match_over') {
      const winnerNames = state.players
        .filter((p) => state.winnerSeatIds.includes(p.seatId))
        .map((p) => p.displayName);
      return {
        status: 'finished',
        activeSeatIds: [],
        winnerSeatIds: state.winnerSeatIds,
        resultSummary:
          winnerNames.length > 0
            ? `${winnerNames.join(', ')} chiến thắng toàn bàn Five Card Draw!`
            : 'Ván đấu Five Card Draw đã kết thúc.',
      };
    }

    if (state.stage === 'hand_over') {
      const aliveSeatIds = state.players
        .filter((p) => !p.eliminated && p.chips > 0)
        .map((p) => p.seatId);
      return {
        status: 'playing',
        activeSeatIds: aliveSeatIds.length > 0 ? [aliveSeatIds[0]] : [],
      };
    }

    const active = state.players[state.turnIndex];
    return {
      status: 'playing',
      activeSeatIds: active ? [active.seatId] : [],
    };
  },

  getPlayerView(state, viewerSeatId) {
    const revealAll =
      (state.stage === 'hand_over' || state.stage === 'match_over') &&
      Boolean(state.lastHandSummary?.wentToShowdown);

    return {
      ...state,
      deck: [],
      discardPile: [],
      players: state.players.map((p) => {
        const canSee = p.seatId === viewerSeatId || (revealAll && !p.folded && !p.eliminated);
        return {
          ...p,
          holeCards: canSee ? p.holeCards : [],
        };
      }),
    };
  },
};
