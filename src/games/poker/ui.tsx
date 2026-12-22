import { useEffect, useState } from 'react';
import { getSeatColor, type GameBoardProps } from '@/core';
import { BrutalBadge, BrutalButton, BrutalCard, BrutalModal, cn } from '@/shared/ui';
import {
  evaluateBestHand,
  formatRank,
  formatSuitSymbol,
  getRaiseBounds,
  sanitizePokerConfig,
  type Card,
  type PokerAction,
  type PokerState,
} from './engine';
import { type BettingLimitMode, type PokerConfig } from './manifest';

const STREET_LABELS_VI: Record<PokerState['street'], string> = {
  preflop: 'Pre-Flop',
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
  showdown: 'Lật bài',
};

const LIMIT_LABELS_VI: Record<BettingLimitMode, string> = {
  'no-limit': 'Không giới hạn',
  'pot-limit': 'Giới hạn Pot',
  'fixed-limit': 'Giới hạn cố định',
};

interface HandRankingGuideItem {
  order: number;
  name: string;
  description: string;
  sample: Card[];
}

const HAND_RANKINGS_GUIDE: readonly HandRankingGuideItem[] = [
  {
    order: 1,
    name: 'Sảnh chúa (Royal Flush)',
    description: '10-J-Q-K-A cùng một chất. Tay bài mạnh nhất.',
    sample: [
      { rank: 10, suit: 'S' },
      { rank: 11, suit: 'S' },
      { rank: 12, suit: 'S' },
      { rank: 13, suit: 'S' },
      { rank: 14, suit: 'S' },
    ],
  },
  {
    order: 2,
    name: 'Thùng phá sảnh (Straight Flush)',
    description: '5 lá liên tiếp cùng chất bất kỳ.',
    sample: [
      { rank: 5, suit: 'H' },
      { rank: 6, suit: 'H' },
      { rank: 7, suit: 'H' },
      { rank: 8, suit: 'H' },
      { rank: 9, suit: 'H' },
    ],
  },
  {
    order: 3,
    name: 'Tứ quý (Four of a Kind)',
    description: '4 lá cùng giá trị + 1 lá lẻ.',
    sample: [
      { rank: 13, suit: 'S' },
      { rank: 13, suit: 'H' },
      { rank: 13, suit: 'D' },
      { rank: 13, suit: 'C' },
      { rank: 9, suit: 'S' },
    ],
  },
  {
    order: 4,
    name: 'Cù lũ (Full House)',
    description: '1 bộ ba (sám cô) kết hợp với 1 đôi.',
    sample: [
      { rank: 12, suit: 'S' },
      { rank: 12, suit: 'H' },
      { rank: 12, suit: 'D' },
      { rank: 7, suit: 'C' },
      { rank: 7, suit: 'S' },
    ],
  },
  {
    order: 5,
    name: 'Thùng (Flush)',
    description: '5 lá cùng chất, không cần liên tiếp.',
    sample: [
      { rank: 14, suit: 'D' },
      { rank: 11, suit: 'D' },
      { rank: 8, suit: 'D' },
      { rank: 5, suit: 'D' },
      { rank: 2, suit: 'D' },
    ],
  },
  {
    order: 6,
    name: 'Sảnh (Straight)',
    description: '5 lá liên tiếp khác chất (gồm cả A-2-3-4-5).',
    sample: [
      { rank: 6, suit: 'S' },
      { rank: 7, suit: 'H' },
      { rank: 8, suit: 'D' },
      { rank: 9, suit: 'C' },
      { rank: 10, suit: 'S' },
    ],
  },
  {
    order: 7,
    name: 'Sám cô (Three of a Kind)',
    description: '3 lá cùng giá trị + 2 lá lẻ khác nhau.',
    sample: [
      { rank: 8, suit: 'S' },
      { rank: 8, suit: 'H' },
      { rank: 8, suit: 'D' },
      { rank: 14, suit: 'C' },
      { rank: 4, suit: 'S' },
    ],
  },
  {
    order: 8,
    name: 'Hai đôi (Two Pair)',
    description: '2 đôi khác nhau + 1 lá lẻ.',
    sample: [
      { rank: 11, suit: 'S' },
      { rank: 11, suit: 'H' },
      { rank: 4, suit: 'D' },
      { rank: 4, suit: 'C' },
      { rank: 13, suit: 'S' },
    ],
  },
  {
    order: 9,
    name: 'Một đôi (One Pair)',
    description: '2 lá cùng giá trị + 3 lá lẻ.',
    sample: [
      { rank: 14, suit: 'S' },
      { rank: 14, suit: 'H' },
      { rank: 10, suit: 'D' },
      { rank: 6, suit: 'C' },
      { rank: 2, suit: 'S' },
    ],
  },
  {
    order: 10,
    name: 'Mậu thầu (High Card)',
    description: 'Không tạo được bộ nào, so lá cao nhất.',
    sample: [
      { rank: 14, suit: 'S' },
      { rank: 12, suit: 'H' },
      { rank: 9, suit: 'D' },
      { rank: 5, suit: 'C' },
      { rank: 2, suit: 'S' },
    ],
  },
];

interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  dimmed?: boolean;
  size?: 'sm' | 'md' | 'lg';
  highlight?: boolean;
}

function PlayingCard({
  card,
  faceDown = false,
  dimmed = false,
  size = 'md',
  highlight = false,
}: PlayingCardProps) {
  const sizeClasses =
    size === 'sm'
      ? 'h-14 w-10 text-xs'
      : size === 'lg'
        ? 'h-24 w-16 sm:h-28 sm:w-20 text-base sm:text-lg'
        : 'h-20 w-14 sm:h-24 sm:w-16 text-sm sm:text-base';

  if (!card && !faceDown) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          'flex items-center justify-center rounded-md border-2 border-dashed border-border/40 bg-surface-alt/50',
          sizeClasses
        )}
      />
    );
  }

  if (faceDown || !card) {
    return (
      <div
        aria-label="Lá bài úp"
        className={cn(
          'flex items-center justify-center rounded-md border-2 border-border bg-surface-alt shadow-brutal-sm select-none',
          sizeClasses,
          dimmed && 'opacity-45'
        )}
      >
        <div className="flex h-[78%] w-[74%] items-center justify-center rounded-sm border-2 border-border/50 bg-primary/25">
          <span className="font-display font-bold text-ink-muted">♠♥</span>
        </div>
      </div>
    );
  }

  const isRed = card.suit === 'H' || card.suit === 'D';
  const rankText = formatRank(card.rank);
  const suitSymbol = formatSuitSymbol(card.suit);
  const colorClass = isRed ? 'text-danger' : 'text-ink';

  return (
    <div
      aria-label={`${rankText}${suitSymbol}`}
      className={cn(
        'relative flex flex-col rounded-md border-2 border-border bg-surface shadow-brutal-sm select-none',
        size === 'sm' ? 'items-center justify-center gap-0.5 p-1' : 'justify-between p-1.5',
        sizeClasses,
        colorClass,
        highlight && 'ring-2 ring-accent ring-offset-2 ring-offset-bg',
        dimmed && 'opacity-45'
      )}
    >
      {size === 'sm' ? (
        <>
          <span className="font-mono text-sm font-bold leading-none tracking-tight">
            {rankText}
          </span>
          <span className="text-lg leading-none">{suitSymbol}</span>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between leading-none font-mono font-bold">
            <span>{rankText}</span>
            <span className="text-[0.85em]">{suitSymbol}</span>
          </div>
          <div className="flex items-center justify-center leading-none">
            <span className={size === 'lg' ? 'text-3xl' : 'text-2xl'}>
              {suitSymbol}
            </span>
          </div>
          <div className="flex rotate-180 items-center justify-between leading-none font-mono font-bold">
            <span>{rankText}</span>
            <span className="text-[0.85em]">{suitSymbol}</span>
          </div>
        </>
      )}
    </div>
  );
}

