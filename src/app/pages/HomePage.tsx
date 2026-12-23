import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bot,
  Box,
  Compass,
  Dice5,
  DoorOpen,
  Plus,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  AVATARS,
  isValidRoomCode,
  normalizeRoomCode,
  validateNickname,
} from '@/core';
import { profileStorage } from '@/platform/profile/profile-storage';
import {
  SupabaseRoomService,
  type RoomService,
} from '@/platform/room/room-service';
import { isAdminModeEnabled } from '@/registry/game-config';
import { gameRegistry } from '@/registry/game-registry';
import {
  BrutalBadge,
  BrutalButton,
  BrutalCard,
  BrutalInput,
} from '@/shared/ui';
import { AvatarPicker } from '@/app/components/AvatarPicker';
import { SupabaseSetupBanner } from '@/app/components/SupabaseSetupBanner';
import { ThemeSwitcher } from '@/app/components/ThemeSwitcher';
import { useAppStore } from '@/app/store/useAppStore';

const defaultRoomService = new SupabaseRoomService();

export interface HomePageProps {
  roomService?: RoomService;
}

export function HomePage({ roomService = defaultRoomService }: HomePageProps) {
  const navigate = useNavigate();
  const profile = useAppStore((state) => state.profile);
  const setProfile = useAppStore((state) => state.setProfile);
  const tabSession = useAppStore((state) => state.tabSession);
  const setRoomSnapshot = useAppStore((state) => state.setRoomSnapshot);

  const [nickname, setNickname] = useState(profile?.nickname ?? '');
  const [avatarId, setAvatarId] = useState(profile?.avatarId ?? AVATARS[0].id);
  const [roomName, setRoomName] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [roomCodeInput, setRoomCodeInput] = useState('');

  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [roomCodeError, setRoomCodeError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'create' | 'join' | null>(null);

  const registryVersion = useSyncExternalStore(
    (onStoreChange) => gameRegistry.subscribe(onStoreChange),
    () => gameRegistry.getVersion(),
    () => 0
  );
  const manifests = useMemo(() => {
    void registryVersion;
    return gameRegistry.listManifests();
  }, [registryVersion]);

  function validateAndSaveProfile(): { nickname: string; avatarId: string } | null {
    const check = validateNickname(nickname);
    if (!check.valid) {
      setNicknameError(check.reason);
      return null;
    }

    setNicknameError(null);
    const nextProfile = { nickname: check.value, avatarId };
    setProfile(nextProfile);
    return nextProfile;
  }

  async function handleCreateRoom(event: FormEvent) {
    event.preventDefault();
    setActionError(null);

    const validProfile = validateAndSaveProfile();
    if (!validProfile) return;

    setBusyAction('create');
    try {
      const result = await roomService.createRoom({
        name: roomName.trim() || `Phòng của ${validProfile.nickname}`,
        isPublic,
        displayName: validProfile.nickname,
        avatarId: validProfile.avatarId,
        sessionId: tabSession.sessionId,
        sessionSecret: tabSession.sessionSecret,
      });

      setRoomSnapshot(result.room, result.seats);
      profileStorage.setActiveRoomCode(result.room.code);
      navigate(`/room/${result.room.code}`);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Không thể tạo phòng mới. Vui lòng thử lại.'
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleJoinByCode(event: FormEvent) {
    event.preventDefault();
    setActionError(null);

    const validProfile = validateAndSaveProfile();
    if (!validProfile) return;

    const normalizedCode = normalizeRoomCode(roomCodeInput);
    if (!isValidRoomCode(normalizedCode)) {
      setRoomCodeError(
        'Mã phòng phải gồm đúng 6 ký tự hợp lệ (không chứa 0, O, 1, I, L).'
      );
      return;
    }

    setRoomCodeError(null);
    setBusyAction('join');
    try {
      const result = await roomService.joinRoomByCode({
        code: normalizedCode,
        displayName: validProfile.nickname,
        avatarId: validProfile.avatarId,
        sessionId: tabSession.sessionId,
        sessionSecret: tabSession.sessionSecret,
      });

      setRoomSnapshot(result.room, result.seats);
      profileStorage.setActiveRoomCode(result.room.code);
      navigate(`/room/${result.room.code}`);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Không thể vào phòng. Vui lòng kiểm tra lại mã phòng.'
      );
    } finally {
      setBusyAction(null);
    }
  }

  function handleBrowseClick() {
    const check = validateNickname(nickname);
    if (check.valid) {
      setProfile({ nickname: check.value, avatarId });
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-bg text-ink">
      <header className="border-b-[3px] border-border bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-display text-lg sm:text-xl font-bold tracking-tight text-ink"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-md border-2 border-border bg-primary text-primary-ink shadow-brutal-sm">
              <Dice5 className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>Boardgame Hub</span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3" aria-label="Điều hướng chính">
            <Link
              to="/rooms"
              onClick={handleBrowseClick}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border-2 border-border bg-surface-alt px-3 py-2 text-xs sm:text-sm font-bold text-ink shadow-brutal-sm transition-transform duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Tìm phòng</span>
            </Link>
            {isAdminModeEnabled() ? (
              <Link
                to="/admin"
                aria-label="Quản trị game"
                title="Quản trị game"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border-2 border-border bg-surface-alt px-3 py-2 text-xs sm:text-sm font-bold text-ink shadow-brutal-sm transition-transform duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Quản trị</span>
              </Link>
            ) : null}
            <ThemeSwitcher />
          </nav>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <SupabaseSetupBanner />

        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <BrutalBadge tone="primary">Nhiều Người Chơi</BrutalBadge>
            <BrutalBadge tone="secondary">Không Cần Đăng Nhập</BrutalBadge>
            <BrutalBadge tone="accent">Hỗ Trợ Bot AI</BrutalBadge>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-ink">
            Tụ họp bạn bè, mở bàn boardgame trong vài giây
          </h1>
          <p className="max-w-2xl text-sm sm:text-base text-ink-muted leading-relaxed">
            Chọn tên hiển thị và avatar của bạn, sau đó tạo phòng mới, tham gia phòng công khai hoặc nhập mã phòng 6 ký tự từ bạn bè.
          </p>
        </section>

        {actionError ? (
          <BrutalCard
            variant="alt"
            elevation="sm"
            role="alert"
            className="border-danger p-4"
          >
            <p className="text-sm font-bold text-danger">{actionError}</p>
          </BrutalCard>
        ) : null}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <BrutalCard elevation="lg" className="p-5 sm:p-6 lg:col-span-7">
            <div className="mb-4 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-ink" aria-hidden="true" />
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                1. Hồ sơ người chơi
              </h2>
            </div>

            <div className="flex flex-col gap-5">
              <BrutalInput
                label="Tên hiển thị (Nickname)"
                placeholder="VD: Minh, Lan, Tùng..."
                value={nickname}
                error={nicknameError ?? undefined}
                hint="Tối đa 24 ký tự. Tự động lưu trên trình duyệt của bạn."
                onChange={(event) => {
                  setNickname(event.target.value);
                  if (nicknameError) setNicknameError(null);
                }}
              />

              <AvatarPicker value={avatarId} onChange={setAvatarId} />
            </div>
          </BrutalCard>

          <div className="flex flex-col gap-5 lg:col-span-5">
            <BrutalCard elevation="md" className="p-5">
              <h2 className="font-display text-lg font-bold">
                2. Tạo phòng mới
              </h2>
              <form onSubmit={handleCreateRoom} className="mt-3 flex flex-col gap-3">
                <BrutalInput
                  label="Tên phòng (tùy chọn)"
                  placeholder="VD: Kèo Cờ Cuối Tuần"
                  value={roomName}
                  onChange={(event) => setRoomName(event.target.value)}
                />

                <div>
                  <span className="mb-1.5 block text-xs font-sans font-bold uppercase tracking-wider text-ink">
                    Chế độ phòng
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={isPublic}
                      onClick={() => setIsPublic(true)}
                      className={
                        isPublic
                          ? 'min-h-[44px] rounded-md border-2 border-border bg-primary px-3 py-2 text-xs font-bold text-primary-ink shadow-brutal-sm cursor-pointer'
                          : 'min-h-[44px] rounded-md border-2 border-border bg-surface-alt px-3 py-2 text-xs font-semibold text-ink cursor-pointer'
                      }
                    >
                      Công khai
                    </button>
                    <button
                      type="button"
                      aria-pressed={!isPublic}
                      onClick={() => setIsPublic(false)}
                      className={
                        !isPublic
                          ? 'min-h-[44px] rounded-md border-2 border-border bg-secondary px-3 py-2 text-xs font-bold text-secondary-ink shadow-brutal-sm cursor-pointer'
                          : 'min-h-[44px] rounded-md border-2 border-border bg-surface-alt px-3 py-2 text-xs font-semibold text-ink cursor-pointer'
                      }
                    >
                      Riêng tư (chỉ mã)
                    </button>
                  </div>
                </div>

                <BrutalButton
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={busyAction !== null}
                  className="mt-1 w-full"
                >
                  <Plus className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {busyAction === 'create' ? 'Đang tạo phòng...' : 'Tạo phòng'}
                  </span>
                </BrutalButton>
              </form>
            </BrutalCard>

            <BrutalCard elevation="md" className="p-5">
              <h2 className="font-display text-lg font-bold">
                3. Vào bằng mã phòng
              </h2>
              <form onSubmit={handleJoinByCode} className="mt-3 flex flex-col gap-3">
                <BrutalInput
                  label="Mã phòng (6 ký tự)"
                  placeholder="VD: A7K9M2"
                  value={roomCodeInput}
                  error={roomCodeError ?? undefined}
                  className="font-mono font-bold uppercase tracking-[0.2em]"
                  onChange={(event) => {
                    setRoomCodeInput(event.target.value);
                    if (roomCodeError) setRoomCodeError(null);
                  }}
                />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <BrutalButton
                    type="submit"
                    variant="secondary"
                    disabled={busyAction !== null}
                  >
                    <DoorOpen className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {busyAction === 'join' ? 'Đang vào...' : 'Vào phòng'}
                    </span>
                  </BrutalButton>

                  <Link
                    to="/rooms"
                    onClick={handleBrowseClick}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border-2 border-border bg-surface px-4 py-2 text-sm font-bold text-ink shadow-brutal transition-transform duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5"
                  >
                    <Compass className="h-4 w-4" aria-hidden="true" />
                    <span>Tìm phòng công khai</span>
                  </Link>
                </div>
              </form>
            </BrutalCard>
          </div>
        </div>

        <section aria-labelledby="catalog-heading" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="catalog-heading"
              className="font-display text-xl sm:text-2xl font-bold tracking-tight"
            >
              Kho Boardgame Đã Nạp ({manifests.length})
            </h2>
          </div>

          {manifests.length === 0 ? (
            <BrutalCard variant="alt" elevation="sm" className="p-5">
              <p className="text-sm font-semibold text-ink">
                Chưa có module game nào trong thư mục <code className="font-mono text-xs">src/games/</code>.
              </p>
              <p className="mt-1 text-sm text-ink-muted">
                Hệ thống sẽ tự động phát hiện ngay khi có tựa boardgame mới được thêm vào.
              </p>
            </BrutalCard>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {manifests.map((game) => (
                <BrutalCard
                  key={game.id}
                  elevation="md"
                  className="flex flex-col justify-between gap-3 p-4"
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
                    <h3 className="mt-2 font-display text-lg font-bold text-ink">
                      {game.name}
                    </h3>
                    <p className="mt-1 text-sm text-ink-muted leading-relaxed">
                      {game.shortDescription}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 border-t-2 border-border pt-2.5 text-xs font-bold text-ink-muted">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      {game.minPlayers}–{game.maxPlayers} người
                    </span>
                    <span className="font-mono">~{game.estimatedMinutes} phút</span>
                  </div>
                </BrutalCard>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
