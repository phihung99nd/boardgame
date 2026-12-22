import { useState } from 'react';
import type { GameBoardProps } from '@/core';
import { BrutalBadge, BrutalButton, BrutalCard, cn } from '@/shared/ui';
import type { SandboxAction, SandboxState } from './engine';
import type { SandboxConfig } from './manifest';

function formatLastMoveMessage(state: SandboxState): string | null {
  if (!state.lastMove) {
    return null;
  }
  const actor = state.players.find((p) => p.seatId === state.lastMove?.seatId);
  const actorName = actor?.displayName ?? 'Người chơi';

  if (state.lastMove.actionType === 'use_bonus') {
    return `${actorName} vừa dùng lá thưởng bí mật (+${state.lastMove.points} điểm).`;
  }
  if (state.lastMove.actionType === 'roll') {
    return `${actorName} vừa tung xúc xắc (+${state.lastMove.points} điểm).`;
  }
  return `${actorName} vừa ghi thêm +${state.lastMove.points} điểm.`;
}

export function SandboxBoard({
  state,
  players,
  mySeatId,
  phaseStatus,
  theme,
  dispatchAction,
}: GameBoardProps<SandboxState, SandboxAction, SandboxConfig>) {
  const [pendingAction, setPendingAction] = useState<SandboxAction['type'] | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const isPlaying = phaseStatus.status === 'playing';
  const activeSeatId = phaseStatus.activeSeatIds[0] ?? null;
  const isMyTurn = isPlaying && activeSeatId === mySeatId;

  const myState = state.players.find((p) => p.seatId === mySeatId);
  const myBonusAvailable = myState?.bonusAvailable === true;
  const activePlayer = players.find((p) => p.seatId === activeSeatId);
  const lastMoveMessage = formatLastMoveMessage(state);

  async function handleAction(action: SandboxAction): Promise<void> {
    if (pendingAction !== null) {
      return;
    }
    setPendingAction(action.type);
    setActionError(null);
    try {
      const result = await dispatchAction(action);
      if (!result.ok) {
        setActionError(result.reason ?? 'Không thể thực hiện nước đi');
      }
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <BrutalCard variant="alt" elevation="md" className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
              Đua Chạm Mốc 10 Điểm
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              {isPlaying
                ? isMyTurn
                  ? 'Tới lượt bạn! Chọn tung xúc xắc hoặc dùng lá thưởng bí mật.'
                  : `Đang chờ lượt của ${activePlayer?.displayName ?? 'người chơi khác'}...`
                : phaseStatus.resultSummary ?? 'Ván đấu đã kết thúc.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <BrutalBadge tone="primary">Mục tiêu: {state.targetScore} điểm</BrutalBadge>
            <BrutalBadge tone="neutral">Vòng {state.round}</BrutalBadge>
          </div>
        </div>

        {lastMoveMessage && (
          <div className="mt-3 rounded-md border-2 border-border bg-surface px-3 py-2 text-sm font-medium text-ink">
            {lastMoveMessage}
          </div>
        )}
      </BrutalCard>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {state.players.map((playerState) => {
          const playerMeta = players.find((p) => p.seatId === playerState.seatId);
          const seatIndex = playerMeta?.seatIndex ?? playerState.seatIndex;
          const seatColor = theme.seatColors[seatIndex % theme.seatColors.length];
          const isMe = playerState.seatId === mySeatId;
          const isActive = isPlaying && activeSeatId === playerState.seatId;
          const isWinner = phaseStatus.winnerSeatIds?.includes(playerState.seatId) ?? false;
          const progressPercent = Math.min(
            100,
            Math.round((playerState.score / Math.max(1, state.targetScore)) * 100)
          );

          return (
            <BrutalCard
              key={playerState.seatId}
              variant="surface"
              elevation={isActive || isWinner ? 'lg' : 'md'}
              className={cn(
                'flex flex-col gap-3 p-4 transition-transform',
                isActive && 'ring-2 ring-accent ring-offset-2 ring-offset-bg'
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 rounded-full border-2 border-border"
                    style={{ backgroundColor: seatColor }}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-display text-base font-bold text-ink">
                        {playerState.displayName}
                      </span>
                      {isMe && <BrutalBadge tone="secondary">Bạn</BrutalBadge>}
                      {playerMeta?.isBot && <BrutalBadge tone="neutral">Bot</BrutalBadge>}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {isActive && <BrutalBadge tone="warning">Đang đi</BrutalBadge>}
                  {isWinner && <BrutalBadge tone="success">Thắng</BrutalBadge>}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Điểm hiện tại
                  </span>
                  <span className="font-mono text-lg font-bold text-ink">
                    {playerState.score} / {state.targetScore}
                  </span>
                </div>
                <div className="h-3.5 w-full overflow-hidden rounded-full border-2 border-border bg-surface-alt">
                  <div
                    className="h-full transition-all duration-200"
                    style={{
                      width: `${progressPercent}%`,
                      backgroundColor: seatColor,
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t-2 border-border pt-2.5 text-xs">
                <span className="font-bold text-ink-muted">Lá thưởng bí mật (+2):</span>
                {playerState.bonusAvailable === null ? (
                  <BrutalBadge tone="neutral">Bí mật</BrutalBadge>
                ) : playerState.bonusAvailable ? (
                  <BrutalBadge tone="success">Sẵn sàng</BrutalBadge>
                ) : (
                  <BrutalBadge tone="neutral">Đã dùng</BrutalBadge>
                )}
              </div>
            </BrutalCard>
          );
        })}
      </div>

      <BrutalCard variant="surface" elevation="md" className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-ink-muted">
            {isMyTurn
              ? 'Chọn một hành động cho lượt của bạn:'
              : isPlaying
                ? 'Hãy đợi đến lượt của bạn để thao tác.'
                : 'Trận đấu đã hoàn tất.'}
          </div>

          <div className="flex flex-wrap gap-3">
            <BrutalButton
              variant="primary"
              disabled={!isMyTurn || pendingAction !== null}
              onClick={() => void handleAction({ type: 'roll' })}
            >
              {pendingAction === 'roll' ? 'Đang tung...' : 'Tung xúc xắc (1–3 điểm)'}
            </BrutalButton>

            <BrutalButton
              variant="secondary"
              disabled={!isMyTurn || !myBonusAvailable || pendingAction !== null}
              onClick={() => void handleAction({ type: 'use_bonus' })}
            >
              {pendingAction === 'use_bonus' ? 'Đang dùng...' : 'Dùng lá thưởng (+2 điểm)'}
            </BrutalButton>
          </div>
        </div>

        {actionError && (
          <p className="mt-3 rounded-md border-2 border-border bg-danger px-3 py-2 text-xs font-bold text-danger-ink">
            {actionError}
          </p>
        )}
      </BrutalCard>
    </div>
  );
}
