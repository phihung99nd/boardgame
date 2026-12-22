import { createSeededRng, type GameEngine, type GamePlayer } from '@/core';

export type CardValue = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export const CARD_NAMES: Record<CardValue, string> = {
  1: 'Cận vệ', 2: 'Tu sĩ', 3: 'Nam tước', 4: 'Hầu gái',
  5: 'Hoàng tử', 6: 'Quốc vương', 7: 'Nữ bá tước', 8: 'Công chúa',
};
export const CARD_EFFECTS: Record<CardValue, string> = {
  1: 'Đoán một lá từ 2 đến 8 của đối thủ. Đoán đúng, họ bị loại.',
  2: 'Xem lá bài trên tay một đối thủ.',
  3: 'So bài với một đối thủ. Người có lá thấp hơn bị loại. Bằng nhau thì không ai bị loại.',
  4: 'Được bảo hộ khỏi hiệu ứng của người khác đến đầu lượt tiếp theo của bạn.',
  5: 'Chọn một người, kể cả bạn, bỏ bài trên tay rồi rút lá thay thế.',
  6: 'Đổi lá trên tay bạn với một đối thủ.',
  7: 'Phải đánh lá này nếu đang giữ Quốc vương hoặc Hoàng tử.',
  8: 'Nếu đánh hoặc buộc phải bỏ lá này, bạn bị loại khỏi vòng.',
};
export const CARD_VALUES: readonly CardValue[] = [1, 2, 3, 4, 5, 6, 7, 8];
const DECK: readonly CardValue[] = [1, 1, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8];
export const CARD_COUNTS = Object.fromEntries(
  CARD_VALUES.map((card) => [card, DECK.filter((value) => value === card).length])
) as Record<CardValue, number>;
export const TOKEN_GOALS: Record<number, number> = { 2: 7, 3: 5, 4: 4 };

export type LoveLetterAction =
  | { type: 'play'; cardIndex: 0 | 1; targetSeatId?: string; guess?: CardValue }
  | { type: 'ack_resolution' }
  | { type: 'next_round' };

export interface LetterPlayer {
  seatId: string;
  seatIndex: number;
  displayName: string;
  hand: CardValue | null;
  discards: CardValue[];
  protected: boolean;
  eliminated: boolean;
  tokens: number;
}
export interface PrivatePeek { viewer: string; target: string; card: CardValue }

export type PendingResolution =
  | {
      kind: 'priest';
      actorSeatId: string;
      targetSeatId: string;
      targetCard: CardValue | null;
      ackSeatIds: string[];
    }
  | {
      kind: 'baron';
      actorSeatId: string;
      targetSeatId: string;
      actorCard: CardValue | null;
      targetCard: CardValue | null;
      winnerSeatId: string | null;
      loserSeatId: string | null;
      ackSeatIds: string[];
    };

export interface LastTurnEvent {
  id: number;
  actorSeatId: string;
  card: CardValue;
  targetSeatId?: string;
  summary: string;
  tone: 'info' | 'success' | 'danger' | 'warning';
}

export interface LoveLetterState {
  players: LetterPlayer[];
  deck: CardValue[];
  setAside: CardValue | null;
  faceUp: CardValue[];
  drawn: CardValue | null;
  turnIndex: number;
  round: number;
  rngState: number;
  stage: 'playing' | 'resolving' | 'roundEnd' | 'finished';
  roundWinners: string[];
  matchWinners: string[];
  nextStarter: string | null;
  peeks: PrivatePeek[];
  pendingResolution: PendingResolution | null;
  lastEvent: LastTurnEvent | null;
  eventSeq: number;
  log: string[];
  revealed: { seatId: string; card: CardValue }[];
}

function addLog(state: LoveLetterState, message: string): void {
  state.log = [...state.log.slice(-11), message];
}

