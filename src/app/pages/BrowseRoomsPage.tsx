import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Dice5,
  DoorOpen,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  AVATARS,
  validateNickname,
  type PublicRoomSummary,
} from '@/core';
import { profileStorage } from '@/platform/profile/profile-storage';
import {
  SupabaseRoomService,
  type RoomService,
} from '@/platform/room/room-service';
import { gameRegistry } from '@/registry/game-registry';
import {
  BrutalBadge,
  BrutalButton,
  BrutalCard,
  BrutalInput,
  BrutalModal,
} from '@/shared/ui';
import { AvatarPicker } from '@/app/components/AvatarPicker';
import { SupabaseSetupBanner } from '@/app/components/SupabaseSetupBanner';
import { ThemeSwitcher } from '@/app/components/ThemeSwitcher';
import { useAppStore } from '@/app/store/useAppStore';

const defaultRoomService = new SupabaseRoomService();

export interface BrowseRoomsPageProps {
  roomService?: RoomService;
}

export function BrowseRoomsPage({
  roomService = defaultRoomService,
}: BrowseRoomsPageProps) {
  const navigate = useNavigate();
  const profile = useAppStore((state) => state.profile);
  const setProfile = useAppStore((state) => state.setProfile);
  const tabSession = useAppStore((state) => state.tabSession);
  const setRoomSnapshot = useAppStore((state) => state.setRoomSnapshot);

  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [joiningRoomCode, setJoiningRoomCode] = useState<string | null>(null);

  const [promptRoom, setPromptRoom] = useState<PublicRoomSummary | null>(null);
  const [modalNickname, setModalNickname] = useState(profile?.nickname ?? '');
  const [modalAvatarId, setModalAvatarId] = useState(
    profile?.avatarId ?? AVATARS[0].id
  );
  const [modalNicknameError, setModalNicknameError] = useState<string | null>(null);

  const fetchRooms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await roomService.listPublicRooms();
      setRooms(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách phòng công khai.'
      );
    } finally {
      setLoading(false);
    }
  }, [roomService]);

  useEffect(() => {
    void fetchRooms();
  }, [fetchRooms]);

  async function joinRoomWithIdentity(
    room: PublicRoomSummary,
    identity: { nickname: string; avatarId: string }
  ) {
    setJoiningRoomCode(room.code);
    setError(null);
    try {
      const result = await roomService.joinRoomByCode({
        code: room.code,
        displayName: identity.nickname,
        avatarId: identity.avatarId,
        sessionId: tabSession.sessionId,
        sessionSecret: tabSession.sessionSecret,
      });
      setRoomSnapshot(result.room, result.seats);
      profileStorage.setActiveRoomCode(result.room.code);
      navigate(`/room/${result.room.code}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể vào phòng. Phòng có thể đã đầy hoặc đóng.'
      );
    } finally {
      setJoiningRoomCode(null);
    }
  }

  function handleJoinClick(room: PublicRoomSummary) {
    if (!profile) {
      setModalNickname('');
      setModalAvatarId(AVATARS[0].id);
      setModalNicknameError(null);
      setPromptRoom(room);
      return;
    }
    void joinRoomWithIdentity(room, profile);
  }

  function handleModalSubmit(event: FormEvent) {
    event.preventDefault();
    if (!promptRoom) return;

    const check = validateNickname(modalNickname);
    if (!check.valid) {
      setModalNicknameError(check.reason);
      return;
    }

    const nextProfile = { nickname: check.value, avatarId: modalAvatarId };
    setProfile(nextProfile);
    const targetRoom = promptRoom;
    setPromptRoom(null);
    void joinRoomWithIdentity(targetRoom, nextProfile);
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

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border-2 border-border bg-surface-alt px-3 py-2 text-xs sm:text-sm font-bold text-ink shadow-brutal-sm transition-transform duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Trang chủ</span>
            </Link>
            <ThemeSwitcher />
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <SupabaseSetupBanner />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Phòng công khai đang mở
            </h1>
            <p className="mt-1 text-sm sm:text-base text-ink-muted">
              Các phòng hoạt động trong 15 phút gần nhất và vẫn còn chỗ trống.
            </p>
          </div>

          <BrutalButton
            variant="surface"
            onClick={() => void fetchRooms()}
            disabled={loading}
          >
            <RefreshCw
              className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </BrutalButton>
        </div>

        {error ? (
          <BrutalCard
            variant="alt"
            elevation="sm"
            role="alert"
            className="border-danger p-4"
          >
            <p className="text-sm font-bold text-danger">{error}</p>
          </BrutalCard>
        ) : null}

        {loading ? (
          <BrutalCard variant="alt" elevation="sm" className="p-6 text-center">
            <p className="text-sm font-bold text-ink">
              Đang tải danh sách phòng công khai...
            </p>
          </BrutalCard>
        ) : rooms.length === 0 ? (
          <BrutalCard elevation="md" className="p-6 sm:p-8 text-center">
            <h2 className="font-display text-xl font-bold text-ink">
              Hiện chưa có phòng công khai nào đang mở
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              Hãy quay lại Trang chủ để tạo phòng mới và mời bạn bè cùng chơi!
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border-2 border-border bg-primary px-5 py-2 text-sm font-bold text-primary-ink shadow-brutal transition-transform duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5"
              >
                <span>Tạo phòng mới</span>
              </Link>
              <BrutalButton variant="surface" onClick={() => void fetchRooms()}>
                <span>Tải lại danh sách</span>
              </BrutalButton>
            </div>
          </BrutalCard>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room) => {
              const gameName = room.selectedGameId
                ? (gameRegistry.getManifest(room.selectedGameId)?.name ??
                  'Trò chơi khác')
                : 'Chưa chọn game';
              const isFull = room.seatCount >= room.maxPlayers;

              return (
                <BrutalCard
                  key={room.id}
                  elevation="md"
                  className="flex flex-col justify-between gap-4 p-5"
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <BrutalBadge tone="secondary">
                        <span className="font-mono">{room.code}</span>
                      </BrutalBadge>
                      <BrutalBadge tone={isFull ? 'danger' : 'success'}>
                        <Users className="h-3 w-3" aria-hidden="true" />
                        <span className="font-mono">
                          {room.seatCount}/{room.maxPlayers}
                        </span>
                      </BrutalBadge>
                    </div>

                    <h2 className="mt-1 font-display text-lg font-bold text-ink">
                      {room.name}
                    </h2>
                    <p className="text-xs font-semibold text-ink-muted">
                      Chủ phòng: <span className="text-ink">{room.hostDisplayName}</span>
                    </p>
                    <p className="text-xs font-semibold text-ink-muted">
                      Trò chơi: <span className="text-ink">{gameName}</span>
                    </p>
                  </div>

                  <BrutalButton
                    variant="primary"
                    disabled={isFull || joiningRoomCode === room.code}
                    onClick={() => handleJoinClick(room)}
                    className="w-full"
                  >
                    <DoorOpen className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isFull
                        ? 'Phòng đã đầy'
                        : joiningRoomCode === room.code
                          ? 'Đang vào...'
                          : 'Vào phòng'}
                    </span>
                  </BrutalButton>
                </BrutalCard>
              );
            })}
          </div>
        )}
      </main>

      <BrutalModal
        open={promptRoom !== null}
        onClose={() => setPromptRoom(null)}
        title="Đặt tên trước khi vào phòng"
        description={
          promptRoom
            ? `Bạn sắp tham gia "${promptRoom.name}" (${promptRoom.code}).`
            : undefined
        }
      >
        <form onSubmit={handleModalSubmit} className="flex flex-col gap-4">
          <BrutalInput
            label="Tên hiển thị (Nickname)"
            placeholder="Nhập tên của bạn..."
            value={modalNickname}
            error={modalNicknameError ?? undefined}
            onChange={(event) => {
              setModalNickname(event.target.value);
              if (modalNicknameError) setModalNicknameError(null);
            }}
          />
          <AvatarPicker value={modalAvatarId} onChange={setModalAvatarId} />
          <div className="flex justify-end gap-2 pt-2">
            <BrutalButton
              variant="surface"
              onClick={() => setPromptRoom(null)}
            >
              Hủy
            </BrutalButton>
            <BrutalButton type="submit" variant="primary">
              Tiếp tục vào phòng
            </BrutalButton>
          </div>
        </form>
      </BrutalModal>
    </div>
  );
}
