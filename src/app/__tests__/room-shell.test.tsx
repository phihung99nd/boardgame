import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  QUICK_REACTIONS,
  getThemeById,
  type ChatMessage,
  type GameBoardProps,
  type GameManifest,
  type GameModule,
  type ProtocolEvent,
  type Room,
  type RoomTransport,
  type Seat,
} from '@/core';
import type { RoomService } from '@/platform/room/room-service';
import type { GameRegistry } from '@/registry/game-registry';
import { SafeThreeCanvas } from '@/shared/ui/SafeThreeCanvas';
import { GameErrorBoundary } from '@/app/components/GameErrorBoundary';
import { RoomChat } from '@/app/components/RoomChat';
import { LobbyView } from '@/app/components/LobbyView';
import { GameShell } from '@/app/components/GameShell';
import { RoomPage } from '@/app/pages/RoomPage';
import { useAppStore } from '@/app/store/useAppStore';

function makeRoom(overrides: Partial<Room> = {}): Room {
  return {
    id: 'room-1',
    code: 'A7K9M2',
    name: 'Phòng Kiểm Thử',
    isPublic: true,
    status: 'lobby',
    hostSeatId: 'seat-0',
    selectedGameId: null,
    gameConfig: {},
    gameState: null,
    stateVersion: 0,
    maxPlayers: 4,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    lastActiveAt: '2026-12-20T10:00:00.000Z',
    ...overrides,
  };
}

function makeSeat(overrides: Partial<Seat> & { id: string; seatIndex: 0 | 1 | 2 | 3 }): Seat {
  return {
    roomId: 'room-1',
    isBot: false,
    isTempReplacement: false,
    botDifficulty: null,
    displayName: `Người ${overrides.seatIndex + 1}`,
    avatarId: 'fox',
    isReady: true,
    joinedAt: '2026-12-20T10:00:00.000Z',
    ...overrides,
  };
}

function makeManifest(overrides: Partial<GameManifest> = {}): GameManifest {
  return {
    id: 'demo-game',
    name: 'Cờ Demo',
    shortDescription: 'Trò chơi thử nghiệm ngắn gọn.',
    rulesSummary: ['Đi theo lượt', 'Đạt điểm cao nhất để thắng'],
    minPlayers: 2,
    maxPlayers: 4,
    estimatedMinutes: 10,
    tags: ['vui nhộn'],
    supportsBots: true,
    botDifficulties: ['easy', 'normal'],
    renderMode: '2d',
    defaultConfig: {},
    isInternalDemo: false,
    ...overrides,
  };
}

function createFakeTransport(): RoomTransport & {
  emitEvent: (event: ProtocolEvent) => void;
  emitPresence: (seatIds: string[]) => void;
} {
  const eventListeners = new Set<(event: ProtocolEvent) => void>();
  const presenceListeners = new Set<(onlineSeatIds: string[]) => void>();
  let onlineIds: string[] = [];

  return {
    connect: vi.fn(async (_roomId: string, seatId: string) => {
      onlineIds = [seatId];
      for (const listener of presenceListeners) {
        listener([...onlineIds]);
      }
    }),
    disconnect: vi.fn(async () => {
      onlineIds = [];
    }),
    send: vi.fn(async () => undefined),
    onEvent(listener) {
      eventListeners.add(listener);
      return () => eventListeners.delete(listener);
    },
    onPresenceChange(listener) {
      presenceListeners.add(listener);
      return () => presenceListeners.delete(listener);
    },
    getOnlineSeatIds: () => [...onlineIds],
    emitEvent(event) {
      for (const listener of eventListeners) {
        listener(event);
      }
    },
    emitPresence(seatIds) {
      onlineIds = [...seatIds];
      for (const listener of presenceListeners) {
        listener([...onlineIds]);
      }
    },
  };
}