const STARTING_CHIPS_OPTIONS = [500, 1000, 2000, 5000] as const;
const SMALL_BLIND_OPTIONS = [10, 25, 50, 100] as const;
const BETTING_LIMIT_OPTIONS: ReadonlyArray<{ value: BettingLimitMode; label: string }> = [
  { value: 'no-limit', label: 'Không giới hạn' },
  { value: 'pot-limit', label: 'Giới hạn Pot' },
  { value: 'fixed-limit', label: 'Cố định' },
];

export function PokerConfigEditor({
  config,
  onChange,
  disabled,
}: {
  config: PokerConfig;
  onChange: (next: PokerConfig) => void;
  disabled: boolean;
}) {
  const safe = sanitizePokerConfig(config);

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div>
        <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
          Chip khởi đầu
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {STARTING_CHIPS_OPTIONS.map((chips) => {
            const active = safe.startingChips === chips;
            return (
              <BrutalButton
                key={chips}
                type="button"
                size="sm"
                variant={active ? 'primary' : 'surface'}
                disabled={disabled}
                onClick={() => {
                  const maxAllowedSb = Math.floor(chips / 4);
                  onChange({
                    ...safe,
                    startingChips: chips,
                    smallBlind: Math.min(safe.smallBlind, maxAllowedSb),
                  });
                }}
                className="font-mono text-xs"
              >
                {chips.toLocaleString('vi-VN')}
              </BrutalButton>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
          Mức mù (SB / BB)
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {SMALL_BLIND_OPTIONS.map((sb) => {
            const active = safe.smallBlind === sb;
            const tooHigh = sb > Math.floor(safe.startingChips / 4);
            return (
              <BrutalButton
                key={sb}
                type="button"
                size="sm"
                variant={active ? 'primary' : 'surface'}
                disabled={disabled || tooHigh}
                onClick={() => onChange({ ...safe, smallBlind: sb })}
                className="font-mono text-xs"
              >
                {sb}/{sb * 2}
              </BrutalButton>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
          Quy tắc cược
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {BETTING_LIMIT_OPTIONS.map((opt) => {
            const active = safe.bettingLimit === opt.value;
            return (
              <BrutalButton
                key={opt.value}
                type="button"
                size="sm"
                variant={active ? 'primary' : 'surface'}
                disabled={disabled}
                onClick={() => onChange({ ...safe, bettingLimit: opt.value })}
                className="text-xs"
              >
                {opt.label}
              </BrutalButton>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
          Tăng mù mỗi 5 ván
        </span>
        <BrutalButton
          type="button"
          size="sm"
          variant={safe.blindEscalation ? 'secondary' : 'surface'}
          disabled={disabled}
          onClick={() => onChange({ ...safe, blindEscalation: !safe.blindEscalation })}
          className="text-xs"
        >
          {safe.blindEscalation ? 'Đang bật' : 'Đang tắt'}
        </BrutalButton>
      </div>
    </div>
  );
}

function describeMyHand(holeCards: readonly Card[], communityCards: readonly Card[]): string | null {
  if (holeCards.length < 2) return null;
  if (communityCards.length >= 3) {
    return evaluateBestHand([...holeCards, ...communityCards])?.nameVi ?? null;
  }
  const [a, b] = holeCards;
  if (a.rank === b.rank) {
    return `Đôi tẩy ${formatRank(a.rank)}`;
  }
  if (a.suit === b.suit) {
    return `Đồng chất ${formatRank(a.rank)}${formatRank(b.rank)}`;
  }
  return `Bài cao ${formatRank(Math.max(a.rank, b.rank) as Card['rank'])}`;
}

export function PokerBoard({
  state,
  players,
  mySeatId,
  phaseStatus,
  theme,
  dispatchAction,
}: GameBoardProps<PokerState, PokerAction, PokerConfig>) {
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showRankings, setShowRankings] = useState(false);

  const isPlaying = phaseStatus.status === 'playing';
  const activeSeatId = phaseStatus.activeSeatIds[0] ?? null;
  const isMyTurn = isPlaying && activeSeatId === mySeatId;

  const myPlayer = state.players.find((p) => p.seatId === mySeatId);
  const raiseBounds = isMyTurn && state.stage === 'betting' ? getRaiseBounds(state, mySeatId) : null;
  const [raiseAmount, setRaiseAmount] = useState<number>(raiseBounds?.minTotalBet ?? state.bigBlind);

  useEffect(() => {
    if (raiseBounds) {
      setRaiseAmount(raiseBounds.minTotalBet);
    }
  }, [raiseBounds?.minTotalBet, raiseBounds?.maxTotalBet, state.turnIndex, state.street]);

  async function sendAction(action: PokerAction) {
    if (pendingAction !== null) return;
    setPendingAction(action.type);
    setActionError(null);
    try {
      const res = await dispatchAction(action);
      if (!res.ok) {
        setActionError(res.reason ?? 'Không thể thực hiện hành động');
      }
    } finally {
      setPendingAction(null);
    }
  }

  const activePlayer = state.players.find((p) => p.seatId === activeSeatId);
  const toCall = myPlayer ? Math.max(0, state.currentBet - myPlayer.betThisStreet) : 0;
  const myHandName = myPlayer ? describeMyHand(myPlayer.holeCards, state.communityCards) : null;

  const statusText = !isPlaying
    ? phaseStatus.resultSummary ?? 'Trận đấu đã kết thúc.'
    : state.stage === 'hand_over'
      ? state.lastHandSummary?.message ?? 'Ván bài đã kết thúc.'
      : isMyTurn
        ? 'Tới lượt bạn! Chọn hành động phù hợp.'
        : `Đang chờ ${activePlayer?.displayName ?? 'người chơi'}...`;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 sm:gap-4">
      {/* Header status bar */}
      <BrutalCard variant="alt" elevation="md" className="p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
                Poker — Ván #{state.handNumber}
              </h2>
              <BrutalBadge tone="secondary">{STREET_LABELS_VI[state.street]}</BrutalBadge>
              <BrutalBadge tone="neutral">
                Mù {state.smallBlind}/{state.bigBlind}
              </BrutalBadge>
              <BrutalBadge tone="neutral">
                {LIMIT_LABELS_VI[state.config.bettingLimit]}
              </BrutalBadge>
            </div>
            <p className="mt-1 text-sm font-medium text-ink-muted">{statusText}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <BrutalButton
              type="button"
              variant="surface"
              size="sm"
              onClick={() => setShowRankings(true)}
            >
              Thứ tự bài
            </BrutalButton>

            <div className="flex items-center gap-2 rounded-md border-2 border-border bg-primary px-3 py-1.5 shadow-brutal-sm">
              <span className="text-xs font-bold uppercase tracking-wider text-primary-ink">
                Tổng Pot
              </span>
              <span className="font-mono text-lg font-bold text-primary-ink">
                {state.pot.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>
        </div>
      </BrutalCard>

      {/* Player seats */}
      <div
        className={cn(
          'grid grid-cols-1 gap-2.5 sm:grid-cols-2',
          state.players.length > 4 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
        )}
      >
        {state.players.map((p, idx) => {
          const meta = players.find((m) => m.seatId === p.seatId);
          const seatColor = getSeatColor(theme, p.seatIndex);
          const isMe = p.seatId === mySeatId;
          const isTurn = isPlaying && state.stage === 'betting' && activeSeatId === p.seatId;
          const isMatchWinner = phaseStatus.winnerSeatIds?.includes(p.seatId) ?? false;
          const isHandWinner =
            state.stage === 'hand_over' &&
            (state.lastHandSummary?.winners.some((w) => w.seatId === p.seatId) ?? false);

          const isDealer = idx === state.dealerIndex;
          const isSb = idx === state.sbIndex;
          const isBb = idx === state.bbIndex;
          const showCards = p.holeCards.length === 2;
          const showCardBacks = !showCards && !p.eliminated;

          return (
            <BrutalCard
              key={p.seatId}
              variant="surface"
              elevation={isTurn || isMatchWinner || isHandWinner ? 'lg' : 'sm'}
              className={cn(
                'flex flex-col justify-between gap-2.5 p-3 transition-transform',
                isTurn && 'ring-2 ring-accent ring-offset-2 ring-offset-bg',
                (p.folded || p.eliminated) && 'opacity-70'
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-border"
                    style={{ backgroundColor: seatColor }}
                  />
                  <span className="truncate font-display text-sm font-bold text-ink">
                    {p.displayName}
                  </span>
                </div>
                <div className="flex shrink-0 flex-wrap justify-end gap-1">
                  {isMe && <BrutalBadge tone="secondary">Bạn</BrutalBadge>}
                  {meta?.isBot && <BrutalBadge tone="neutral">Bot</BrutalBadge>}
                  {isDealer && <BrutalBadge tone="primary">D</BrutalBadge>}
                  {isSb && !isDealer && <BrutalBadge tone="neutral">SB</BrutalBadge>}
                  {isBb && <BrutalBadge tone="neutral">BB</BrutalBadge>}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Chip
                  </span>
                  <span className="font-mono text-base font-bold text-ink">
                    {p.chips.toLocaleString('vi-VN')}
                  </span>
                  {p.betThisStreet > 0 && (
                    <span className="font-mono text-xs font-semibold text-ink-muted">
                      Cược: {p.betThisStreet.toLocaleString('vi-VN')}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {showCards ? (
                    <>
                      <PlayingCard
                        card={p.holeCards[0]}
                        size="sm"
                        dimmed={p.folded}
                        highlight={isHandWinner}
                      />
                      <PlayingCard
                        card={p.holeCards[1]}
                        size="sm"
                        dimmed={p.folded}
                        highlight={isHandWinner}
                      />
                    </>
                  ) : showCardBacks ? (
                    <>
                      <PlayingCard faceDown size="sm" dimmed={p.folded} />
                      <PlayingCard faceDown size="sm" dimmed={p.folded} />
                    </>
                  ) : (
                    <BrutalBadge tone="danger">Hết chip</BrutalBadge>
                  )}
                </div>
              </div>

              <div className="flex min-h-[22px] items-center justify-between gap-1 border-t border-border/20 pt-1.5">
                <span className="truncate text-xs font-semibold text-ink-muted">
                  {p.eliminated
                    ? 'Đã bị loại'
                    : p.folded
                      ? 'Đã bỏ bài'
                      : p.lastActionLabel ?? 'Đang chờ'}
                </span>
                {isTurn && <BrutalBadge tone="warning">Lượt</BrutalBadge>}
                {(isHandWinner || isMatchWinner) && <BrutalBadge tone="success">Thắng</BrutalBadge>}
              </div>
            </BrutalCard>
          );
        })}
      </div>

      {/* Community cards & showdown area */}
      <BrutalCard variant="alt" elevation="md" className="p-4 sm:p-5">
        <div className="flex flex-col items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
            <span>Bài chung trên bàn</span>
            {state.currentBet > 0 && state.stage === 'betting' && (
              <BrutalBadge tone="primary">
                Mức cược hiện tại: {state.currentBet.toLocaleString('vi-VN')}
              </BrutalBadge>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            {[0, 1, 2, 3, 4].map((slotIdx) => (
              <PlayingCard
                key={slotIdx}
                card={state.communityCards[slotIdx]}
                size="md"
              />
            ))}
          </div>

          {state.stage === 'hand_over' && state.lastHandSummary && (
            <div className="mt-2 flex w-full flex-col items-center justify-between gap-3 rounded-md border-2 border-border bg-surface p-3 sm:flex-row">
              <div className="text-center text-sm font-bold text-ink sm:text-left">
                {state.lastHandSummary.message}
              </div>
              <BrutalButton
                type="button"
                variant="primary"
                size="md"
                disabled={pendingAction !== null || (myPlayer?.eliminated ?? true)}
                onClick={() => void sendAction({ type: 'next_hand' })}
                className="w-full shrink-0 sm:w-auto"
              >
                Chia ván tiếp theo
              </BrutalButton>
            </div>
          )}
        </div>
      </BrutalCard>

      {/* My hand & action controls */}
      {myPlayer && !myPlayer.eliminated && (
        <BrutalCard variant="surface" elevation="md" className="p-3.5 sm:p-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                {myPlayer.holeCards.length === 2 ? (
                  <>
                    <PlayingCard
                      card={myPlayer.holeCards[0]}
                      size="lg"
                      dimmed={myPlayer.folded}
                    />
                    <PlayingCard
                      card={myPlayer.holeCards[1]}
                      size="lg"
                      dimmed={myPlayer.folded}
                    />
                  </>
                ) : (
                  <>
                    <PlayingCard faceDown size="lg" dimmed />
                    <PlayingCard faceDown size="lg" dimmed />
                  </>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Bài của bạn
                </span>
                <span className="font-display text-base font-bold text-ink">
                  {myHandName ?? 'Đang chờ chia bài'}
                </span>
                <span className="font-mono text-sm font-semibold text-ink-muted">
                  Còn {myPlayer.chips.toLocaleString('vi-VN')} chip
                </span>
              </div>
            </div>

            {isMyTurn && state.stage === 'betting' && (
              <div className="flex flex-1 flex-col gap-2.5 md:max-w-lg">
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
                  <BrutalButton
                    type="button"
                    variant="danger"
                    size="md"
                    disabled={pendingAction !== null}
                    onClick={() => void sendAction({ type: 'fold' })}
                  >
                    Bỏ bài
                  </BrutalButton>

                  {toCall === 0 ? (
                    <BrutalButton
                      type="button"
                      variant="secondary"
                      size="md"
                      disabled={pendingAction !== null}
                      onClick={() => void sendAction({ type: 'check' })}
                    >
                      Xem (Check)
                    </BrutalButton>
                  ) : (
                    <BrutalButton
                      type="button"
                      variant="secondary"
                      size="md"
                      disabled={pendingAction !== null}
                      onClick={() => void sendAction({ type: 'call' })}
                    >
                      Theo {Math.min(myPlayer.chips, toCall).toLocaleString('vi-VN')}
                    </BrutalButton>
                  )}

                  {raiseBounds && state.config.bettingLimit === 'fixed-limit' && (
                    <BrutalButton
                      type="button"
                      variant="primary"
                      size="md"
                      disabled={pendingAction !== null}
                      onClick={() =>
                        void sendAction({ type: 'raise', amount: raiseBounds.minTotalBet })
                      }
                    >
                      {state.currentBet === 0 ? 'Cược' : 'Tố'}{' '}
                      {raiseBounds.minTotalBet.toLocaleString('vi-VN')}
                    </BrutalButton>
                  )}
                </div>

                {raiseBounds && state.config.bettingLimit !== 'fixed-limit' && (
                  <div className="flex flex-col gap-2 rounded-md border-2 border-border bg-surface-alt p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap gap-1.5">
                        <BrutalButton
                          type="button"
                          size="sm"
                          variant="surface"
                          onClick={() => setRaiseAmount(raiseBounds.minTotalBet)}
                        >
                          Tối thiểu
                        </BrutalButton>
                        <BrutalButton
                          type="button"
                          size="sm"
                          variant="surface"
                          onClick={() => {
                            const halfPot = state.currentBet + Math.floor(state.pot / 2);
                            setRaiseAmount(
                              Math.max(
                                raiseBounds.minTotalBet,
                                Math.min(raiseBounds.maxTotalBet, halfPot)
                              )
                            );
                          }}
                        >
                          1/2 Pot
                        </BrutalButton>
                        <BrutalButton
                          type="button"
                          size="sm"
                          variant="surface"
                          onClick={() => {
                            const fullPot = state.currentBet + state.pot;
                            setRaiseAmount(
                              Math.max(
                                raiseBounds.minTotalBet,
                                Math.min(raiseBounds.maxTotalBet, fullPot)
                              )
                            );
                          }}
                        >
                          Pot
                        </BrutalButton>
                        <BrutalButton
                          type="button"
                          size="sm"
                          variant="accent"
                          onClick={() => setRaiseAmount(raiseBounds.maxTotalBet)}
                        >
                          {raiseBounds.maxTotalBet === myPlayer.betThisStreet + myPlayer.chips
                            ? 'Tất tay'
                            : 'Tối đa'}
                        </BrutalButton>
                      </div>

                      <span className="font-mono text-sm font-bold text-ink">
                        {raiseAmount.toLocaleString('vi-VN')} chip
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        aria-label="Mức cược"
                        min={raiseBounds.minTotalBet}
                        max={raiseBounds.maxTotalBet}
                        step={raiseBounds.step}
                        value={raiseAmount}
                        onChange={(e) => setRaiseAmount(Number(e.target.value))}
                        className="h-2 flex-1 cursor-pointer accent-primary"
                      />
                      <BrutalButton
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={pendingAction !== null}
                        onClick={() => void sendAction({ type: 'raise', amount: raiseAmount })}
                      >
                        {state.currentBet === 0 ? 'Cược' : 'Tố'}{' '}
                        {raiseAmount.toLocaleString('vi-VN')}
                      </BrutalButton>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {actionError && (
            <div className="mt-3 rounded-md border-2 border-danger bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
              {actionError}
            </div>
          )}
        </BrutalCard>
      )}

      <BrutalModal
        open={showRankings}
        onClose={() => setShowRankings(false)}
        title="Thứ tự thắng các tay bài Poker"
        description="Xếp hạng từ mạnh nhất (1) đến yếu nhất (10). Khi cùng loại, người có bộ/lá cao hơn sẽ thắng."
        className="max-w-xl"
        footer={
          <div className="flex justify-end">
            <BrutalButton
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setShowRankings(false)}
            >
              Đóng
            </BrutalButton>
          </div>
        }
      >
        <div className="flex flex-col gap-2">
          {HAND_RANKINGS_GUIDE.map((item) => (
            <div
              key={item.order}
              className="flex flex-col gap-2 rounded-md border-2 border-border bg-surface-alt p-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <BrutalBadge tone={item.order <= 3 ? 'primary' : 'neutral'}>
                    #{item.order}
                  </BrutalBadge>
                  <span className="font-display text-sm font-bold text-ink">
                    {item.name}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-muted">{item.description}</p>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {item.sample.map((c, idx) => {
                  const isRed = c.suit === 'H' || c.suit === 'D';
                  return (
                    <span
                      key={idx}
                      className={cn(
                        'inline-flex h-8 min-w-[28px] items-center justify-center rounded border-2 border-border bg-surface px-1 font-mono text-xs font-bold shadow-brutal-sm',
                        isRed ? 'text-danger' : 'text-ink'
                      )}
                    >
                      {formatRank(c.rank)}
                      {formatSuitSymbol(c.suit)}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </BrutalModal>
    </div>
  );
}
