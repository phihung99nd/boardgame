import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Bot,
  Box,
  Check,
  Copy,
  Crown,
  Globe,
  Lock,
  LogOut,
  MessageSquare,
  Play,
  Plus,
  Users,
  X,
} from 'lucide-react';
import {
  AVATARS,
  getSeatColor,
  getThemeById,
  type BotDifficulty,
  type ChatMessage,
  type GameManifest,
  type GameModule,
  type QuickReaction,
  type QuickReactionEmoji,
  type Room,
  type Seat,
} from '@/core';
import { gameRegistry } from '@/registry/game-registry';
import {
  BrutalBadge,
  BrutalButton,
  BrutalCard,
  cn,
} from '@/shared/ui';
import { RoomChat } from '@/app/components/RoomChat';
import { ThemeSwitcher } from '@/app/components/ThemeSwitcher';
import { useAppStore } from '@/app/store/useAppStore';

export interface LobbyViewProps {
  room: Room;
  seats: Seat[];
  onlineSeatIds: string[];
  mySeatId: string;
  manifests?: GameManifest[];
  selectedModule?: GameModule | null;
  messages: ChatMessage[];
  reactions?: QuickReaction[];
  busy?: boolean;
  errorMessage?: string | null;
  onSelectGame: (gameId: string) => void | Promise<void>;
  onUpdateConfig: (nextConfig: Record<string, unknown>) => void | Promise<void>;
  onTogglePublic: (isPublic: boolean) => void | Promise<void>;
  onToggleReady: () => void | Promise<void>;
  onAddBot: (difficulty: BotDifficulty) => void | Promise<void>;
  onRemoveBot: (botSeatId: string) => void | Promise<void>;
  onKickSeat: (targetSeatId: string) => void | Promise<void>;
  onStartMatch: () => void | Promise<void>;
  onLeaveRoom: () => void | Promise<void>;
  onSendMessage: (text: string) => void | Promise<void>;
  onSendReaction: (emoji: QuickReactionEmoji) => void | Promise<void>;
}

function getAvatarEmoji(avatarId: string): string {
  return AVATARS.find((item) => item.id === avatarId)?.emoji ?? '🎮';
}

function getDifficultyLabel(difficulty: BotDifficulty | null): string {
  return difficulty === 'easy' ? 'Dễ' : 'Thường';
}

