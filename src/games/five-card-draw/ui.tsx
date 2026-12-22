import { useEffect, useState } from 'react';
import { getSeatColor, type GameBoardProps } from '@/core';
import { BrutalBadge, BrutalButton, BrutalCard, BrutalModal, cn } from '@/shared/ui';
import {
  evaluateFiveCardHand,
  formatRank,
  formatSuitSymbol,
  getRaiseBounds,
  sanitizeFiveCardDrawConfig,
  type Card,
  type DrawAction,
  type DrawState,
} from './engine';
import { type BettingLimitMode, type FiveCardDrawConfig } from './manifest';

const STREET_LABELS_VI: Record<DrawState['street'], string> = {
  bet_1: 'Cược vòng 1',
  draw: 'Đổi bài',
  bet_2: 'Cược vòng 2',
  showdown: 'Lật bài',
};

const LIMIT_LABELS_VI: Record<BettingLimitMode, string> = {
  'no-limit': 'Không giới hạn',
  'pot-limit': 'Giới hạn Pot',
  'fixed-limit': 'Cố định',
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
  size?: 'xs' | 'sm' | 'md' | 'lg';
  highlight?: boolean;
  selected?: boolean;
  interactive?: boolean;
  onClick?: () => void;
}

function PlayingCard({
  card,
  faceDown = false,
  dimmed = false,
  size = 'md',
  highlight = false,
  selected = false,
  interactive = false,
  onClick,
}: PlayingCardProps) {
  const sizeClasses =
    size === 'xs'
      ? 'h-11 w-8 text-[11px]'
      : size === 'sm'
        ? 'h-14 w-10 text-xs'
        : size === 'lg'
          ? 'h-24 w-16 sm:h-28 sm:w-20 text-base sm:text-lg'
          : 'h-20 w-14 sm:h-24 sm:w-16 text-sm sm:text-base';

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
          <span className="font-display text-[0.7em] font-bold text-ink-muted">♠♥</span>
        </div>
      </div>
    );
  }

  const isRed = card.suit === 'H' || card.suit === 'D';
  const rankText = formatRank(card.rank);
  const suitSymbol = formatSuitSymbol(card.suit);
  const colorClass = isRed ? 'text-danger' : 'text-ink';

  const cardInner = (
    <>
      {size === 'xs' || size === 'sm' ? (
        <>
          <span className="font-mono font-bold leading-none tracking-tight">{rankText}</span>
          <span className="text-[1.15em] leading-none">{suitSymbol}</span>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between font-mono font-bold leading-none">
            <span>{rankText}</span>
            <span className="text-[0.85em]">{suitSymbol}</span>
          </div>
          <div className="flex items-center justify-center leading-none">
            <span className={size === 'lg' ? 'text-3xl' : 'text-2xl'}>{suitSymbol}</span>
          </div>
          <div className="flex rotate-180 items-center justify-between font-mono font-bold leading-none">
            <span>{rankText}</span>
            <span className="text-[0.85em]">{suitSymbol}</span>
          </div>
        </>
      )}
      {selected && (
        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full border-2 border-border bg-accent px-1.5 py-0.5 font-sans text-[10px] font-extrabold uppercase leading-none text-accent-ink shadow-brutal-sm">
          Đổi
        </span>
      )}
    </>
  );

  const commonClass = cn(
    'relative flex flex-col rounded-md border-2 border-border bg-surface shadow-brutal-sm select-none transition-transform duration-100',
    size === 'xs' || size === 'sm' ? 'items-center justify-center gap-0.5 p-0.5' : 'justify-between p-1.5',
    sizeClasses,
    colorClass,
    highlight && 'ring-2 ring-accent ring-offset-2 ring-offset-bg',
    selected && '-translate-y-2 ring-2 ring-accent ring-offset-2 ring-offset-bg',
    interactive && 'cursor-pointer hover:-translate-y-1',
    dimmed && 'opacity-45'
  );

  if (interactive && onClick) {
    return (
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`${selected ? 'Bỏ chọn đổi' : 'Chọn đổi'} ${rankText}${suitSymbol}`}
        onClick={onClick}
        className={commonClass}
      >
        {cardInner}
      </button>
    );
  }

  return (
    <div aria-label={`${rankText}${suitSymbol}`} className={commonClass}>
      {cardInner}
    </div>
  );
}