function createMockRoomService(overrides: Partial<RoomService> = {}): RoomService {
  const room = makeRoom();
  const seat = makeSeat({ id: 'seat-0', seatIndex: 0, displayName: 'Minh' });

  return {
    createRoom: vi.fn(),
    joinRoomByCode: vi.fn().mockResolvedValue({
      room,
      seats: [seat],
      seat,
      reconnected: false,
    }),
    leaveRoom: vi.fn().mockResolvedValue({
      roomDeleted: false,
      matchAborted: false,
      convertedToBot: false,
      newHostSeatId: null,
    }),
    kickSeat: vi.fn().mockResolvedValue({ room, seats: [seat] }),
    evictOfflineSeat: vi.fn().mockResolvedValue({
      roomDeleted: false,
      matchAborted: false,
      convertedToBot: false,
      newHostSeatId: null,
    }),
    toggleReady: vi.fn().mockResolvedValue({ room, seats: [seat] }),
    updateLobbySettings: vi.fn().mockResolvedValue({ room, seats: [seat] }),
    addBot: vi.fn().mockResolvedValue({ room, seats: [seat], seat }),
    removeBot: vi.fn().mockResolvedValue({ room, seats: [seat] }),
    startMatch: vi.fn().mockResolvedValue({ room, seats: [seat] }),
    returnToLobby: vi.fn().mockResolvedValue({ room, seats: [seat] }),
    persistGameSnapshot: vi.fn().mockResolvedValue({ room }),
    claimHost: vi.fn().mockResolvedValue({
      claimed: false,
      hostSeatId: room.hostSeatId,
      room,
    }),
    heartbeatRoom: vi.fn().mockResolvedValue({
      ok: true,
      lastActiveAt: '2026-12-20T10:01:00.000Z',
    }),
    listPublicRooms: vi.fn().mockResolvedValue([]),
    getRoomSnapshot: vi.fn().mockResolvedValue({ room, seats: [seat] }),
    ...overrides,
  };
}

