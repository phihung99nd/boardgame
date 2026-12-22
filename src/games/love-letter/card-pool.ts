import { CARD_COUNTS, CARD_VALUES, type CardValue, type LoveLetterState } from './engine';

export interface CardPoolEntry {
  card: CardValue;
  total: number;
  discarded: number;
  faceUp: number;
  held: number;
  peeked: number;
  unseen: number;
}

/** Chỉ dùng thông tin công khai và bài của chính người xem. */
export function getCardPool(state: LoveLetterState, viewer: string): CardPoolEntry[] {
  const discards = state.players.flatMap((p) => p.discards);
  const ownHand = state.players.find((p) => p.seatId === viewer)?.hand;
  const ownDraw = state.stage === 'playing' && state.players[state.turnIndex]?.seatId === viewer
    ? state.drawn : null;
  return CARD_VALUES.map((card) => {
    const discarded = discards.filter((c) => c === card).length;
    const faceUp = state.faceUp.filter((c) => c === card).length;
    const held = Number(ownHand === card) + Number(ownDraw === card);
    const peeked = state.peeks.filter((p) => p.viewer === viewer && p.card === card).length;
    return { card, total: CARD_COUNTS[card], discarded, faceUp, held, peeked,
      unseen: Math.max(0, CARD_COUNTS[card] - discarded - faceUp - held - peeked) };
  });
}