export function LobbyView({
  room,
  seats,
  onlineSeatIds,
  mySeatId,
  manifests,
  selectedModule = null,
  messages,
  reactions = [],
  busy = false,
  errorMessage = null,
  onSelectGame,
  onUpdateConfig,
  onTogglePublic,
  onToggleReady,
  onAddBot,
  onRemoveBot,
  onKickSeat,
  onStartMatch,
  onLeaveRoom,
  onSendMessage,
  onSendReaction,
}: LobbyViewProps) {
  const themeId = useAppStore((state) => state.themeId);
  const theme = getThemeById(themeId);

  const [copied, setCopied] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const registryVersion = useSyncExternalStore(
    (onStoreChange) => gameRegistry.subscribe(onStoreChange),
    () => gameRegistry.getVersion(),
    () => 0
  );
  const catalog = useMemo(() => {
    void registryVersion;
    return manifests ?? gameRegistry.listManifests();
  }, [manifests, registryVersion]);

  const isHost = room.hostSeatId === mySeatId;
  const mySeat = seats.find((seat) => seat.id === mySeatId) ?? null;
  const onlineSet = useMemo(() => new Set(onlineSeatIds), [onlineSeatIds]);
  const seatByIndex = useMemo(() => {
    const map = new Map<number, Seat>();
    for (const seat of seats) {
      map.set(seat.seatIndex, seat);
    }
    return map;
  }, [seats]);

  const selectedManifest = room.selectedGameId
    ? (catalog.find((item) => item.id === room.selectedGameId) ?? null)
    : null;
  const missingSelectedGame =
    room.selectedGameId !== null && selectedManifest === null;

  const maxSeats = Math.max(
    selectedManifest?.maxPlayers ?? room.maxPlayers ?? 4,
    seats.length
  );
  const seatIndices = useMemo(
    () => Array.from({ length: maxSeats }, (_, idx) => idx),
    [maxSeats]
  );

  const botDifficulties: BotDifficulty[] =
    selectedManifest?.botDifficulties && selectedManifest.botDifficulties.length > 0
      ? selectedManifest.botDifficulties
      : ['easy', 'normal'];

  const canAddBot =
    isHost &&
    selectedManifest !== null &&
    selectedManifest.supportsBots &&
    seats.length < selectedManifest.maxPlayers;

  const startBlockedReason = useMemo((): string | null => {
    if (!selectedManifest) {
      return 'Chưa chọn game để bắt đầu ván.';
    }
    if (seats.length > selectedManifest.maxPlayers) {
      return `Số người hiện tại (${seats.length}) vượt quá giới hạn tối đa ${selectedManifest.maxPlayers} người của ${selectedManifest.name}. Hãy mời bớt người hoặc chọn game khác.`;
    }
    if (seats.length < selectedManifest.minPlayers) {
      return `Cần tối thiểu ${selectedManifest.minPlayers} người chơi (hiện có ${seats.length}).`;
    }
    const unreadyGuest = seats.find(
      (seat) => seat.id !== room.hostSeatId && !seat.isBot && !seat.isReady
    );
    if (unreadyGuest) {
      return `Đang chờ ${unreadyGuest.displayName} bấm Sẵn sàng.`;
    }
    return null;
  }, [selectedManifest, seats, room.hostSeatId]);

  const mergedConfig = useMemo(() => {
    if (!selectedManifest) {
      return room.gameConfig;
    }
    return {
      ...selectedManifest.defaultConfig,
      ...room.gameConfig,
    };
  }, [selectedManifest, room.gameConfig]);

  async function handleCopyInviteLink() {
    const inviteUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/room/${room.code}`
        : `/room/${room.code}`;
    try {
      await navigator.clipboard?.writeText(inviteUrl);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
    setCopied(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2_000);
  }

  const ConfigEditorComponent =
    selectedModule &&
    selectedManifest &&
    selectedModule.manifest.id === selectedManifest.id
      ? selectedModule.ConfigEditor
      : undefined;

  return (
    <div className="min-h-screen overflow-x-hidden bg-bg text-ink flex flex-col">
      <header className="border-b-[3px] border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-ink truncate">
              {room.name}
            </h1>
            <BrutalBadge tone="primary">
              <span className="font-mono tracking-[0.2em]">{room.code}</span>
            </BrutalBadge>
            <BrutalBadge tone={room.isPublic ? 'secondary' : 'neutral'}>
              {room.isPublic ? (
                <>
                  <Globe className="h-3 w-3" aria-hidden="true" />
                  <span>Công khai</span>
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>Riêng tư</span>
                </>
              )}
            </BrutalBadge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <BrutalButton
              variant="surface"
              size="sm"
              onClick={() => void handleCopyInviteLink()}
              className="min-h-[44px]"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-ink" aria-hidden="true" />
                  <span>Đã sao chép</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Sao chép link mời</span>
                </>
              )}
            </BrutalButton>

            {isHost ? (
              <BrutalButton
                variant="surface"
                size="sm"
                disabled={busy}
                onClick={() => void onTogglePublic(!room.isPublic)}
                className="min-h-[44px]"
              >
                {room.isPublic ? 'Đổi Riêng tư' : 'Đổi Công khai'}
              </BrutalButton>
            ) : null}

            <ThemeSwitcher />

            <BrutalButton
              variant="danger"
              size="sm"
              disabled={busy}
              onClick={() => void onLeaveRoom()}
              className="min-h-[44px]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Rời phòng</span>
            </BrutalButton>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-6 flex flex-col gap-5">
        {errorMessage ? (
          <BrutalCard
            variant="alt"
            elevation="sm"
            role="alert"
            className="border-danger p-4"
          >
            <p className="text-sm font-bold text-danger">{errorMessage}</p>
          </BrutalCard>
        ) : null}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left column: 4 seats + chat */}
          <div className="flex flex-col gap-5 lg:col-span-5">
            <section aria-labelledby="seats-heading" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="seats-heading"
                  className="flex items-center gap-2 font-display text-lg font-bold text-ink"
                >
                  <Users className="h-5 w-5" aria-hidden="true" />
                  <span>
                    Ghế người chơi ({seats.length}/
                    {selectedManifest?.maxPlayers ?? room.maxPlayers ?? 4})
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => setMobileChatOpen((prev) => !prev)}
                  className="inline-flex lg:hidden min-h-[44px] items-center gap-1.5 rounded-md border-2 border-border bg-surface-alt px-3 py-1.5 text-xs font-bold text-ink shadow-brutal-sm cursor-pointer"
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {mobileChatOpen ? 'Ẩn chat' : `Chat (${messages.length})`}
                  </span>
                </button>
              </div>

              <div className="flex flex-col gap-3">
                {seatIndices.map((seatIndex) => {
                  const seat = seatByIndex.get(seatIndex);
                  const seatColor = getSeatColor(theme, seatIndex);
                  const isSeatHost = seat?.id === room.hostSeatId;
                  const isSeatOnline = seat
                    ? seat.isBot || onlineSet.has(seat.id)
                    : false;
                  const isMe = seat?.id === mySeatId;

                  if (!seat) {
                    return (
                      <div
                        key={`empty-${seatIndex}`}
                        data-testid={`lobby-seat-${seatIndex}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-dashed border-border bg-surface-alt/70 p-3.5"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className="h-9 w-9 shrink-0 rounded-full border-2 border-border opacity-55"
                            style={{ backgroundColor: seatColor }}
                            aria-hidden="true"
                          />
                          <div>
                            <p className="text-sm font-bold text-ink-muted">
                              Ghế trống {seatIndex + 1}
                            </p>
                            <p className="text-xs text-ink-muted">
                              Chờ bạn bè vào bằng mã {room.code}
                            </p>
                          </div>
                        </div>

                        {canAddBot ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {botDifficulties.map((difficulty) => (
                              <BrutalButton
                                key={difficulty}
                                variant="secondary"
                                size="sm"
                                disabled={busy}
                                onClick={() => void onAddBot(difficulty)}
                                className="min-h-[40px]"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  Thêm Bot ({getDifficultyLabel(difficulty)})
                                </span>
                              </BrutalButton>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    );
                  }

                  return (
                    <BrutalCard
                      key={seat.id}
                      data-testid={`lobby-seat-${seatIndex}`}
                      elevation="md"
                      className="overflow-hidden"
                    >
                      <div
                        className="h-2 w-full border-b-2 border-border"
                        style={{ backgroundColor: seatColor }}
                        aria-hidden="true"
                      />
                      <div className="flex items-center justify-between gap-3 p-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <span
                              className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-border text-xl shadow-brutal-sm"
                              style={{ backgroundColor: seatColor }}
                              aria-hidden="true"
                            >
                              {getAvatarEmoji(seat.avatarId)}
                            </span>
                            <span
                              title={isSeatOnline ? 'Trực tuyến' : 'Mất kết nối'}
                              className={cn(
                                'absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-border',
                                isSeatOnline ? 'bg-success' : 'bg-ink-muted'
                              )}
                            />
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate font-display text-sm sm:text-base font-bold text-ink">
                                {seat.displayName}
                              </span>
                              {isMe ? (
                                <BrutalBadge tone="neutral">Bạn</BrutalBadge>
                              ) : null}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              {isSeatHost ? (
                                <BrutalBadge tone="primary">
                                  <Crown className="h-3 w-3" aria-hidden="true" />
                                  <span>Chủ phòng</span>
                                </BrutalBadge>
                              ) : null}

                              {seat.isBot ? (
                                <BrutalBadge tone="secondary">
                                  <Bot className="h-3 w-3" aria-hidden="true" />
                                  <span>
                                    BOT · {getDifficultyLabel(seat.botDifficulty)}
                                  </span>
                                </BrutalBadge>
                              ) : null}

                              {seat.isTempReplacement ? (
                                <BrutalBadge tone="warning">Tạm thời</BrutalBadge>
                              ) : null}

                              {!isSeatHost ? (
                                <BrutalBadge
                                  tone={seat.isReady || seat.isBot ? 'success' : 'neutral'}
                                >
                                  {seat.isReady || seat.isBot
                                    ? 'Sẵn sàng'
                                    : 'Chưa sẵn sàng'}
                                </BrutalBadge>
                              ) : null}

                              {!seat.isBot ? (
                                <span className="text-[11px] font-semibold text-ink-muted">
                                  {isSeatOnline ? 'Trực tuyến' : 'Mất kết nối'}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {isHost && !isMe ? (
                          <BrutalButton
                            variant="surface"
                            size="icon"
                            disabled={busy}
                            aria-label={
                              seat.isBot
                                ? `Xóa bot ${seat.displayName}`
                                : `Mời ${seat.displayName} ra khỏi phòng`
                            }
                            title={seat.isBot ? 'Xóa Bot' : 'Mời ra khỏi phòng'}
                            onClick={() =>
                              void (seat.isBot
                                ? onRemoveBot(seat.id)
                                : onKickSeat(seat.id))
                            }
                            className="shrink-0 shadow-brutal-sm hover:bg-danger hover:text-danger-ink"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </BrutalButton>
                        ) : null}
                      </div>
                    </BrutalCard>
                  );
                })}
              </div>
            </section>

            <div className={cn(mobileChatOpen ? 'block' : 'hidden lg:block')}>
              <RoomChat
                messages={messages}
                reactions={reactions}
                mySeatId={mySeatId}
                onSendMessage={onSendMessage}
                onSendReaction={onSendReaction}
              />
            </div>
          </div>

          {/* Right column: Selected game, catalog, config, start/ready */}
          <div className="flex flex-col gap-5 lg:col-span-7">
            <BrutalCard elevation="lg" className="p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-sans font-bold uppercase tracking-wider text-ink-muted">
                    Trò chơi đã chọn
                  </span>
                  <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink">
                    {selectedManifest ? selectedManifest.name : 'Chưa chọn game'}
                  </h2>
                  {selectedManifest ? (
                    <p className="mt-1 text-sm text-ink-muted">
                      {selectedManifest.shortDescription}
                    </p>
                  ) : (
                    <p className="mt-1 text-sm text-ink-muted">
                      {missingSelectedGame
                        ? 'Trò chơi trước đó không còn trong hệ thống. Chủ phòng hãy chọn một trò chơi khác bên dưới.'
                        : isHost
                          ? 'Hãy chọn một tựa boardgame từ danh mục bên dưới để mở ván.'
                          : 'Đang chờ Chủ phòng chọn tựa boardgame.'}
                    </p>
                  )}
                </div>

                {selectedManifest ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedManifest.renderMode === '3d' ? (
                      <BrutalBadge tone="accent">
                        <Box className="h-3 w-3" aria-hidden="true" />
                        <span>3D</span>
                      </BrutalBadge>
                    ) : null}
                    {selectedManifest.supportsBots ? (
                      <BrutalBadge tone="secondary">
                        <Bot className="h-3 w-3" aria-hidden="true" />
                        <span>Bot AI</span>
                      </BrutalBadge>
                    ) : null}
                    {selectedManifest.isInternalDemo ? (
                      <BrutalBadge tone="warning">Demo</BrutalBadge>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {selectedManifest && selectedManifest.rulesSummary.length > 0 ? (
                <div className="rounded-md border-2 border-border bg-surface-alt p-3.5">
                  <h3 className="text-xs font-sans font-bold uppercase tracking-wider text-ink">
                    Tóm tắt luật chơi
                  </h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">
                    {selectedManifest.rulesSummary.map((rule, index) => (
                      <li key={index}>{rule}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {ConfigEditorComponent ? (
                <div className="rounded-md border-2 border-border bg-bg p-3.5">
                  <h3 className="mb-2 text-xs font-sans font-bold uppercase tracking-wider text-ink">
                    Tùy chỉnh luật riêng
                  </h3>
                  <ConfigEditorComponent
                    config={mergedConfig}
                    onChange={(next) => void onUpdateConfig(next)}
                    disabled={!isHost || busy}
                  />
                </div>
              ) : null}

              <div className="border-t-2 border-border pt-4 flex flex-col gap-2.5">
                {isHost ? (
                  <>
                    <BrutalButton
                      variant="primary"
                      size="lg"
                      disabled={busy || startBlockedReason !== null}
                      onClick={() => void onStartMatch()}
                      className="w-full"
                    >
                      <Play className="h-5 w-5" aria-hidden="true" />
                      <span>Bắt đầu ván</span>
                    </BrutalButton>
                    {startBlockedReason ? (
                      <p
                        role="status"
                        className="text-xs sm:text-sm font-semibold text-ink-muted"
                      >
                        {startBlockedReason}
                      </p>
                    ) : (
                      <p className="text-xs sm:text-sm font-semibold text-ink-muted">
                        Tất cả điều kiện đã sẵn sàng. Bấm để vào bàn chơi!
                      </p>
                    )}
                  </>
                ) : (
                  <BrutalButton
                    variant={mySeat?.isReady ? 'surface' : 'primary'}
                    size="lg"
                    disabled={busy || !mySeat}
                    onClick={() => void onToggleReady()}
                    className="w-full"
                  >
                    <Check className="h-5 w-5" aria-hidden="true" />
                    <span>{mySeat?.isReady ? 'Hủy sẵn sàng' : 'Sẵn sàng'}</span>
                  </BrutalButton>
                )}
              </div>
            </BrutalCard>

            <section aria-labelledby="lobby-catalog-heading" className="flex flex-col gap-3">
              <h2
                id="lobby-catalog-heading"
                className="font-display text-lg font-bold text-ink"
              >
                Danh mục trò chơi ({catalog.length})
              </h2>

              {catalog.length === 0 ? (
                <BrutalCard variant="alt" elevation="sm" className="p-5">
                  <p className="text-sm font-bold text-ink">Chưa chọn game</p>
                  <p className="mt-1 text-sm text-ink-muted">
                    Hiện chưa có module game nào được nạp trong thư mục{' '}
                    <code className="font-mono text-xs">src/games/</code>.
                  </p>
                </BrutalCard>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {catalog.map((game) => {
                    const isSelected = selectedManifest?.id === game.id;
                    return (
                      <button
                        key={game.id}
                        type="button"
                        disabled={!isHost || busy}
                        aria-pressed={isSelected}
                        onClick={() => void onSelectGame(game.id)}
                        className={cn(
                          'flex flex-col justify-between gap-2.5 rounded-lg border-2 border-border p-4 text-left transition-transform duration-100',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
                          isHost
                            ? 'cursor-pointer hover:-translate-x-0.5 hover:-translate-y-0.5'
                            : 'cursor-default',
                          isSelected
                            ? 'bg-primary text-primary-ink shadow-brutal'
                            : 'bg-surface text-ink shadow-brutal-sm'
                        )}
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {game.renderMode === '3d' ? (
                              <BrutalBadge tone="accent">
                                <Box className="h-3 w-3" aria-hidden="true" />
                                <span>3D</span>
                              </BrutalBadge>
                            ) : null}
                            {game.supportsBots ? (
                              <BrutalBadge tone="secondary">
                                <Bot className="h-3 w-3" aria-hidden="true" />
                                <span>Bot AI</span>
                              </BrutalBadge>
                            ) : null}
                            {game.isInternalDemo ? (
                              <BrutalBadge tone="warning">Demo</BrutalBadge>
                            ) : null}
                          </div>

                          <h3 className="mt-2 font-display text-base font-bold">
                            {game.name}
                          </h3>
                          <p
                            className={cn(
                              'mt-1 text-xs leading-relaxed',
                              isSelected ? 'text-primary-ink/85' : 'text-ink-muted'
                            )}
                          >
                            {game.shortDescription}
                          </p>
                        </div>

                        <div
                          className={cn(
                            'flex flex-wrap items-center gap-3 border-t-2 border-border pt-2 text-xs font-bold font-mono',
                            isSelected ? 'text-primary-ink' : 'text-ink-muted'
                          )}
                        >
                          <span>
                            {game.minPlayers}–{game.maxPlayers} người
                          </span>
                          <span>~{game.estimatedMinutes} phút</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