describe('Room UI & Fault Isolation', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    useAppStore.setState({
      themeId: 'sunburst',
      profile: { nickname: 'Minh', avatarId: 'fox' },
      pendingRedirectPath: null,
      room: null,
      seats: [],
      onlineSeatIds: [],
      messages: [],
      reactions: [],
      toast: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('isolates crashing game UI inside GameErrorBoundary and offers return-to-lobby for Host', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const Boom = () => {
      throw new Error('broken board');
    };
    const onReturn = vi.fn();
    const onLeave = vi.fn();

    const { rerender } = render(
      <GameErrorBoundary
        gameName="Game lỗi"
        isHost={true}
        onReturnToLobby={onReturn}
        onLeaveRoom={onLeave}
      >
        <Boom />
      </GameErrorBoundary>
    );

    expect(screen.getByText(/Game lỗi/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Quay lại phòng chờ/i }));
    expect(onReturn).toHaveBeenCalledTimes(1);

    rerender(
      <GameErrorBoundary
        gameName="Game lỗi"
        isHost={false}
        onReturnToLobby={onReturn}
        onLeaveRoom={onLeave}
      >
        <Boom />
      </GameErrorBoundary>
    );
    expect(
      screen.queryByRole('button', { name: /Quay lại phòng chờ/i })
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Rời phòng/i }));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('hides Add Bot controls when selected game has supportsBots=false and blocks start if seats exceed maxPlayers', () => {
    const noBot2PGame = makeManifest({
      id: 'duel-human',
      name: 'Đấu Đôi',
      minPlayers: 2,
      maxPlayers: 2,
      supportsBots: false,
      renderMode: '3d',
      isInternalDemo: true,
    });

    const room = makeRoom({ selectedGameId: 'duel-human', maxPlayers: 2 });
    const seats: Seat[] = [
      makeSeat({ id: 'seat-0', seatIndex: 0, displayName: 'An', isReady: false }),
      makeSeat({ id: 'seat-1', seatIndex: 1, displayName: 'Bình', isReady: true }),
      makeSeat({ id: 'seat-2', seatIndex: 2, displayName: 'Chi', isReady: true }),
    ];

    render(
      <LobbyView
        room={room}
        seats={seats}
        onlineSeatIds={['seat-0', 'seat-1', 'seat-2']}
        mySeatId="seat-0"
        manifests={[noBot2PGame]}
        messages={[]}
        onSelectGame={vi.fn()}
        onUpdateConfig={vi.fn()}
        onTogglePublic={vi.fn()}
        onToggleReady={vi.fn()}
        onAddBot={vi.fn()}
        onRemoveBot={vi.fn()}
        onKickSeat={vi.fn()}
        onStartMatch={vi.fn()}
        onLeaveRoom={vi.fn()}
        onSendMessage={vi.fn()}
        onSendReaction={vi.fn()}
      />
    );

    expect(screen.queryByText(/Thêm Bot/i)).not.toBeInTheDocument();
    const startButton = screen.getByRole('button', { name: /Bắt đầu ván/i });
    expect(startButton).toBeDisabled();
    expect(screen.getByText(/vượt quá/i)).toBeInTheDocument();
    expect(screen.getAllByText('3D').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Demo').length).toBeGreaterThan(0);
  });

  it('shows Add Bot controls when supportsBots=true, styles seats with seatColors, kicks guest, and enables start when guests are ready', () => {
    const botGame = makeManifest({
      id: 'race-game',
      name: 'Đua Điểm',
      minPlayers: 2,
      maxPlayers: 4,
      supportsBots: true,
    });

    const onKickSeat = vi.fn();
    const onAddBot = vi.fn();
    const onStartMatch = vi.fn();

    const room = makeRoom({ selectedGameId: 'race-game', maxPlayers: 4 });
    const seats: Seat[] = [
      makeSeat({ id: 'seat-0', seatIndex: 0, displayName: 'An', isReady: false }),
      makeSeat({ id: 'seat-1', seatIndex: 1, displayName: 'Bình', isReady: true }),
    ];

    render(
      <LobbyView
        room={room}
        seats={seats}
        onlineSeatIds={['seat-0', 'seat-1']}
        mySeatId="seat-0"
        manifests={[botGame]}
        messages={[]}
        onSelectGame={vi.fn()}
        onUpdateConfig={vi.fn()}
        onTogglePublic={vi.fn()}
        onToggleReady={vi.fn()}
        onAddBot={onAddBot}
        onRemoveBot={vi.fn()}
        onKickSeat={onKickSeat}
        onStartMatch={onStartMatch}
        onLeaveRoom={vi.fn()}
        onSendMessage={vi.fn()}
        onSendReaction={vi.fn()}
      />
    );

    const startButton = screen.getByRole('button', { name: /Bắt đầu ván/i });
    expect(startButton).not.toBeDisabled();
    fireEvent.click(startButton);
    expect(onStartMatch).toHaveBeenCalledTimes(1);

    const seatColor0 = getThemeById('sunburst').seatColors[0];
    const seatEl = screen.getByTestId('lobby-seat-0');
    expect(seatEl.innerHTML.toLowerCase()).toContain('rgb(255, 107, 107)');
    expect(seatColor0).toBe('#FF6B6B');

    const kickBtn = screen.getByRole('button', { name: /mời bình ra khỏi phòng/i });
    fireEvent.click(kickBtn);
    expect(onKickSeat).toHaveBeenCalledWith('seat-1');

    const addBotBtns = screen.getAllByRole('button', { name: /Thêm Bot/i });
    expect(addBotBtns.length).toBeGreaterThan(0);
    fireEvent.click(addBotBtns[0]);
    expect(onAddBot).toHaveBeenCalledTimes(1);
  });

  it('falls back gracefully to "Chưa chọn game" when room references a deleted game ID', () => {
    const room = makeRoom({ selectedGameId: 'deleted-game' });
    const seats: Seat[] = [
      makeSeat({ id: 'seat-0', seatIndex: 0, displayName: 'An', isReady: false }),
    ];

    render(
      <LobbyView
        room={room}
        seats={seats}
        onlineSeatIds={['seat-0']}
        mySeatId="seat-0"
        manifests={[makeManifest({ id: 'existing-game', name: 'Cờ Mới' })]}
        messages={[]}
        onSelectGame={vi.fn()}
        onUpdateConfig={vi.fn()}
        onTogglePublic={vi.fn()}
        onToggleReady={vi.fn()}
        onAddBot={vi.fn()}
        onRemoveBot={vi.fn()}
        onKickSeat={vi.fn()}
        onStartMatch={vi.fn()}
        onLeaveRoom={vi.fn()}
        onSendMessage={vi.fn()}
        onSendReaction={vi.fn()}
      />
    );

    expect(screen.getAllByText(/Chưa chọn game/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Bắt đầu ván/i })).toBeDisabled();
  });

  it('enforces 200-char limit, 1 msg/sec rate limit, and keeps at most 50 messages in RoomChat', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T10:00:00.000Z'));

    const onSendMessage = vi.fn();
    const onSendReaction = vi.fn();

    const messages: ChatMessage[] = Array.from({ length: 55 }, (_, i) => ({
      id: `msg-${i + 1}`,
      seatId: 'seat-1',
      displayName: 'Lan',
      avatarId: 'cat',
      text: `Tin nhắn số ${i + 1}`,
      sentAt: '2026-12-20T10:00:00.000Z',
    }));

    render(
      <RoomChat
        messages={messages}
        mySeatId="seat-0"
        onSendMessage={onSendMessage}
        onSendReaction={onSendReaction}
      />
    );

    expect(screen.queryByText('Tin nhắn số 1')).not.toBeInTheDocument();
    expect(screen.queryByText('Tin nhắn số 5')).not.toBeInTheDocument();
    expect(screen.getByText('Tin nhắn số 6')).toBeInTheDocument();
    expect(screen.getByText('Tin nhắn số 55')).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/nhập tin nhắn/i);
    const sendBtn = screen.getByRole('button', { name: /gửi/i });

    const longText = 'A'.repeat(250);
    fireEvent.change(input, { target: { value: longText } });
    fireEvent.click(sendBtn);

    expect(onSendMessage).toHaveBeenCalledTimes(1);
    expect(onSendMessage).toHaveBeenCalledWith('A'.repeat(200));

    vi.advanceTimersByTime(500);
    fireEvent.change(input, { target: { value: 'Tin thứ hai quá nhanh' } });
    fireEvent.click(sendBtn);
    expect(onSendMessage).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(600);
    fireEvent.click(sendBtn);
    expect(onSendMessage).toHaveBeenCalledTimes(2);
    expect(onSendMessage).toHaveBeenLastCalledWith('Tin thứ hai quá nhanh');

    fireEvent.click(screen.getByRole('button', { name: new RegExp(QUICK_REACTIONS[0]) }));
    expect(onSendReaction).toHaveBeenCalledWith(QUICK_REACTIONS[0]);
  });

  it('renders Vietnamese fallback inside SafeThreeCanvas when WebGL is unavailable', () => {
    render(<SafeThreeCanvas webglSupportedOverride={false}>{null}</SafeThreeCanvas>);
    expect(screen.getByRole('heading', { name: /WebGL/i })).toBeInTheDocument();
  });

  it('keeps GameBoard mounted when switching themes live in GameShell and wraps 3D board in overflow-hidden container', () => {
    const mountCount = vi.fn();
    const receivedThemes: string[] = [];

    function MockBoard({ theme }: GameBoardProps<Record<string, never>, unknown>) {
      useEffect(() => {
        mountCount();
      }, []);
      receivedThemes.push(theme.id);
      return <div data-testid="mock-board">Theme: {theme.id}</div>;
    }

    const manifest = makeManifest({
      id: 'cube-3d',
      name: 'Cờ Khối 3D',
      renderMode: '3d',
    });

    const seats: Seat[] = [
      makeSeat({ id: 'seat-0', seatIndex: 0, displayName: 'An' }),
      makeSeat({ id: 'seat-1', seatIndex: 1, displayName: 'Bình' }),
    ];

    render(
      <GameShell
        manifest={manifest}
        BoardComponent={MockBoard}
        gameState={{}}
        seats={seats}
        onlineSeatIds={['seat-0', 'seat-1']}
        mySeatId="seat-0"
        hostSeatId="seat-0"
        config={{}}
        phaseStatus={{
          status: 'finished',
          activeSeatIds: [],
          winnerSeatIds: ['seat-0'],
          resultSummary: 'An chiến thắng!',
        }}
        messages={[]}
        dispatchAction={vi.fn().mockResolvedValue({ ok: true })}
        onReplay={vi.fn()}
        onReturnToLobby={vi.fn()}
        onLeaveRoom={vi.fn()}
        onSendMessage={vi.fn()}
        onSendReaction={vi.fn()}
      />
    );

    const boardContainer = screen.getByTestId('game-board-container');
    expect(boardContainer.className).toContain('w-full');
    expect(boardContainer.className).toContain('h-full');
    expect(boardContainer.className).toContain('overflow-hidden');
    expect(screen.getByTestId('mock-board')).toHaveTextContent('Theme: sunburst');

    // Switch theme live
    fireEvent.click(screen.getByRole('button', { name: /đổi giao diện/i }));
    fireEvent.click(screen.getByRole('option', { name: /đêm arcade/i }));

    expect(screen.getByTestId('mock-board')).toHaveTextContent('Theme: midnight-arcade');
    expect(mountCount).toHaveBeenCalledTimes(1);

    // Finished result overlay actions for Host
    expect(screen.getByText('An chiến thắng!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chơi lại/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Về phòng chờ/i }).length).toBe(2);
  });

  it('redirects to "/" with toast when RoomPage receives SEAT_KICKED for current seat', async () => {
    const transport = createFakeTransport();
    const room = makeRoom();
    const guestSeat = makeSeat({ id: 'seat-1', seatIndex: 1, displayName: 'Minh' });
    const hostSeat = makeSeat({ id: 'seat-0', seatIndex: 0, displayName: 'Lan' });
    const roomService = createMockRoomService({
      joinRoomByCode: vi.fn().mockResolvedValue({
        room,
        seats: [hostSeat, guestSeat],
        seat: guestSeat,
        reconnected: false,
      }),
      getRoomSnapshot: vi.fn().mockResolvedValue({
        room,
        seats: [hostSeat, guestSeat],
      }),
    });

    const registry: GameRegistry = {
      listManifests: () => [],
      getManifest: () => null,
      hasGame: () => false,
      loadModule: async () => null,
    };

    render(
      <MemoryRouter initialEntries={['/room/A7K9M2']}>
        <Routes>
          <Route path="/" element={<div data-testid="home-screen">Trang chủ</div>} />
          <Route
            path="/room/:code"
            element={
              <RoomPage
                roomService={roomService}
                createTransport={() => transport}
                registry={registry}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(transport.connect).toHaveBeenCalledWith('room-1', 'seat-1');
    });

    act(() => {
      transport.emitEvent({
        type: 'SEAT_KICKED',
        payload: {
          targetSeatId: 'seat-1',
          reason: 'Chủ phòng đã mời bạn ra.',
        },
      });
    });

    expect(await screen.findByTestId('home-screen')).toBeInTheDocument();
    expect(useAppStore.getState().toast?.message).toMatch(/mời bạn ra/i);
    expect(useAppStore.getState().room).toBeNull();
  });

  it('migrates Host smoothly in RoomPage without unmounting GameBoard during active match', async () => {
    const boardMountSpy = vi.fn();
    const transport = createFakeTransport();

    const demoManifest = makeManifest({ id: 'tiny-game', name: 'Trò Nhỏ' });
    const demoModule: GameModule<{ step: number }, { type: 'NEXT' }> = {
      manifest: demoManifest,
      engine: {
        createInitialState: () => ({ step: 0 }),
        validateAction: () => ({ valid: true }),
        applyAction: (state) => ({ step: state.step + 1 }),
        getPhaseStatus: () => ({ status: 'playing', activeSeatIds: ['seat-1'] }),
      },
      BoardComponent: ({ isHost }) => {
        useEffect(() => {
          boardMountSpy();
        }, []);
        return <div data-testid="active-board">{isHost ? 'HOST' : 'GUEST'}</div>;
      },
    };

    const playingRoom = makeRoom({
      status: 'playing',
      hostSeatId: 'seat-0',
      selectedGameId: 'tiny-game',
      gameState: { step: 1 },
      stateVersion: 1,
    });
    const hostSeat = makeSeat({ id: 'seat-0', seatIndex: 0, displayName: 'Chủ Cũ' });
    const mySeat = makeSeat({ id: 'seat-1', seatIndex: 1, displayName: 'Minh' });

    const migratedRoom = makeRoom({
      ...playingRoom,
      hostSeatId: 'seat-1',
    });

    const getRoomSnapshot = vi
      .fn()
      .mockResolvedValue({ room: migratedRoom, seats: [hostSeat, mySeat] });

    const roomService = createMockRoomService({
      joinRoomByCode: vi.fn().mockResolvedValue({
        room: playingRoom,
        seats: [hostSeat, mySeat],
        seat: mySeat,
        reconnected: true,
      }),
      getRoomSnapshot,
    });

    const registry: GameRegistry = {
      listManifests: () => [demoManifest],
      getManifest: (id) => (id === 'tiny-game' ? demoManifest : null),
      hasGame: (id) => id === 'tiny-game',
      loadModule: async (id) =>
        id === 'tiny-game' ? (demoModule as unknown as GameModule) : null,
    };

    render(
      <MemoryRouter initialEntries={['/room/A7K9M2']}>
        <Routes>
          <Route
            path="/room/:code"
            element={
              <RoomPage
                roomService={roomService}
                createTransport={() => transport}
                registry={registry}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByTestId('active-board')).toHaveTextContent('GUEST');

    act(() => {
      transport.emitEvent({
        type: 'ROOM_SYNC',
        payload: { reason: 'host_migrated', triggeredBySeatId: 'seat-1' },
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('active-board')).toHaveTextContent('HOST');
    });
    expect(boardMountSpy).toHaveBeenCalledTimes(1);
  });

  it('promotes MatchController via PresenceHostManager and lets new Host dispatch locally without stateVersion rollback', async () => {
    vi.useFakeTimers();
    const transport = createFakeTransport();

    const demoManifest = makeManifest({ id: 'mig-game', name: 'Cờ Tiếp Quản' });
    let lastDispatchResult: { ok: boolean; reason?: string } | null = null;
    const demoModule: GameModule<{ step: number }, { type: 'STEP' }> = {
      manifest: demoManifest,
      engine: {
        createInitialState: () => ({ step: 0 }),
        validateAction: () => ({ valid: true }),
        applyAction: (state) => ({ step: state.step + 1 }),
        getPhaseStatus: () => ({ status: 'playing', activeSeatIds: ['seat-1'] }),
      },
      BoardComponent: ({ state, isHost, dispatchAction }) => (
        <div>
          <span data-testid="mig-role">{isHost ? 'HOST' : 'GUEST'}</span>
          <span data-testid="mig-step">{state.step}</span>
          <button
            type="button"
            onClick={() => {
              void dispatchAction({ type: 'STEP' }).then((res) => {
                lastDispatchResult = res;
              });
            }}
          >
            Đi bước tiếp
          </button>
        </div>
      ),
    };

    const playingRoom = makeRoom({
      status: 'playing',
      hostSeatId: 'seat-0',
      selectedGameId: 'mig-game',
      gameState: { step: 2 },
      stateVersion: 2,
    });
    const migratedRoom = makeRoom({
      ...playingRoom,
      hostSeatId: 'seat-1',
      // DB snapshot lags behind a STATE_SYNC already seen by guest (v3)
      gameState: { step: 2 },
      stateVersion: 2,
    });

    const hostSeat = makeSeat({ id: 'seat-0', seatIndex: 0, displayName: 'Chủ Cũ' });
    const mySeat = makeSeat({ id: 'seat-1', seatIndex: 1, displayName: 'Minh' });

    const persistGameSnapshot = vi.fn().mockResolvedValue({
      room: makeRoom({ ...migratedRoom, gameState: { step: 4 }, stateVersion: 4 }),
    });
    const claimHost = vi.fn().mockResolvedValue({
      claimed: true,
      hostSeatId: 'seat-1',
      room: migratedRoom,
    });
    const roomService = createMockRoomService({
      joinRoomByCode: vi.fn().mockResolvedValue({
        room: playingRoom,
        seats: [hostSeat, mySeat],
        seat: mySeat,
        reconnected: true,
      }),
      getRoomSnapshot: vi.fn().mockResolvedValue({
        room: migratedRoom,
        seats: [hostSeat, mySeat],
      }),
      claimHost,
      persistGameSnapshot,
    });

    const registry: GameRegistry = {
      listManifests: () => [demoManifest],
      getManifest: (id) => (id === 'mig-game' ? demoManifest : null),
      hasGame: (id) => id === 'mig-game',
      loadModule: async (id) =>
        id === 'mig-game' ? (demoModule as unknown as GameModule) : null,
    };

    render(
      <MemoryRouter initialEntries={['/room/A7K9M2']}>
        <Routes>
          <Route
            path="/room/:code"
            element={
              <RoomPage
                roomService={roomService}
                createTransport={() => transport}
                registry={registry}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    await act(async () => {
      await vi.runAllTicks();
    });
    expect(screen.getByTestId('mig-role')).toHaveTextContent('GUEST');

    // Guest receives newer STATE_SYNC v3 before Host disappears
    act(() => {
      transport.emitEvent({
        type: 'STATE_SYNC',
        payload: {
          stateVersion: 3,
          gameState: { step: 3 },
          lastActorSeatId: 'seat-0',
        },
      });
    });
    expect(screen.getByTestId('mig-step')).toHaveTextContent('3');

    // Host goes offline; only seat-1 remains online -> after 4000ms seat-1 claims host
    act(() => {
      transport.emitPresence(['seat-1']);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000);
    });

    expect(claimHost).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('mig-role')).toHaveTextContent('HOST');
    // Must keep v3 (step 3) instead of rolling back to stale DB v2 (step 2)
    expect(screen.getByTestId('mig-step')).toHaveTextContent('3');
    // Must persist local ahead state (v2 -> v3) to DB
    expect(persistGameSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedVersion: 2,
        nextVersion: 3,
        nextState: { step: 3 },
      })
    );

    // Local dispatchAction succeeds immediately as Host (v3 -> v4) without sending PLAYER_ACTION
    const sendSpy = transport.send as ReturnType<typeof vi.fn>;
    sendSpy.mockClear();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Đi bước tiếp/i }));
      await vi.runAllTicks();
    });

    expect(lastDispatchResult).toEqual({ ok: true });
    expect(screen.getByTestId('mig-step')).toHaveTextContent('4');
    expect(sendSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'STATE_SYNC',
        payload: expect.objectContaining({ stateVersion: 4, gameState: { step: 4 } }),
      })
    );
  });

  it('reconciles missed STATE_SYNC on Guest during ROOM_SYNC and clears cross-room chat leakage', async () => {
    const transport = createFakeTransport();
    const demoManifest = makeManifest({ id: 'sync-game', name: 'Cờ Đồng Bộ' });
    const demoModule: GameModule<{ step: number }, { type: 'STEP' }> = {
      manifest: demoManifest,
      engine: {
        createInitialState: () => ({ step: 0 }),
        validateAction: () => ({ valid: true }),
        applyAction: (state) => ({ step: state.step + 1 }),
        getPhaseStatus: () => ({ status: 'playing', activeSeatIds: ['seat-0'] }),
      },
      BoardComponent: ({ state }) => <div data-testid="sync-step">{state.step}</div>,
    };

    const roomA = makeRoom({
      id: 'room-a',
      code: 'A7K9M2',
      status: 'playing',
      hostSeatId: 'seat-0',
      selectedGameId: 'sync-game',
      gameState: { step: 1 },
      stateVersion: 1,
    });
    const roomAUpdated = makeRoom({
      ...roomA,
      gameState: { step: 4 },
      stateVersion: 4,
    });
    const hostSeat = makeSeat({ id: 'seat-0', seatIndex: 0, displayName: 'Lan' });
    const guestSeat = makeSeat({ id: 'seat-1', seatIndex: 1, displayName: 'Minh' });

    const roomB = makeRoom({
      id: 'room-b',
      code: 'B8K3P4',
      status: 'lobby',
      hostSeatId: 'seat-b0',
    });
    const seatB = makeSeat({ id: 'seat-b0', seatIndex: 0, displayName: 'Minh' });

    // Seed stale messages & reactions from another room in Zustand
    useAppStore.setState({
      room: roomB,
      seats: [seatB],
      messages: [
        {
          id: 'old-msg',
          seatId: 'seat-b0',
          displayName: 'Cũ',
          avatarId: 'cat',
          text: 'Tin phòng cũ',
          sentAt: '2026-12-20T09:00:00.000Z',
        },
      ],
      reactions: [
        {
          id: 'old-react',
          seatId: 'seat-b0',
          displayName: 'Cũ',
          emoji: '🔥',
          sentAt: '2026-12-20T09:00:00.000Z',
        },
      ],
    });

    const roomService = createMockRoomService({
      joinRoomByCode: vi.fn().mockResolvedValue({
        room: roomA,
        seats: [hostSeat, guestSeat],
        seat: guestSeat,
        reconnected: true,
      }),
      getRoomSnapshot: vi.fn().mockResolvedValue({
        room: roomAUpdated,
        seats: [hostSeat, guestSeat],
      }),
    });

    const registry: GameRegistry = {
      listManifests: () => [demoManifest],
      getManifest: (id) => (id === 'sync-game' ? demoManifest : null),
      hasGame: (id) => id === 'sync-game',
      loadModule: async (id) =>
        id === 'sync-game' ? (demoModule as unknown as GameModule) : null,
    };

    const { rerender } = render(
      <MemoryRouter initialEntries={['/room/A7K9M2']}>
        <Routes>
          <Route
            path="/room/:code"
            element={
              <RoomPage
                roomService={roomService}
                createTransport={() => transport}
                registry={registry}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByTestId('sync-step')).toHaveTextContent('1');
    // Old room's messages & reactions must have been cleared
    expect(useAppStore.getState().messages).toEqual([]);
    expect(useAppStore.getState().reactions).toEqual([]);

    // Re-rendering with a new inline createTransport lambda must NOT reconnect transport
    const connectCountBefore = (transport.connect as ReturnType<typeof vi.fn>).mock.calls.length;
    rerender(
      <MemoryRouter initialEntries={['/room/A7K9M2']}>
        <Routes>
          <Route
            path="/room/:code"
            element={
              <RoomPage
                roomService={roomService}
                createTransport={() => transport}
                registry={registry}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect((transport.connect as ReturnType<typeof vi.fn>).mock.calls.length).toBe(
      connectCountBefore
    );

    // Guest missed STATE_SYNC v2..v4; ROOM_SYNC brings Guest up to v4 from DB snapshot
    act(() => {
      transport.emitEvent({
        type: 'ROOM_SYNC',
        payload: { reason: 'resync', triggeredBySeatId: 'seat-0' },
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('sync-step')).toHaveTextContent('4');
    });
  });
});
