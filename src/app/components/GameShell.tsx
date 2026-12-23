import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  ArrowLeft,
  Bot,
  Box,
  Clock,
  LogOut,
  MessageSquare,
  RotateCcw,
  Trophy,
  X,
} from 'lucide-react';
import {
  getSeatColor,
  getThemeById,
  type ChatMessage,
  type GameBoardProps,
  type GameManifest,
  type GamePhaseStatus,
  type GamePlayer,
  type QuickReaction,
  type QuickReactionEmoji,
  type Seat,
} from '@/core';
import { BrutalBadge, BrutalButton, BrutalCard, cn } from '@/shared/ui';
import { GameErrorBoundary } from '@/app/components/GameErrorBoundary';
import { RoomChat } from '@/app/components/RoomChat';
import { ThemeSwitcher } from '@/app/components/ThemeSwitcher';
import { useAppStore } from '@/app/store/useAppStore';

const HUMAN_TURN_TOTAL_MS = 30_000;
const HUMAN_TURN_WARNING_SECONDS = 10;

export interface GameShellProps<
  TState = unknown,
  TAction = unknown,
  TConfig = Record<string, unknown>,
> {
  manifest: GameManifest<TConfig>;
  BoardComponent: ComponentType<GameBoardProps<TState, TAction, TConfig>>;
  gameState: TState;
  seats: Seat[];
  onlineSeatIds: string[];
  mySeatId: string;
  hostSeatId: string;
  config: TConfig;
  phaseStatus: GamePhaseStatus;
  moduleError?: string | null;
  errorResetKey?: string | number;
  messages: ChatMessage[];
  reactions?: QuickReaction[];
  busy?: boolean;
  dispatchAction: (action: TAction) => Promise<{ ok: boolean; reason?: string }>;
  onReplay: () => void | Promise<void>;
  onReturnToLobby: () => void | Promise<void>;
  onLeaveRoom: () => void | Promise<void>;
  onSendMessage: (text: string) => void | Promise<void>;
  onSendReaction: (emoji: QuickReactionEmoji) => void | Promise<void>;
}

export function GameShell<
  TState = unknown,
  TAction = unknown,
  TConfig = Record<string, unknown>,
