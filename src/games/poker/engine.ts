import {
  createSeededRng,
  type GameEngine,
  type GamePhaseStatus,
  type GamePlayer,
} from '@/core';
import {
  DEFAULT_POKER_CONFIG,
  type BettingLimitMode,
  type PokerConfig,
} from './manifest';

export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  rank: Rank;
  suit: Suit;
}

export type PokerStreet = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
export type PokerStage = 'betting' | 'hand_over' | 'match_over';

export interface HandEvaluation {
  category: number;
  tiebreakers: number[];
  score: number;
  nameVi: string;
  bestCards: Card[];
}

export interface PokerPlayerState {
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

export interface PokerState {
  config: PokerConfig;
  rngSeed: number;
  handNumber: number;
  stage: PokerStage;
  street: PokerStreet;
  dealerIndex: number;
  sbIndex: number;
  bbIndex: number;
  turnIndex: number;
  smallBlind: number;
  bigBlind: number;
  pot: number;
  currentBet: number;
  minRaise: number;
  raisesThisStreet: number;
  deck: Card[];
  communityCards: Card[];
  players: PokerPlayerState[];
  lastHandSummary: HandSummary | null;
  winnerSeatIds: string[];
}

export type PokerAction =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  | { type: 'raise'; amount: number }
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

export function sanitizePokerConfig(raw: Partial<PokerConfig> | undefined): PokerConfig {
  const startingChips =
    typeof raw?.startingChips === 'number' &&
    Number.isFinite(raw.startingChips) &&
    raw.startingChips >= 100 &&
    raw.startingChips <= 100_000
      ? Math.floor(raw.startingChips)
      : DEFAULT_POKER_CONFIG.startingChips;

  const smallBlind =
    typeof raw?.smallBlind === 'number' &&
    Number.isFinite(raw.smallBlind) &&
    raw.smallBlind >= 5 &&
    raw.smallBlind <= Math.max(5, Math.floor(startingChips / 4))
      ? Math.floor(raw.smallBlind)
      : DEFAULT_POKER_CONFIG.smallBlind;

  const bettingLimit: BettingLimitMode =
    raw?.bettingLimit === 'no-limit' ||
    raw?.bettingLimit === 'pot-limit' ||
    raw?.bettingLimit === 'fixed-limit'
      ? raw.bettingLimit
      : DEFAULT_POKER_CONFIG.bettingLimit;

  const blindEscalation = Boolean(raw?.blindEscalation ?? DEFAULT_POKER_CONFIG.blindEscalation);

  return {
    startingChips,
    smallBlind,
    bettingLimit,
    blindEscalation,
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

function evaluateFiveCards(cards: readonly Card[]): HandEvaluation {
  const sorted = [...cards].sort((a, b) => b.rank - a.rank);
  const ranks = sorted.map((c) => c.rank);
  const isFlush = sorted.every((c) => c.suit === sorted[0].suit);

  // Check straight (including wheel A-2-3-4-5)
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
      straightHigh = 5;
    }
  }

  if (isFlush && straightHigh > 0) {
    const tiebreakers = [straightHigh];
    const nameVi = straightHigh === 14 ? 'Sảnh chúa' : 'Thùng phá sảnh';
    return {
      category: 8,
      tiebreakers,
      score: encodeHandScore(8, tiebreakers),
      nameVi,
      bestCards: sorted,
    };
  }

  // Count rank frequencies
  const counts = new Map<number, number>();
  for (const r of ranks) {
    counts.set(r, (counts.get(r) ?? 0) + 1);
  }
  const groups = Array.from(counts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  if (groups[0][1] === 4) {
    const tiebreakers = [groups[0][0], groups[1][0]];
    return {
      category: 7,
      tiebreakers,
      score: encodeHandScore(7, tiebreakers),
      nameVi: HAND_CATEGORY_NAMES_VI[7],
      bestCards: sorted,
    };
  }

  if (groups[0][1] === 3 && groups[1][1] === 2) {
    const tiebreakers = [groups[0][0], groups[1][0]];
    return {
      category: 6,
      tiebreakers,
      score: encodeHandScore(6, tiebreakers),
      nameVi: HAND_CATEGORY_NAMES_VI[6],
      bestCards: sorted,
    };
  }

  if (isFlush) {
    return {
      category: 5,
      tiebreakers: ranks,
      score: encodeHandScore(5, ranks),
      nameVi: HAND_CATEGORY_NAMES_VI[5],
      bestCards: sorted,
    };
  }

  if (straightHigh > 0) {
    const tiebreakers = [straightHigh];
    return {
      category: 4,
      tiebreakers,
      score: encodeHandScore(4, tiebreakers),
      nameVi: HAND_CATEGORY_NAMES_VI[4],
      bestCards: sorted,
    };
  }

  if (groups[0][1] === 3) {
    const kickers = groups.slice(1).map((g) => g[0]);
    const tiebreakers = [groups[0][0], ...kickers];
    return {
      category: 3,
      tiebreakers,
      score: encodeHandScore(3, tiebreakers),
      nameVi: HAND_CATEGORY_NAMES_VI[3],
      bestCards: sorted,
    };
  }

  if (groups[0][1] === 2 && groups[1][1] === 2) {
    const tiebreakers = [groups[0][0], groups[1][0], groups[2][0]];
    return {
      category: 2,
      tiebreakers,
      score: encodeHandScore(2, tiebreakers),
      nameVi: HAND_CATEGORY_NAMES_VI[2],
      bestCards: sorted,
    };
  }

  if (groups[0][1] === 2) {
    const kickers = groups.slice(1).map((g) => g[0]);
    const tiebreakers = [groups[0][0], ...kickers];
    return {
      category: 1,
      tiebreakers,
      score: encodeHandScore(1, tiebreakers),
      nameVi: HAND_CATEGORY_NAMES_VI[1],
      bestCards: sorted,
    };
  }

  return {
    category: 0,
    tiebreakers: ranks,
    score: encodeHandScore(0, ranks),
    nameVi: HAND_CATEGORY_NAMES_VI[0],
    bestCards: sorted,
  };
}

/** Đánh giá bộ 5 lá mạnh nhất từ 5..7 lá bài. */
export function evaluateBestHand(cards: readonly Card[]): HandEvaluation | null {
  if (cards.length < 5) {
    return null;
  }
  if (cards.length === 5) {
    return evaluateFiveCards(cards);
  }

  let best: HandEvaluation | null = null;
  const n = cards.length;
  for (let i = 0; i < n - 4; i += 1) {
    for (let j = i + 1; j < n - 3; j += 1) {
      for (let k = j + 1; k < n - 2; k += 1) {
        for (let l = k + 1; l < n - 1; l += 1) {
          for (let m = l + 1; m < n; m += 1) {
            const evalResult = evaluateFiveCards([
              cards[i],
              cards[j],
              cards[k],
              cards[l],
              cards[m],
            ]);
            if (best === null || evalResult.score > best.score) {
              best = evalResult;
            }
          }
        }
      }
    }
  }
  return best;
}

function findNextIndex(
  players: readonly PokerPlayerState[],
  fromIndex: number,
  predicate: (p: PokerPlayerState) => boolean
): number {
  const n = players.length;
  for (let offset = 1; offset <= n; offset += 1) {
    const idx = (fromIndex + offset) % n;
    if (predicate(players[idx])) {
      return idx;
    }
  }
  return -1;
}

function countNonFolded(players: readonly PokerPlayerState[]): number {
  return players.filter((p) => !p.eliminated && !p.folded).length;
}

function countActionable(players: readonly PokerPlayerState[]): number {
  return players.filter((p) => !p.eliminated && !p.folded && !p.allIn).length;
}

function getStreetBetUnit(state: Pick<PokerState, 'bigBlind' | 'street' | 'config'>): number {
  if (state.config.bettingLimit === 'fixed-limit') {
    return state.street === 'preflop' || state.street === 'flop'
      ? state.bigBlind
      : state.bigBlind * 2;
  }
  return state.bigBlind;
}

export function getRaiseBounds(state: PokerState, seatId: string): RaiseBounds | null {
  if (state.stage !== 'betting') {
    return null;
  }
  const player = state.players.find((p) => p.seatId === seatId);
  if (!player || player.eliminated || player.folded || player.allIn) {
    return null;
  }

  const toCall = Math.max(0, state.currentBet - player.betThisStreet);
  if (player.chips <= toCall) {
    return null;
  }

  const playerMaxTotal = player.betThisStreet + player.chips;
  const limit = state.config.bettingLimit;

  if (limit === 'fixed-limit') {
    if (state.raisesThisStreet >= FIXED_LIMIT_MAX_RAISES) {
      return null;
    }
    const increment = getStreetBetUnit(state);
    const target = Math.min(playerMaxTotal, state.currentBet + increment);
    if (target <= state.currentBet) {
      return null;
    }
    return { minTotalBet: target, maxTotalBet: target, step: increment };
  }

  const minIncrement = Math.max(state.minRaise, state.bigBlind);
  const rawMin = state.currentBet + minIncrement;

  if (limit === 'pot-limit') {
    const potAfterCall = state.pot + toCall;
    const maxTotal = Math.min(playerMaxTotal, state.currentBet + potAfterCall);
    if (maxTotal <= state.currentBet) {
      return null;
    }
    const minTotal = Math.min(maxTotal, rawMin);
    return {
      minTotalBet: minTotal,
      maxTotalBet: maxTotal,
      step: Math.max(1, state.smallBlind),
    };
  }

  // no-limit
  const minTotal = Math.min(playerMaxTotal, rawMin);
  return {
    minTotalBet: minTotal,
    maxTotalBet: playerMaxTotal,
    step: Math.max(1, state.smallBlind),
  };
}

function dealNewHand(
  basePlayers: readonly PokerPlayerState[],
  config: PokerConfig,
  rngSeed: number,
  handNumber: number,
  dealerIndex: number
): PokerState {
  const levelMultiplier = config.blindEscalation
    ? Math.pow(2, Math.floor((handNumber - 1) / 5))
    : 1;
  const smallBlind = config.smallBlind * levelMultiplier;
  const bigBlind = smallBlind * 2;

  const deck = createShuffledDeck(rngSeed + handNumber * 7919);
  let deckCursor = 0;

  const players: PokerPlayerState[] = basePlayers.map((p) => {
    const eliminated = p.chips <= 0;
    const holeCards = eliminated ? [] : [deck[deckCursor], deck[deckCursor + 1]];
    if (!eliminated) {
      deckCursor += 2;
    }
    return {
      ...p,
      holeCards,
      betThisStreet: 0,
      totalContributed: 0,
      folded: eliminated,
      allIn: false,
      eliminated,
      actedThisStreet: false,
      lastActionLabel: undefined,
    };
  });

  const activeCount = players.filter((p) => !p.eliminated).length;
  if (activeCount <= 1) {
    const winner = players.find((p) => !p.eliminated);
    return {
      config,
      rngSeed,
      handNumber,
      stage: 'match_over',
      street: 'showdown',
      dealerIndex,
      sbIndex: dealerIndex,
      bbIndex: dealerIndex,
      turnIndex: -1,
      smallBlind,
      bigBlind,
      pot: 0,
      currentBet: 0,
      minRaise: bigBlind,
      raisesThisStreet: 0,
      deck: [],
      communityCards: [],
      players,
      lastHandSummary: null,
      winnerSeatIds: winner ? [winner.seatId] : [],
    };
  }

  const sbIndex =
    activeCount === 2
      ? dealerIndex
      : findNextIndex(players, dealerIndex, (p) => !p.eliminated);
  const bbIndex = findNextIndex(players, sbIndex, (p) => !p.eliminated);

  let pot = 0;
  const postBlind = (idx: number, amount: number, label: string) => {
    const p = players[idx];
    const posted = Math.min(p.chips, amount);
    p.chips -= posted;
    p.betThisStreet = posted;
    p.totalContributed = posted;
    if (p.chips === 0) {
      p.allIn = true;
      p.lastActionLabel = `${label} (Tất tay)`;
    } else {
      p.lastActionLabel = `${label} ${posted}`;
    }
    pot += posted;
  };

  postBlind(sbIndex, smallBlind, 'SB');
  postBlind(bbIndex, bigBlind, 'BB');

  const currentBet = Math.max(players[sbIndex].betThisStreet, players[bbIndex].betThisStreet);
  const firstTurnIndex = findNextIndex(
    players,
    bbIndex,
    (p) => !p.eliminated && !p.folded && !p.allIn
  );

  const initialState: PokerState = {
    config,
    rngSeed,
    handNumber,
    stage: 'betting',
    street: 'preflop',
    dealerIndex,
    sbIndex,
    bbIndex,
    turnIndex: firstTurnIndex,
    smallBlind,
    bigBlind,
    pot,
    currentBet,
    minRaise: bigBlind,
    raisesThisStreet: 0,
    deck: deck.slice(deckCursor),
    communityCards: [],
    players,
    lastHandSummary: null,
    winnerSeatIds: [],
  };

  if (countActionable(players) <= 1 && players.every((p) => p.folded || p.allIn || p.betThisStreet === currentBet)) {
    return runoutToShowdown(initialState);
  }

  return initialState;
}

function resolveFoldWin(state: PokerState): PokerState {
  const winner = state.players.find((p) => !p.eliminated && !p.folded)!;
  const totalPot = state.pot;
  const players = state.players.map((p) =>
    p.seatId === winner.seatId ? { ...p, chips: p.chips + totalPot } : p
  );

  const aliveAfter = players.filter((p) => p.chips > 0);
  const isMatchOver = aliveAfter.length <= 1;

  return {
    ...state,
    stage: isMatchOver ? 'match_over' : 'hand_over',
    turnIndex: -1,
    pot: 0,
    players: players.map((p) => ({ ...p, eliminated: p.chips <= 0 })),
    lastHandSummary: {
      handNumber: state.handNumber,
      wentToShowdown: false,
      winners: [{ seatId: winner.seatId, amount: totalPot }],
      message: `${winner.displayName} thắng ${totalPot} chip (đối thủ bỏ bài).`,
    },
    winnerSeatIds: isMatchOver ? aliveAfter.map((p) => p.seatId) : [],
  };
}

function resolveShowdown(state: PokerState): PokerState {
  const players = state.players.map((p) => ({ ...p }));
  const levels = Array.from(
    new Set(players.filter((p) => p.totalContributed > 0).map((p) => p.totalContributed))
  ).sort((a, b) => a - b);

  const evalBySeat = new Map<string, HandEvaluation>();
  for (const p of players) {
    if (!p.eliminated && !p.folded) {
      const evaluated = evaluateBestHand([...p.holeCards, ...state.communityCards]);
      if (evaluated) {
        evalBySeat.set(p.seatId, evaluated);
      }
    }
  }

  const winningsBySeat = new Map<string, number>();
  let prevLevel = 0;

  for (const level of levels) {
    const slice = level - prevLevel;
    prevLevel = level;
    if (slice <= 0) continue;

    const contributorsCount = players.filter((p) => p.totalContributed >= level).length;
    const sidePot = slice * contributorsCount;
    const eligible = players.filter((p) => !p.eliminated && !p.folded && p.totalContributed >= level);
    if (eligible.length === 0) continue;

    let bestScore = -1;
    for (const p of eligible) {
      const score = evalBySeat.get(p.seatId)?.score ?? 0;
      if (score > bestScore) {
        bestScore = score;
      }
    }

    const potWinners = eligible.filter((p) => (evalBySeat.get(p.seatId)?.score ?? 0) === bestScore);
    const share = Math.floor(sidePot / potWinners.length);
    let remainder = sidePot % potWinners.length;

    // Odd chips go clockwise from left of dealer
    const orderedWinners = [...potWinners].sort((a, b) => {
      const distA = (a.seatIndex - state.dealerIndex - 1 + players.length * 2) % players.length;
      const distB = (b.seatIndex - state.dealerIndex - 1 + players.length * 2) % players.length;
      return distA - distB;
    });

    for (const w of orderedWinners) {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      winningsBySeat.set(w.seatId, (winningsBySeat.get(w.seatId) ?? 0) + share + extra);
    }
  }

  const winnerInfos: PotWinnerInfo[] = [];
  for (const p of players) {
    const won = winningsBySeat.get(p.seatId) ?? 0;
    if (won > 0) {
      p.chips += won;
      winnerInfos.push({
        seatId: p.seatId,
        amount: won,
        handNameVi: evalBySeat.get(p.seatId)?.nameVi,
      });
    }
    p.eliminated = p.chips <= 0;
  }

  const aliveAfter = players.filter((p) => p.chips > 0);
  const isMatchOver = aliveAfter.length <= 1;

  const summaryText = winnerInfos
    .map((w) => {
      const name = players.find((p) => p.seatId === w.seatId)?.displayName ?? 'Người chơi';
      return w.handNameVi
        ? `${name} thắng ${w.amount} chip (${w.handNameVi})`
        : `${name} thắng ${w.amount} chip`;
    })
    .join(' • ');

  return {
    ...state,
    stage: isMatchOver ? 'match_over' : 'hand_over',
    street: 'showdown',
    turnIndex: -1,
    pot: 0,
    players,
    lastHandSummary: {
      handNumber: state.handNumber,
      wentToShowdown: true,
      winners: winnerInfos,
      message: summaryText || 'Ván bài kết thúc.',
    },
    winnerSeatIds: isMatchOver ? aliveAfter.map((p) => p.seatId) : [],
  };
}

function runoutToShowdown(state: PokerState): PokerState {
  const communityCards = [...state.communityCards];
  let deckIndex = 0;

  while (communityCards.length < 5 && deckIndex < state.deck.length) {
    communityCards.push(state.deck[deckIndex]);
    deckIndex += 1;
  }

  return resolveShowdown({
    ...state,
    communityCards,
    deck: state.deck.slice(deckIndex),
    street: 'showdown',
  });
}

function advanceStreetOrShowdown(state: PokerState): PokerState {
  const resetPlayers = state.players.map((p) => ({
    ...p,
    betThisStreet: 0,
    actedThisStreet: false,
    lastActionLabel: p.folded ? 'Bỏ bài' : p.allIn ? 'Tất tay' : undefined,
  }));

  if (state.street === 'river') {
    return resolveShowdown({ ...state, players: resetPlayers });
  }

  const nextStreet: PokerStreet =
    state.street === 'preflop'
      ? 'flop'
      : state.street === 'flop'
        ? 'turn'
        : 'river';

  const cardsToDeal = nextStreet === 'flop' ? 3 : 1;
  const dealt = state.deck.slice(0, cardsToDeal);
  const remainingDeck = state.deck.slice(cardsToDeal);
  const nextCommunity = [...state.communityCards, ...dealt];

  const nextBase: PokerState = {
    ...state,
    street: nextStreet,
    currentBet: 0,
    raisesThisStreet: 0,
    minRaise: getStreetBetUnit({
      bigBlind: state.bigBlind,
      street: nextStreet,
      config: state.config,
    }),
    deck: remainingDeck,
    communityCards: nextCommunity,
    players: resetPlayers,
  };

  if (countActionable(resetPlayers) <= 1) {
    return runoutToShowdown(nextBase);
  }

  const firstTurn = findNextIndex(
    resetPlayers,
    state.dealerIndex,
    (p) => !p.eliminated && !p.folded && !p.allIn
  );

  return {
    ...nextBase,
    turnIndex: firstTurn,
  };
}

function isBettingRoundComplete(state: PokerState): boolean {
  const active = state.players.filter((p) => !p.eliminated && !p.folded && !p.allIn);
  return active.every((p) => p.actedThisStreet && p.betThisStreet === state.currentBet);
}

export const pokerEngine: GameEngine<PokerState, PokerAction, PokerConfig> = {
  createInitialState({ players, config, rngSeed }) {
    const sanitized = sanitizePokerConfig(config);
    const orderedPlayers = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
    const initialPlayers: PokerPlayerState[] = orderedPlayers.map((p: GamePlayer) => ({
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
        return { valid: false, reason: 'Hành động không hợp lệ' };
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

    const players = state.players.map((p) => ({ ...p }));
    const actor = players[state.turnIndex];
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

    const updatedState: PokerState = {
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
      return advanceStreetOrShowdown(updatedState);
    }

    const nextTurn = findNextIndex(
      players,
      state.turnIndex,
      (p) => !p.eliminated && !p.folded && !p.allIn
    );

    if (nextTurn === -1) {
      return advanceStreetOrShowdown(updatedState);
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
            ? `${winnerNames.join(', ')} chiến thắng toàn bàn Poker!`
            : 'Ván đấu Poker đã kết thúc.',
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
