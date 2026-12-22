import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeSwitcher } from '@/app/components/ThemeSwitcher';
import { SupabaseSetupBanner } from '@/app/components/SupabaseSetupBanner';
import { HomePage } from '@/app/pages/HomePage';
import { BrowseRoomsPage } from '@/app/pages/BrowseRoomsPage';
import { useAppStore } from '@/app/store/useAppStore';
import { App } from '@/App';
import type { PublicRoomSummary, Room, Seat } from '@/core';
import type { RoomService } from '@/platform/room/room-service';

function createMockRoomService(overrides: Partial<RoomService> = {}): RoomService {
  const sampleRoom: Room = {
    id: 'room-1',
    code: 'A7K9M2',
    name: 'Phòng Cuối Tuần',
    isPublic: true,
    status: 'lobby',
    hostSeatId: 'seat-1',
    selectedGameId: null,
    gameConfig: {},
    gameState: null,
    stateVersion: 0,
    maxPlayers: 4,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    lastActiveAt: '2026-12-20T10:00:00.000Z',
  };

  const sampleSeat: Seat = {
    id: 'seat-1',
    roomId: 'room-1',
    seatIndex: 0,
    isBot: false,
    isTempReplacement: false,
    botDifficulty: null,
    displayName: 'Minh',
    avatarId: 'cat',
    isReady: false,
    joinedAt: '2026-12-20T10:00:00.000Z',
  };

  return {
    createRoom: vi.fn().mockResolvedValue({
      room: sampleRoom,
      seats: [sampleSeat],
      seat: sampleSeat,
    }),
    joinRoomByCode: vi.fn().mockResolvedValue({
      room: sampleRoom,
      seats: [sampleSeat],
      seat: sampleSeat,
      reconnected: false,
    }),
    leaveRoom: vi.fn(),
    kickSeat: vi.fn(),
    evictOfflineSeat: vi.fn(),
    toggleReady: vi.fn(),
    updateLobbySettings: vi.fn(),
    addBot: vi.fn(),
    removeBot: vi.fn(),
    startMatch: vi.fn(),
    returnToLobby: vi.fn(),
    persistGameSnapshot: vi.fn(),
    claimHost: vi.fn(),
    heartbeatRoom: vi.fn(),
    listPublicRooms: vi.fn().mockResolvedValue([]),
    getRoomSnapshot: vi.fn().mockResolvedValue(null),
    ...overrides,
  };
}