>({
  manifest,
  BoardComponent,
  gameState,
  seats,
  onlineSeatIds,
  mySeatId,
  hostSeatId,
  config,
  phaseStatus,
  moduleError = null,
  errorResetKey,
  messages,
  reactions = [],
  busy = false,
  dispatchAction,
  onReplay,
  onReturnToLobby,
  onLeaveRoom,
  onSendMessage,
  onSendReaction,
}: GameShellProps<TState, TAction, TConfig>) {
  const themeId = useAppStore((state) => state.themeId);
  const theme = getThemeById(themeId);

  const [chatOpen, setChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hideResultOverlay, setHideResultOverlay] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);
  const prevMessageCountRef = useRef(messages.length);

  const isHost = hostSeatId === mySeatId;
  const is3D = manifest.renderMode === '3d';
  const onlineSet = useMemo(() => new Set(onlineSeatIds), [onlineSeatIds]);

  const sortedSeats = useMemo(
    () => [...seats].sort((a, b) => a.seatIndex - b.seatIndex),
    [seats]
  );

  const players: GamePlayer[] = useMemo(
    () =>
      sortedSeats.map((seat) => ({
        seatId: seat.id,
        seatIndex: seat.seatIndex,
        displayName: seat.displayName,
        avatarId: seat.avatarId,
        isBot: seat.isBot,
        ...(seat.botDifficulty ? { botDifficulty: seat.botDifficulty } : {}),
      })),
    [sortedSeats]
  );

  const activeHumanSeat = useMemo(() => {
    if (phaseStatus.status !== 'playing' || !manifest.supportsBots) {
      return null;
    }
    for (const activeSeatId of phaseStatus.activeSeatIds) {
      const seat = seats.find((item) => item.id === activeSeatId && !item.isBot);
      if (seat) {
        return seat;
      }
    }
    return null;
  }, [phaseStatus.status, phaseStatus.activeSeatIds, manifest.supportsBots, seats]);

  useEffect(() => {
    setCountdownSeconds(null);
    if (!activeHumanSeat) {
      return;
    }

    const deadline = Date.now() + HUMAN_TURN_TOTAL_MS;
    const silentMs = Math.max(
      0,
      HUMAN_TURN_TOTAL_MS - HUMAN_TURN_WARNING_SECONDS * 1000
    );
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setCountdownSeconds(remaining <= HUMAN_TURN_WARNING_SECONDS ? remaining : null);
    };

    const silentTimerId = setTimeout(() => {
      updateRemaining();
      intervalId = setInterval(updateRemaining, 250);
    }, silentMs);

    return () => {
      clearTimeout(silentTimerId);
      if (intervalId !== null) {
        clearInterval(intervalId);
      }
    };
  }, [activeHumanSeat?.id, phaseStatus.status, gameState]);

  useEffect(() => {
    const prevCount = prevMessageCountRef.current;
    if (messages.length > prevCount && !chatOpen) {
      setUnreadCount((count) => count + (messages.length - prevCount));
    }
    prevMessageCountRef.current = messages.length;
  }, [messages.length, chatOpen]);

  useEffect(() => {
    if (phaseStatus.status === 'finished') {
      setHideResultOverlay(false);
    }
  }, [phaseStatus.status]);

  const winnerSeats = useMemo(() => {
    const ids = new Set(phaseStatus.winnerSeatIds ?? []);
    return sortedSeats.filter((seat) => ids.has(seat.id));
  }, [phaseStatus.winnerSeatIds, sortedSeats]);

  const latestReaction = reactions.length > 0 ? reactions[reactions.length - 1] : null;

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-bg text-ink">
      {/* Compact Neo-Brutalism top bar (h-14) */}
      <header className="h-14 shrink-0 border-b-[3px] border-border bg-surface px-2.5 sm:px-4">
        <div className="flex h-full items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate font-display text-sm sm:text-base font-bold tracking-tight text-ink">
              {manifest.name}
            </h1>
            {is3D ? (
              <BrutalBadge tone="accent" className="hidden sm:inline-flex">
                <Box className="h-3 w-3" aria-hidden="true" />
                <span>3D</span>
              </BrutalBadge>
            ) : null}
          </div>

          {/* Seat turn indicators */}
          <div
            aria-label="Danh sách lượt người chơi"
            className="hidden md:flex items-center gap-1.5 min-w-0 overflow-x-auto py-1"
          >
            {sortedSeats.map((seat) => {
              const isActive = phaseStatus.activeSeatIds.includes(seat.id);
              const isOnline = seat.isBot || onlineSet.has(seat.id);
              const seatColor = getSeatColor(theme, seat.seatIndex);

              return (
                <div
                  key={seat.id}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border-2 border-border px-2.5 py-1 text-xs font-bold whitespace-nowrap',
                    isActive
                      ? 'bg-primary text-primary-ink shadow-brutal-sm'
                      : 'bg-surface-alt text-ink opacity-85'
                  )}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-full border border-border"
                    style={{ backgroundColor: seatColor }}
                    aria-hidden="true"
                  />
                  {seat.isBot ? (
                    <Bot className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : null}
                  <span className="max-w-[84px] truncate">{seat.displayName}</span>
                  {!seat.isBot ? (
                    <span
                      title={isOnline ? 'Trực tuyến' : 'Mất kết nối'}
                      className={cn(
                        'h-2 w-2 rounded-full border border-border',
                        isOnline ? 'bg-success' : 'bg-ink-muted'
                      )}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <BrutalButton
              variant={chatOpen ? 'secondary' : 'surface'}
              size="sm"
              aria-label="Mở trò chuyện phòng"
              aria-expanded={chatOpen}
              onClick={() => {
                setChatOpen((prev) => {
                  const next = !prev;
                  if (next) setUnreadCount(0);
                  return next;
                });
              }}
              className="relative min-h-[40px] px-2.5 shadow-brutal-sm"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Chat</span>
              {unreadCount > 0 && !chatOpen ? (
                <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full border border-border bg-accent px-1 font-mono text-[10px] font-bold text-accent-ink">
                  {unreadCount}
                </span>
              ) : null}
            </BrutalButton>

            <ThemeSwitcher />

            {isHost ? (
              <BrutalButton
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => void onReturnToLobby()}
                className="min-h-[40px] px-2.5 shadow-brutal-sm"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Về phòng chờ</span>
              </BrutalButton>
            ) : null}

            <BrutalButton
              variant="danger"
              size="sm"
              disabled={busy}
              aria-label="Rời phòng"
              onClick={() => void onLeaveRoom()}
              className="min-h-[40px] px-2.5 shadow-brutal-sm"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className={cn(isHost ? 'hidden lg:inline' : 'hidden sm:inline')}>
                Rời phòng
              </span>
            </BrutalButton>
          </div>
        </div>
      </header>

      {/* Main play viewport */}
      <main className="relative flex-1 min-h-0 pt-2">
        {moduleError ? (
          <div
            role="alert"
            className="absolute inset-x-3 top-3 z-30 flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-border bg-danger px-4 py-2.5 text-sm font-bold text-danger-ink shadow-brutal"
          >
            <span className="min-w-0 break-words">
              Lỗi logic trò chơi: {moduleError}
            </span>
            {isHost ? (
              <BrutalButton
                variant="surface"
                size="sm"
                onClick={() => void onReturnToLobby()}
                className="shrink-0 shadow-brutal-sm"
              >
                Về phòng chờ
              </BrutalButton>
            ) : null}
          </div>
        ) : null}

        {countdownSeconds !== null && activeHumanSeat ? (
          <div
            role="status"
            aria-live="polite"
            data-testid="turn-timeout-countdown"
            className={cn(
              'pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 inline-flex items-center gap-2 rounded-full border-2 border-border px-3.5 py-1.5 text-xs sm:text-sm font-bold whitespace-nowrap shadow-brutal',
              countdownSeconds <= 5
                ? 'bg-danger text-danger-ink'
                : 'bg-warning text-ink'
            )}
          >
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {activeHumanSeat.id === mySeatId
                ? `Hết giờ sau ${countdownSeconds}s — sắp tự đi thay bạn`
                : `${activeHumanSeat.displayName} • Tự đi sau ${countdownSeconds}s`}
            </span>
          </div>
        ) : null}

        {latestReaction ? (
          <div
            aria-live="polite"
            className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full border-2 border-border bg-surface px-3 py-1 text-xs font-bold text-ink shadow-brutal-sm"
          >
            <span className="text-base" aria-hidden="true">
              {latestReaction.emoji}
            </span>
            <span>{latestReaction.displayName}</span>
          </div>
        ) : null}

        <div
          data-testid="game-board-container"
          className={
            is3D
              ? 'w-full h-full overflow-hidden touch-none'
              : 'w-full h-full overflow-auto'
          }
        >
          <GameErrorBoundary
            gameName={manifest.name}
            isHost={isHost}
            onReturnToLobby={() => void onReturnToLobby()}
            onLeaveRoom={() => void onLeaveRoom()}
            resetKey={errorResetKey}
          >
            <BoardComponent
              state={gameState}
              players={players}
              mySeatId={mySeatId}
              phaseStatus={phaseStatus}
              config={config}
              isHost={isHost}
              theme={theme}
              dispatchAction={dispatchAction}
            />
          </GameErrorBoundary>
        </div>

        {/* Finished result overlay */}
        {phaseStatus.status === 'finished' && !hideResultOverlay ? (
          <div className="fixed inset-x-4 bottom-4 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 z-30 w-auto sm:w-full sm:max-w-md">
            <BrutalCard elevation="lg" className="p-5 sm:p-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-border bg-primary text-primary-ink shadow-brutal-sm">
                <Trophy className="h-6 w-6" aria-hidden="true" />
              </div>

              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-ink">
                Kết thúc ván chơi
              </h2>

              <p className="mt-1.5 text-sm font-semibold text-ink-muted">
                {phaseStatus.resultSummary ||
                  (winnerSeats.length > 0
                    ? `Chúc mừng ${winnerSeats.map((seat) => seat.displayName).join(', ')} chiến thắng!`
                    : 'Ván đấu kết thúc hòa!')}
              </p>

              {winnerSeats.length > 0 ? (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  {winnerSeats.map((seat) => (
                    <span
                      key={seat.id}
                      className="inline-flex items-center gap-1.5 rounded-full border-2 border-border bg-surface-alt px-3 py-1 text-xs font-bold text-ink shadow-brutal-sm"
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-border"
                        style={{ backgroundColor: getSeatColor(theme, seat.seatIndex) }}
                        aria-hidden="true"
                      />
                      <span>{seat.displayName}</span>
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {isHost ? (
                  <>
                    <BrutalButton
                      variant="primary"
                      disabled={busy}
                      onClick={() => void onReplay()}
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Chơi lại</span>
                    </BrutalButton>
                    <BrutalButton
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void onReturnToLobby()}
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>Về phòng chờ</span>
                    </BrutalButton>
                  </>
                ) : (
                  <p className="w-full text-xs font-semibold text-ink-muted">
                    Đang chờ Chủ phòng chọn chơi lại hoặc quay về phòng chờ.
                  </p>
                )}

                <BrutalButton
                  variant="surface"
                  size="sm"
                  onClick={() => setHideResultOverlay(true)}
                >
                  Xem lại bàn
                </BrutalButton>
              </div>
            </BrutalCard>
          </div>
        ) : null}

        {phaseStatus.status === 'finished' && hideResultOverlay ? (
          <div className="absolute bottom-4 right-4 z-30">
            <BrutalButton
              variant="primary"
              size="sm"
              onClick={() => setHideResultOverlay(false)}
            >
              <Trophy className="h-4 w-4" aria-hidden="true" />
              <span>Hiện kết quả</span>
            </BrutalButton>
          </div>
        ) : null}

        {/* Chat drawer */}
        {chatOpen ? (
          <div className="absolute right-3 top-3 z-40 w-[min(360px,calc(100vw-24px))]">
            <div className="mb-1 flex justify-end">
              <BrutalButton
                variant="surface"
                size="icon"
                aria-label="Đóng khung trò chuyện"
                onClick={() => setChatOpen(false)}
                className="min-h-[36px] min-w-[36px] shadow-brutal-sm"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </BrutalButton>
            </div>
            <RoomChat
              messages={messages}
              reactions={reactions}
              mySeatId={mySeatId}
              onSendMessage={onSendMessage}
              onSendReaction={onSendReaction}
            />
          </div>
        ) : null}
      </main>
    </div>
  );
}