function dealRound(players: LetterPlayer[], starter: number, round: number, seed: number): LoveLetterState {
  const rng = createSeededRng(seed);
  const deck = rng.shuffle(DECK);
  const setAside = deck.pop()!;
  const faceUp = players.length === 2 ? [deck.pop()!, deck.pop()!, deck.pop()!] : [];
  const dealt = players.map((p) => ({
    ...p, hand: deck.pop()!, discards: [], protected: false, eliminated: false,
  }));
  return {
    players: dealt, deck, setAside, faceUp, drawn: deck.pop()!, turnIndex: starter,
    round, rngState: rng.nextInt(1, 0x7fffffff), stage: 'playing',
    roundWinners: [], matchWinners: [], nextStarter: null, peeks: [],
    pendingResolution: null, lastEvent: null, eventSeq: 0, revealed: [],
    log: [`Bắt đầu vòng ${round}. ${dealt[starter].displayName} đi trước.`],
  };
}

export function playableCards(state: LoveLetterState): (CardValue | null)[] {
  return [state.players[state.turnIndex]?.hand ?? null, state.drawn];
}

export function eligibleTargets(state: LoveLetterState, card: CardValue): LetterPlayer[] {
  const actor = state.players[state.turnIndex];
  if (card === 5) return state.players.filter((p) => !p.eliminated && (p.seatId === actor.seatId || !p.protected));
  if ([1, 2, 3, 6].includes(card)) {
    return state.players.filter((p) => !p.eliminated && !p.protected && p.seatId !== actor.seatId);
  }
  return [];
}

function eliminate(state: LoveLetterState, player: LetterPlayer): void {
  state.peeks = state.peeks.filter((p) => p.target !== player.seatId);
  if (player.hand !== null) player.discards.push(player.hand);
  player.hand = null;
  player.eliminated = true;
  player.protected = false;
  addLog(state, `${player.displayName} bị loại khỏi vòng.`);
}

function endRound(state: LoveLetterState): void {
  const alive = state.players.filter((p) => !p.eliminated);
  state.revealed = alive.filter((p) => p.hand !== null).map((p) => ({ seatId: p.seatId, card: p.hand! }));
  let winners = alive;
  if (alive.length > 1) {
    const highest = Math.max(...alive.map((p) => p.hand ?? 0));
    winners = alive.filter((p) => p.hand === highest);
    if (winners.length > 1) {
      const sum = (p: LetterPlayer) => p.discards.reduce<number>((total, card) => total + card, 0);
      const highestDiscard = Math.max(...winners.map(sum));
      winners = winners.filter((p) => sum(p) === highestDiscard);
    }
  }
  state.roundWinners = winners.map((p) => p.seatId);
  winners.forEach((p) => { p.tokens += 1; });
  addLog(state, `${winners.map((p) => p.displayName).join(', ')} thắng vòng và nhận token.`);
  const goal = TOKEN_GOALS[state.players.length];
  state.matchWinners = winners.filter((p) => p.tokens >= goal).map((p) => p.seatId);
  state.stage = state.matchWinners.length ? 'finished' : 'roundEnd';
  state.nextStarter = winners[0]?.seatId ?? null;
  state.drawn = null;
}

function advance(state: LoveLetterState): void {
  if (state.players.filter((p) => !p.eliminated).length <= 1 || state.deck.length === 0) {
    endRound(state);
    return;
  }
  do {
    state.turnIndex = (state.turnIndex + 1) % state.players.length;
  } while (state.players[state.turnIndex].eliminated);
  state.players[state.turnIndex].protected = false;
  state.drawn = state.deck.pop()!;
}

