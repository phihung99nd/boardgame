import { useState } from 'react';
import type { GameBoardProps } from '@/core';
import { BrutalBadge, BrutalButton, BrutalCard } from '@/shared/ui';
import { TARGET_SCORE, handPoints, type Card, type CardColor, type LieuAnNhieuAction, type LieuAnNhieuState } from './engine';
import type { LieuAnNhieuConfig } from './manifest';

const CARD_LABELS: Record<CardColor, { name: string; symbol: string; tone: string }> = {
  do: { name: 'Đỏ', symbol: '◆', tone: 'bg-accent text-accent-ink' },
  lam: { name: 'Lam', symbol: '●', tone: 'bg-secondary text-secondary-ink' },
  luc: { name: 'Lục', symbol: '▲', tone: 'bg-success text-primary-ink' },
  vang: { name: 'Vàng', symbol: '■', tone: 'bg-warning text-primary-ink' },
  tim: { name: 'Tím', symbol: '✦', tone: 'bg-primary text-primary-ink' },
};

function CardRow({ cards }: { cards: readonly Card[] }) {
  if (!cards.length) return <p className="text-sm text-ink-muted">Chưa có lá bài.</p>;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Các lá bài">
      {cards.map((card, index) => (
        <li key={`${card.color}-${index}`} className="flex min-w-[58px] flex-col items-center rounded-md border-2 border-border bg-surface px-3 py-2 text-ink shadow-brutal-sm">
          <span className="font-mono text-2xl font-bold">{card.value}</span>
          <span className={`rounded-md border-2 border-border px-1.5 py-0.5 text-sm font-semibold ${CARD_LABELS[card.color].tone}`}>
            {CARD_LABELS[card.color].symbol} {CARD_LABELS[card.color].name}
          </span>
        </li>
      ))}
    </ul>
  );
}

function describeMove(state: LieuAnNhieuState): string {
  const move = state.lastMove;
  if (!move) return 'Lật lá đầu tiên để bắt đầu lượt.';
  const name = state.players.find((p) => p.seatId === move.seatId)?.displayName ?? 'Người chơi';
  const card = move.card ? `${CARD_LABELS[move.card.color].name} ${move.card.value}` : '';
  switch (move.type) {
    case 'draw': return `${name} vừa lật ${card}.`;
    case 'bust': return `${name} lật trùng màu ${card} và bị nổ!`;
    case 'steal': return `${name} vừa hôi dãy bài và phải lật thêm.`;
    case 'bank': return `${name} đã dừng và nhận ${move.points} điểm.`;
    case 'complete': return `${name} đủ 5 màu, nhận ${move.points} điểm (gồm 5 điểm thưởng)!`;
  }
}

export function LieuAnNhieuBoard({ state, players, mySeatId, phaseStatus, theme, dispatchAction }:
  GameBoardProps<LieuAnNhieuState, LieuAnNhieuAction, LieuAnNhieuConfig>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeId = phaseStatus.activeSeatIds[0];
  const playing = phaseStatus.status === 'playing';
  const myTurn = playing && activeId === mySeatId;
  const active = state.players.find((p) => p.seatId === activeId);

  async function act(action: LieuAnNhieuAction) {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await dispatchAction(action);
      if (!result.ok) setError(result.reason ?? 'Không thể thực hiện nước đi.');
    } catch {
      setError('Không thể gửi nước đi. Vui lòng thử lại.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 pb-2">
      <BrutalCard variant="alt" className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">Liều Ăn Nhiều</h2>
          <BrutalBadge tone="primary">Đích: {TARGET_SCORE} điểm</BrutalBadge>
        </div>
        <p className="mt-2 text-sm font-semibold text-ink" aria-live="polite">
          {!playing ? phaseStatus.resultSummary ?? 'Ván chơi đã kết thúc.' : myTurn ? 'Tới lượt bạn!' : `Lượt của ${active?.displayName ?? 'người chơi'}.`}
        </p>
        <p className="mt-1 text-sm text-ink-muted" aria-live="polite">{describeMove(state)}</p>
      </BrutalCard>

      <BrutalCard className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-bold text-ink">Dãy bài trên bàn</h3>
          <BrutalBadge tone="secondary">Tạm tính: {handPoints(state.hand)} điểm</BrutalBadge>
        </div>
        <CardRow cards={state.hand} />
        {state.offer.length > 0 && (
          <div className="flex flex-col gap-2 rounded-md border-2 border-border bg-surface-alt p-3">
            <h4 className="font-bold text-ink">Dãy vừa nổ: {handPoints(state.offer)} điểm</h4>
            <CardRow cards={state.offer} />
            <p className="text-sm text-ink-muted">Hôi dãy này rồi lật thêm ít nhất một lá, hoặc bỏ qua để lật mới.</p>
          </div>
        )}
        <p className="text-sm text-ink-muted">Bộ bài còn {state.deck.length} lá. Đủ 5 màu: tự dừng và cộng 5 điểm.</p>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <BrutalButton size="lg" disabled={!myTurn || pending} onClick={() => void act({ type: 'draw' })}>
            {state.offer.length ? 'Bỏ qua và lật mới' : 'Lật bài'}
          </BrutalButton>
          {state.offer.length > 0 && (
            <BrutalButton variant="secondary" size="lg" disabled={!myTurn || pending} onClick={() => void act({ type: 'steal' })}>Hôi của</BrutalButton>
          )}
          <BrutalButton variant="surface" size="lg" disabled={!myTurn || pending || !state.hasDrawn || !state.hand.length} onClick={() => void act({ type: 'bank' })}>
            Dừng và ăn điểm
          </BrutalButton>
        </div>
        {error && <p role="alert" className="font-semibold text-ink">{error}</p>}
      </BrutalCard>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {state.players.map((player) => {
          const meta = players.find((p) => p.seatId === player.seatId);
          const seatColor = theme.seatColors[player.seatIndex];
          return (
            <BrutalCard key={player.seatId} elevation="sm" className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-border" style={{ backgroundColor: seatColor }} />
                <span className="font-bold text-ink">{player.displayName}</span>
                {player.seatId === mySeatId && <BrutalBadge>Bạn</BrutalBadge>}
                {meta?.isBot && <BrutalBadge>Bot</BrutalBadge>}
                {activeId === player.seatId && <BrutalBadge tone="warning">Đang đi</BrutalBadge>}
                {phaseStatus.winnerSeatIds?.includes(player.seatId) && <BrutalBadge tone="success">Thắng</BrutalBadge>}
              </div>
              <span className="font-mono font-bold text-ink">{player.score} / {TARGET_SCORE}</span>
            </BrutalCard>
          );
        })}
      </div>
    </div>
  );
}