describe('ThemeSwitcher, HomePage & BrowseRoomsPage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    window.history.pushState({}, '', '/');

    useAppStore.setState({
      themeId: 'sunburst',
      profile: null,
      pendingRedirectPath: null,
      room: null,
      seats: [],
      onlineSeatIds: [],
      messages: [],
      reactions: [],
      toast: null,
    });
  });

  it('switches themes live, updates html[data-theme], and persists to localStorage', () => {
    render(<ThemeSwitcher />);

    const trigger = screen.getByRole('button', { name: /đổi giao diện/i });
    fireEvent.click(trigger);

    const darkOption = screen.getByRole('option', { name: /đêm arcade/i });
    fireEvent.click(darkOption);

    expect(document.documentElement.dataset.theme).toBe('midnight-arcade');
    expect(localStorage.getItem('boardgame_theme_id')).toBe('midnight-arcade');
  });

  it('blocks creating/joining room until nickname is non-empty and lets user pick an avatar', async () => {
    const roomService = createMockRoomService();

    render(
      <MemoryRouter>
        <HomePage roomService={roomService} />
      </MemoryRouter>
    );

    const createButton = screen.getByRole('button', { name: /tạo phòng/i });
    fireEvent.click(createButton);

    expect(await screen.findByText(/tên hiển thị không được để trống/i)).toBeInTheDocument();
    expect(roomService.createRoom).not.toHaveBeenCalled();
    expect(roomService.joinRoomByCode).not.toHaveBeenCalled();

    const nicknameInput = screen.getByLabelText(/tên hiển thị/i);
    fireEvent.change(nicknameInput, { target: { value: '  Minh  ' } });

    const catAvatar = screen.getByRole('button', { name: /mèo lém lỉnh/i });
    fireEvent.click(catAvatar);

    const codeInput = screen.getByLabelText(/mã phòng/i);
    fireEvent.change(codeInput, { target: { value: 'a7k9m2' } });

    const joinButton = screen.getByRole('button', { name: /vào phòng/i });
    fireEvent.click(joinButton);

    await waitFor(() => {
      expect(roomService.joinRoomByCode).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'A7K9M2',
          displayName: 'Minh',
          avatarId: 'cat',
        })
      );
    });
  });

  it('renders public rooms list with seat ratio and empty state', async () => {
    const publicRoom: PublicRoomSummary = {
      id: 'room-1',
      code: 'B8K3P4',
      name: 'Bàn Cờ Chủ Nhật',
      selectedGameId: null,
      seatCount: 2,
      maxPlayers: 4,
      hostDisplayName: 'Lan',
      lastActiveAt: '2026-12-20T10:00:00.000Z',
    };

    const filledService = createMockRoomService({
      listPublicRooms: vi.fn().mockResolvedValue([publicRoom]),
    });

    const { unmount } = render(
      <MemoryRouter>
        <BrowseRoomsPage roomService={filledService} />
      </MemoryRouter>
    );

    expect(await screen.findByText('Bàn Cờ Chủ Nhật')).toBeInTheDocument();
    expect(screen.getByText('2/4')).toBeInTheDocument();
    expect(screen.getByText('B8K3P4')).toBeInTheDocument();

    unmount();

    const emptyService = createMockRoomService({
      listPublicRooms: vi.fn().mockResolvedValue([]),
    });

    render(
      <MemoryRouter>
        <BrowseRoomsPage roomService={emptyService} />
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/chưa có phòng công khai nào/i)
    ).toBeInTheDocument();
  });

  it('prompts for nickname and avatar when opening an invite link without profile', async () => {
    window.history.pushState({}, '', '/room/a7k9m2');

    render(<App />);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(useAppStore.getState().pendingRedirectPath).toBe('/room/A7K9M2');

    const nicknameInput = screen.getByLabelText(/tên hiển thị/i);
    fireEvent.change(nicknameInput, { target: { value: 'Hùng' } });
    fireEvent.click(screen.getByRole('button', { name: /gấu trúc/i }));
    fireEvent.click(screen.getByRole('button', { name: /tiếp tục vào phòng/i }));

    await waitFor(() => {
      expect(useAppStore.getState().profile).toEqual({
        nickname: 'Hùng',
        avatarId: 'panda',
      });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('creates a room with selected visibility and shows SupabaseSetupBanner only when unconfigured', async () => {
    const roomService = createMockRoomService();

    const { rerender } = render(<SupabaseSetupBanner configured={false} />);
    expect(screen.getByText(/chưa kết nối supabase/i)).toBeInTheDocument();
    rerender(<SupabaseSetupBanner configured={true} />);
    expect(screen.queryByText(/chưa kết nối supabase/i)).not.toBeInTheDocument();
    cleanup();

    render(
      <MemoryRouter>
        <HomePage roomService={roomService} />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/tên hiển thị/i), {
      target: { value: 'Thảo' },
    });
    fireEvent.change(screen.getByLabelText(/tên phòng/i), {
      target: { value: 'Phòng Riêng' },
    });
    fireEvent.click(screen.getByRole('button', { name: /riêng tư/i }));
    fireEvent.click(screen.getByRole('button', { name: /tạo phòng/i }));

    await waitFor(() => {
      expect(roomService.createRoom).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Phòng Riêng',
          isPublic: false,
          displayName: 'Thảo',
        })
      );
    });
  });
});