export const loveLetterEngine: GameEngine<LoveLetterState, LoveLetterAction> = {
  createInitialState({ players, rngSeed }) {
    if (players.length < 2 || players.length > 4) throw new Error('Cần từ 2 đến 4 người chơi.');
    const ordered = [...players].sort((a: GamePlayer, b: GamePlayer) => a.seatIndex - b.seatIndex);
    return dealRound(ordered.map((p) => ({
      seatId: p.seatId, seatIndex: p.seatIndex, displayName: p.displayName,
      hand: null, discards: [], protected: false, eliminated: false, tokens: 0,
    })), 0, 1, rngSeed);
  },
  validateAction(state, action, actorSeatId) {
    const invalid = (reason: string) => ({ valid: false as const, reason });
    if (state.stage === 'finished') return invalid('Ván chơi đã kết thúc.');
    if (!action || typeof action !== 'object') return invalid('Hành động không hợp lệ.');
    if (state.stage === 'roundEnd') {
      return action.type === 'next_round' && actorSeatId === state.nextStarter
        ? { valid: true } : invalid('Chờ người thắng bắt đầu vòng mới.');
    }
    if (state.stage === 'resolving') {
      if (action.type !== 'ack_resolution') return invalid('Đang chờ xác nhận kết quả lá bài.');
      return state.pendingResolution?.ackSeatIds.includes(actorSeatId)
        ? { valid: true } : invalid('Không cần bạn xác nhận ở bước này.');
    }
    if (state.players[state.turnIndex]?.seatId !== actorSeatId) return invalid('Chưa tới lượt bạn.');
    if (action.type !== 'play' || (action.cardIndex !== 0 && action.cardIndex !== 1)) return invalid('Hãy chọn một lá bài.');
    const cards = playableCards(state);
    const card = cards[action.cardIndex];
    if (card === null || cards[1] === null) return invalid('Chưa đủ hai lá trên tay.');
    if (cards.includes(7) && (cards.includes(5) || cards.includes(6)) && card !== 7) {
      return invalid('Bạn phải đánh Nữ bá tước khi giữ Hoàng tử hoặc Quốc vương.');
    }
    const targets = eligibleTargets(state, card);
    if (targets.length ? !targets.some((p) => p.seatId === action.targetSeatId) : action.targetSeatId !== undefined) {
      return invalid('Mục tiêu không hợp lệ hoặc đang được bảo hộ.');
    }
    if (card === 1 && targets.length) {
      if (!action.guess || !CARD_VALUES.includes(action.guess) || action.guess === 1) return invalid('Hãy đoán một lá từ 2 đến 8.');
    } else if (action.guess !== undefined) return invalid('Lá này không cần đoán bài.');
    return { valid: true };
  },
  applyAction(state, action, actorSeatId) {
    const valid = loveLetterEngine.validateAction(state, action, actorSeatId);
    if (!valid.valid) throw new Error(valid.reason);
    if (action.type === 'next_round') {
      const starter = state.players.findIndex((p) => p.seatId === state.nextStarter);
      return dealRound(state.players, starter, state.round + 1, state.rngState);
    }
    if (action.type === 'ack_resolution') {
      const res = state.pendingResolution!;
      const remaining = res.ackSeatIds.filter((id) => id !== actorSeatId);
      const next: LoveLetterState = {
        ...state,
        players: state.players.map((p) => ({ ...p, discards: [...p.discards] })),
        deck: [...state.deck],
        peeks: [...state.peeks],
        log: [...state.log],
        pendingResolution: remaining.length ? { ...res, ackSeatIds: remaining } : null,
      };
      if (!remaining.length) {
        next.stage = 'playing';
        advance(next);
      }
      return next;
    }
    // Copy every mutable collection before resolving the card effect.
    const next: LoveLetterState = {
      ...state, players: state.players.map((p) => ({ ...p, discards: [...p.discards] })),
      deck: [...state.deck], peeks: [...state.peeks], log: [...state.log],
      pendingResolution: null,
      eventSeq: state.eventSeq + 1,
    };
    const actor = next.players[next.turnIndex];
    next.peeks = next.peeks.filter((p) => p.target !== actorSeatId);
    const card = action.cardIndex === 0 ? actor.hand! : next.drawn!;
    actor.hand = action.cardIndex === 0 ? next.drawn : actor.hand;
    next.drawn = null;
    actor.discards.push(card);
    const target = next.players.find((p) => p.seatId === action.targetSeatId);
    addLog(next, `${actor.displayName} đánh ${CARD_NAMES[card]}.`);
    let summary = `${actor.displayName} đánh ${CARD_NAMES[card]} (${card}).`;
    let tone: LastTurnEvent['tone'] = 'info';
    switch (card) {
      case 1:
        if (target) {
          addLog(next, `${actor.displayName} đoán ${target.displayName} giữ ${CARD_NAMES[action.guess!]}.`);
          if (target.hand === action.guess) {
            eliminate(next, target);
            summary = `${actor.displayName} dùng Cận vệ đoán trúng ${target.displayName} giữ ${CARD_NAMES[action.guess!]} — ${target.displayName} bị loại!`;
            tone = 'danger';
          } else {
            summary = `${actor.displayName} dùng Cận vệ đoán ${target.displayName} giữ ${CARD_NAMES[action.guess!]} — Đoán trượt!`;
          }
        }
        break;
      case 2:
        if (target && target.hand !== null) {
          next.peeks = [...next.peeks.filter((p) => p.viewer !== actorSeatId),
            { viewer: actorSeatId, target: target.seatId, card: target.hand }];
          addLog(next, `${actor.displayName} xem bài của ${target.displayName}.`);
          summary = `${actor.displayName} dùng Tu sĩ xem bài của ${target.displayName}.`;
          next.pendingResolution = {
            kind: 'priest',
            actorSeatId,
            targetSeatId: target.seatId,
            targetCard: target.hand,
            ackSeatIds: [actorSeatId],
          };
          next.stage = 'resolving';
        }
        break;
      case 3:
        if (target && actor.hand !== null && target.hand !== null) {
          const actorCard = actor.hand;
          const targetCard = target.hand;
          let winnerSeatId: string | null = null;
          let loserSeatId: string | null = null;
          if (actorCard < targetCard) {
            eliminate(next, actor);
            winnerSeatId = target.seatId;
            loserSeatId = actor.seatId;
            summary = `${actor.displayName} so bài với ${target.displayName} — ${actor.displayName} bị loại!`;
            tone = 'danger';
          } else if (targetCard < actorCard) {
            eliminate(next, target);
            winnerSeatId = actor.seatId;
            loserSeatId = target.seatId;
            summary = `${actor.displayName} so bài với ${target.displayName} — ${target.displayName} bị loại!`;
            tone = 'danger';
          } else {
            addLog(next, 'Hai lá bằng nhau. Không ai bị loại.');
            summary = `${actor.displayName} so bài với ${target.displayName} — Hòa nhau, không ai bị loại.`;
            tone = 'warning';
          }
          next.pendingResolution = {
            kind: 'baron',
            actorSeatId,
            targetSeatId: target.seatId,
            actorCard,
            targetCard,
            winnerSeatId,
            loserSeatId,
            ackSeatIds: [actorSeatId, target.seatId],
          };
          next.stage = 'resolving';
        }
        break;
      case 4:
        actor.protected = true;
        summary = `${actor.displayName} đánh Hầu gái — được bảo hộ đến lượt sau.`;
        tone = 'success';
        break;
      case 5:
        if (target && target.hand !== null) {
          next.peeks = next.peeks.filter((p) => p.target !== target.seatId);
          const discarded = target.hand;
          target.discards.push(discarded);
          target.hand = null;
          addLog(next, `${target.displayName} bỏ ${CARD_NAMES[discarded]}.`);
          if (discarded === 8) {
            eliminate(next, target);
            summary = `${actor.displayName} dùng Hoàng tử ép ${target.displayName} bỏ Công chúa (8) — ${target.displayName} bị loại!`;
            tone = 'danger';
          } else {
            if (next.deck.length) target.hand = next.deck.pop()!;
            else { target.hand = next.setAside; next.setAside = null; }
            summary = `${actor.displayName} dùng Hoàng tử ép ${target.displayName} bỏ ${CARD_NAMES[discarded]} (${discarded}) và rút lá mới.`;
            tone = 'warning';
          }
        }
        break;
      case 6:
        if (target) {
          next.peeks = next.peeks.filter((p) => p.target !== target.seatId);
          [actor.hand, target.hand] = [target.hand, actor.hand];
          summary = `${actor.displayName} dùng Quốc vương đổi bài trên tay với ${target.displayName}.`;
          tone = 'warning';
        }
        break;
      case 7:
        summary = `${actor.displayName} đánh Nữ bá tước (7).`;
        break;
      case 8:
        eliminate(next, actor);
        summary = `${actor.displayName} đánh Công chúa (8) và tự loại khỏi vòng!`;
        tone = 'danger';
        break;
    }
    next.lastEvent = {
      id: next.eventSeq,
      actorSeatId,
      card,
      targetSeatId: target?.seatId,
      summary,
      tone,
    };
    if (next.stage !== 'resolving') {
      advance(next);
    }
    return next;
  },
  getPhaseStatus(state) {
    if (state.stage === 'finished') {
      return { status: 'finished', activeSeatIds: [], winnerSeatIds: state.matchWinners,
        resultSummary: `${state.players.filter((p) => state.matchWinners.includes(p.seatId)).map((p) => p.displayName).join(', ')} thắng ván Love Letter!` };
    }
    if (state.stage === 'resolving' && state.pendingResolution) {
      return { status: 'playing', activeSeatIds: [...state.pendingResolution.ackSeatIds] };
    }
    const seat = state.stage === 'roundEnd' ? state.nextStarter : state.players[state.turnIndex]?.seatId;
    return { status: 'playing', activeSeatIds: seat ? [seat] : [] };
  },
  getPlayerView(state, viewerSeatId) {
    let maskedResolution: PendingResolution | null = null;
    if (state.pendingResolution) {
      if (state.pendingResolution.kind === 'priest') {
        maskedResolution = state.pendingResolution.actorSeatId === viewerSeatId
          ? state.pendingResolution
          : { ...state.pendingResolution, targetCard: null };
      } else {
        const isParticipant =
          state.pendingResolution.actorSeatId === viewerSeatId ||
          state.pendingResolution.targetSeatId === viewerSeatId;
        maskedResolution = isParticipant
          ? state.pendingResolution
          : { ...state.pendingResolution, actorCard: null, targetCard: null };
      }
    }
    return {
      ...state,
      players: state.players.map((p) => ({ ...p, hand: p.seatId === viewerSeatId ? p.hand : null })),
      deck: state.deck.map(() => 0 as CardValue),
      setAside: null,
      drawn: state.players[state.turnIndex]?.seatId === viewerSeatId && state.stage === 'playing' ? state.drawn : null,
      peeks: state.peeks.filter((p) => p.viewer === viewerSeatId),
      pendingResolution: maskedResolution,
    };
  },
};

export function legalActions(state: LoveLetterState, seatId: string): LoveLetterAction[] {
  if (state.stage === 'roundEnd') {
    return state.nextStarter === seatId ? [{ type: 'next_round' }] : [];
  }
  if (state.stage === 'resolving') {
    return state.pendingResolution?.ackSeatIds.includes(seatId) ? [{ type: 'ack_resolution' }] : [];
  }
  if (state.stage !== 'playing' || state.players[state.turnIndex]?.seatId !== seatId) return [];
  const actions: LoveLetterAction[] = [];
  playableCards(state).forEach((card, index) => {
    if (card === null) return;
    const cardIndex = index as 0 | 1;
    const targets = eligibleTargets(state, card);
    const candidates: LoveLetterAction[] = targets.length
      ? targets.flatMap((target) => card === 1
        ? CARD_VALUES.filter((guess) => guess !== 1).map((guess) => ({ type: 'play' as const, cardIndex, targetSeatId: target.seatId, guess }))
        : [{ type: 'play' as const, cardIndex, targetSeatId: target.seatId }])
      : [{ type: 'play', cardIndex }];
    actions.push(...candidates.filter((action) => loveLetterEngine.validateAction(state, action, seatId).valid));
  });
  return actions;
}