const STARTING_CHIPS_OPTIONS = [500, 1000, 2000, 5000] as const;
const ANTE_OPTIONS = [5, 10, 25, 50] as const;
const BETTING_LIMIT_OPTIONS: ReadonlyArray<{ value: BettingLimitMode; label: string }> = [
  { value: 'no-limit', label: 'Không giới hạn' },
  { value: 'pot-limit', label: 'Giới hạn Pot' },
  { value: 'fixed-limit', label: 'Cố định' },
];

export function FiveCardDrawConfigEditor({
  config,
  onChange,
  disabled,
}: {
  config: FiveCardDrawConfig;
  onChange: (next: FiveCardDrawConfig) => void;
  disabled: boolean;
}) {
  const safe = sanitizeFiveCardDrawConfig(config);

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
                  const maxAllowedAnte = Math.floor(chips / 10);
                  onChange({
                    ...safe,
                    startingChips: chips,
                    ante: Math.min(safe.ante, maxAllowedAnte),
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
          Tiền sàn (Ante)
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {ANTE_OPTIONS.map((anteVal) => {
            const active = safe.ante === anteVal;
            const tooHigh = anteVal > Math.floor(safe.startingChips / 10);
            return (
              <BrutalButton
                key={anteVal}
                type="button"
                size="sm"
                variant={active ? 'primary' : 'surface'}
                disabled={disabled || tooHigh}
                onClick={() => onChange({ ...safe, ante: anteVal })}
                className="font-mono text-xs"
              >
                {anteVal}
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
          Tăng tiền sàn mỗi 5 ván
        </span>
        <BrutalButton
          type="button"
          size="sm"
          variant={safe.anteEscalation ? 'secondary' : 'surface'}
          disabled={disabled}
          onClick={() => onChange({ ...safe, anteEscalation: !safe.anteEscalation })}
          className="text-xs"
        >
          {safe.anteEscalation ? 'Đang bật' : 'Đang tắt'}
        </BrutalButton>
      </div>
    </div>
  );
}

export function FiveCardDrawBoard({
  state,
  players,
  mySeatId,
  phaseStatus,
  theme,
  dispatchAction,
}: GameBoardProps<DrawState, DrawAction, FiveCardDrawConfig>) {
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showRankings, setShowRankings] = useState(false);
  const [selectedDiscards, setSelectedDiscards] = useState<number[]>([]);

  const isPlaying = phaseStatus.status === 'playing';
  const activeSeatId = phaseStatus.activeSeatIds[0] ?? null;
  const isMyTurn = isPlaying && activeSeatId === mySeatId;

  const myPlayer = state.players.find((p) => p.seatId === mySeatId);
  const raiseBounds =
    isMyTurn && state.stage === 'betting' ? getRaiseBounds(state, mySeatId) : null;
  const [raiseAmount, setRaiseAmount] = useState<number>(
    raiseBounds?.minTotalBet ?? state.minBet
  );

  useEffect(() => {
    if (raiseBounds) {
      setRaiseAmount(raiseBounds.minTotalBet);
    }
  }, [raiseBounds?.minTotalBet, raiseBounds?.maxTotalBet, state.turnIndex, state.street]);

  useEffect(() => {
    // Reset selected cards whenever turn or hand changes
    setSelectedDiscards([]);
  }, [state.handNumber, state.stage, state.turnIndex]);

  async function sendAction(action: DrawAction) {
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

  function toggleDiscardIndex(idx: number) {
    setSelectedDiscards((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  }

  const activePlayer = state.players.find((p) => p.seatId === activeSeatId);
  const toCall = myPlayer ? Math.max(0, state.currentBet - myPlayer.betThisStreet) : 0;
  const myEvaluation =
    myPlayer && myPlayer.holeCards.length === 5
      ? evaluateFiveCardHand(myPlayer.holeCards)
      : null;

  const statusText = !isPlaying
    ? phaseStatus.resultSummary ?? 'Trận đấu đã kết thúc.'
    : state.stage === 'hand_over'
      ? state.lastHandSummary?.message ?? 'Ván bài đã kết thúc.'
      : isMyTurn
        ? state.stage === 'drawing'
          ? 'Tới lượt đổi bài! Nhấn vào các lá muốn bỏ (hoặc giữ nguyên bài).'
          : 'Tới lượt bạn! Chọn hành động cược phù hợp.'
        : `Đang chờ ${activePlayer?.displayName ?? 'người chơi'}...`;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 sm:gap-4">
      {/* Header status bar */}
      <BrutalCard variant="alt" elevation="md" className="p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
                Five Card Draw — Ván #{state.handNumber}
              </h2>
              <BrutalBadge tone="secondary">{STREET_LABELS_VI[state.street]}</BrutalBadge>
              <BrutalBadge tone="neutral">Sàn {state.ante}</BrutalBadge>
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
          const isTurn =
            isPlaying &&
            (state.stage === 'betting' || state.stage === 'drawing') &&
            activeSeatId === p.seatId;
          const isMatchWinner = phaseStatus.winnerSeatIds?.includes(p.seatId) ?? false;
          const isHandWinner =
            state.stage === 'hand_over' &&
            (state.lastHandSummary?.winners.some((w) => w.seatId === p.seatId) ?? false);
          const isDealer = idx === state.dealerIndex;
          const showCards = p.holeCards.length === 5;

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

                <div className="flex items-center gap-1">
                  {p.eliminated ? (
                    <BrutalBadge tone="danger">Hết chip</BrutalBadge>
                  ) : showCards ? (
                    p.holeCards.map((c, cardIdx) => (
                      <PlayingCard
                        key={cardIdx}
                        card={c}
                        size="xs"
                        dimmed={p.folded}
                        highlight={isHandWinner}
                      />
                    ))
                  ) : (
                    [0, 1, 2, 3, 4].map((slotIdx) => (
                      <PlayingCard key={slotIdx} faceDown size="xs" dimmed={p.folded} />
                    ))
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

      {/* Center table info & hand-over banner */}
      <BrutalCard variant="alt" elevation="md" className="p-3.5 sm:p-4">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
            <span>Vòng hiện tại: {STREET_LABELS_VI[state.street]}</span>
            {state.currentBet > 0 && state.stage === 'betting' && (
              <BrutalBadge tone="primary">
                Mức cược hiện tại: {state.currentBet.toLocaleString('vi-VN')}
              </BrutalBadge>
            )}
            <BrutalBadge tone="neutral">Bộ bài còn {state.deck.length} lá</BrutalBadge>
          </div>

          {state.stage === 'hand_over' && state.lastHandSummary && (
            <div className="mt-1 flex w-full flex-col items-center justify-between gap-3 rounded-md border-2 border-border bg-surface p-3 sm:flex-row">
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
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Bài của bạn
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-base font-bold text-ink">
                    {myEvaluation?.nameVi ?? 'Đang chờ chia bài'}
                  </span>
                  <span className="font-mono text-sm font-semibold text-ink-muted">
                    • Còn {myPlayer.chips.toLocaleString('vi-VN')} chip
                  </span>
                </div>
              </div>

              {isMyTurn && state.stage === 'drawing' && (
                <BrutalBadge tone="accent">
                  Đã chọn đổi {selectedDiscards.length}/5 lá
                </BrutalBadge>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-2 sm:justify-start sm:gap-3">
              {myPlayer.holeCards.length === 5
                ? myPlayer.holeCards.map((card, idx) => (
                    <PlayingCard
                      key={idx}
                      card={card}
                      size="lg"
                      dimmed={myPlayer.folded}
                      interactive={isMyTurn && state.stage === 'drawing'}
                      selected={selectedDiscards.includes(idx)}
                      onClick={() => toggleDiscardIndex(idx)}
                    />
                  ))
                : [0, 1, 2, 3, 4].map((slotIdx) => (
                    <PlayingCard key={slotIdx} faceDown size="lg" dimmed />
                  ))}
            </div>

            {/* Draw phase controls */}
            {isMyTurn && state.stage === 'drawing' && (
              <div className="flex flex-wrap items-center gap-2 border-t border-border/20 pt-3">
                <BrutalButton
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={pendingAction !== null}
                  onClick={() =>
                    void sendAction({
                      type: 'draw',
                      discardIndices: [...selectedDiscards].sort((a, b) => a - b),
                    })
                  }
                >
                  {selectedDiscards.length === 0
                    ? 'Giữ nguyên bài (0 lá)'
                    : `Đổi ${selectedDiscards.length} lá đã chọn`}
                </BrutalButton>

                {selectedDiscards.length > 0 && (
                  <BrutalButton
                    type="button"
                    variant="surface"
                    size="md"
                    disabled={pendingAction !== null}
                    onClick={() => setSelectedDiscards([])}
                  >
                    Bỏ chọn tất cả
                  </BrutalButton>
                )}
              </div>
            )}

            {/* Betting phase controls */}
            {isMyTurn && state.stage === 'betting' && (
              <div className="flex flex-col gap-2.5 border-t border-border/20 pt-3">
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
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
        title="Thứ tự thắng các tay bài Five Card Draw"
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
                  <span className="font-display text-sm font-bold text-ink">{item.name}</span>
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
