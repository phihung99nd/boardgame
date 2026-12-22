import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ProtocolEvent, RoomStatus, RoomTransport, Seat } from '@/core';
import {
  HEARTBEAT_INTERVAL_MS,
  HOST_MIGRATION_DELAY_MS,
  OFFLINE_EVICT_DELAY_MS,
  PresenceHostManager,
} from '../presence-host-manager';

function createSeat(overrides: Partial<Seat> & Pick<Seat, 'id' | 'seatIndex'>): Seat {
  return {
    roomId: 'room-1',
    isBot: false,
    isTempReplacement: false,
    botDifficulty: null,
    displayName: `Người chơi ${overrides.seatIndex + 1}`,
    avatarId: 'fox',
    isReady: false,
    joinedAt: '2026-12-20T00:00:00Z',
    ...overrides,
  };
}

function createMockTransport(initialOnlineSeatIds: string[] = []): {
  transport: RoomTransport;
  setOnlineSeatIds: (ids: string[]) => void;
  sentEvents: ProtocolEvent[];
} {
  let onlineSeatIds = [...initialOnlineSeatIds];
  const eventListeners = new Set<(event: ProtocolEvent) => void>();
  const presenceListeners = new Set<(ids: string[]) => void>();
  const sentEvents: ProtocolEvent[] = [];

  const transport: RoomTransport = {
    connect: vi.fn(async () => {}),
    disconnect: vi.fn(async () => {}),
    send: vi.fn(async (event: ProtocolEvent) => {
      sentEvents.push(event);
    }),
    onEvent(listener) {
      eventListeners.add(listener);
      return () => eventListeners.delete(listener);
    },
    onPresenceChange(listener) {
      presenceListeners.add(listener);
      return () => presenceListeners.delete(listener);
    },
    getOnlineSeatIds() {
      return [...onlineSeatIds];
    },
  };

  return {
    transport,
    sentEvents,
    setOnlineSeatIds(ids: string[]) {
      onlineSeatIds = [...ids];
      for (const listener of presenceListeners) {
        listener([...onlineSeatIds]);
      }
    },
  };
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('PresenceHostManager', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('migrates host after 4000ms only from lowest online seat_index and cancels if host reconnects at 3000ms', async () => {
    const seats: Seat[] = [
      createSeat({ id: 'seat-0', seatIndex: 0 }),
      createSeat({ id: 'seat-1', seatIndex: 1 }),
      createSeat({ id: 'seat-2', seatIndex: 2 }),
    ];

    const roomState: {
      hostSeatId: string;
      status: RoomStatus;
      seats: Seat[];
      gameSupportsBots: boolean;
    } = {
      hostSeatId: 'seat-0',
      status: 'playing',
      seats,
      gameSupportsBots: true,
    };

    const mock = createMockTransport(['seat-0', 'seat-1', 'seat-2']);

    const roomService1 = {
      claimHost: vi.fn(async () => ({
        claimed: true,
        hostSeatId: 'seat-1',
        room: null,
      })),
      evictOfflineSeat: vi.fn(async () => ({
        roomDeleted: false,
        matchAborted: false,
        convertedToBot: true,
        newHostSeatId: 'seat-1',
      })),
      heartbeatRoom: vi.fn(async () => ({
        ok: true,
        lastActiveAt: '2026-12-20T00:01:00Z',
      })),
    };

    const roomService2 = {
      claimHost: vi.fn(async () => ({
        claimed: false,
        hostSeatId: 'seat-1',
        room: null,
      })),
      evictOfflineSeat: vi.fn(async () => ({
        roomDeleted: false,
        matchAborted: false,
        convertedToBot: false,
        newHostSeatId: null,
      })),
      heartbeatRoom: vi.fn(async () => ({
        ok: true,
        lastActiveAt: '2026-12-20T00:01:00Z',
      })),
    };

    const onHostChanged1 = vi.fn((newHostId: string) => {
      roomState.hostSeatId = newHostId;
    });
    const onRoomChanged1 = vi.fn();

    const manager1 = new PresenceHostManager({
      roomId: 'room-1',
      mySeatId: 'seat-1',
      sessionSecret: 'secret-1',
      transport: mock.transport,
      roomService: roomService1,
      getRoomState: () => roomState,
      onHostChanged: onHostChanged1,
      onRoomChanged: onRoomChanged1,
    });

    const manager2 = new PresenceHostManager({
      roomId: 'room-1',
      mySeatId: 'seat-2',
      sessionSecret: 'secret-2',
      transport: mock.transport,
      roomService: roomService2,
      getRoomState: () => roomState,
      onHostChanged: vi.fn(),
      onRoomChanged: vi.fn(),
    });

    manager1.start();
    manager2.start();

    // Host (seat-0) leaves; if seat-0 reconnects at 3000ms, claimHost is cancelled
    mock.setOnlineSeatIds(['seat-1', 'seat-2']);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(roomService1.claimHost).not.toHaveBeenCalled();
    expect(roomService2.claimHost).not.toHaveBeenCalled();

    mock.setOnlineSeatIds(['seat-0', 'seat-1', 'seat-2']);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(roomService1.claimHost).not.toHaveBeenCalled();
    expect(roomService2.claimHost).not.toHaveBeenCalled();

    // Host (seat-0) leaves again and stays offline
    mock.setOnlineSeatIds(['seat-1', 'seat-2']);
    await vi.advanceTimersByTimeAsync(HOST_MIGRATION_DELAY_MS - 1);
    expect(roomService1.claimHost).not.toHaveBeenCalled();
    expect(roomService2.claimHost).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await flushMicrotasks();

    expect(roomService2.claimHost).not.toHaveBeenCalled();
    expect(roomService1.claimHost).toHaveBeenCalledTimes(1);
    expect(roomService1.claimHost).toHaveBeenCalledWith({
      roomId: 'room-1',
      claimantSeatId: 'seat-1',
      sessionSecret: 'secret-1',
      expectedOldHostId: 'seat-0',
    });
    expect(onHostChanged1).toHaveBeenCalledWith('seat-1');
    expect(onRoomChanged1).toHaveBeenCalledTimes(1);
    expect(mock.sentEvents.some((e) => e.type === 'ROOM_SYNC')).toBe(true);

    // New Host checks existing offline seats: seat-0 has been offline for 4s,
    // so after 26s more (30s total) seat-0 gets evicted.
    await vi.advanceTimersByTimeAsync(OFFLINE_EVICT_DELAY_MS - HOST_MIGRATION_DELAY_MS - 1);
    expect(roomService1.evictOfflineSeat).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await flushMicrotasks();
    expect(roomService1.evictOfflineSeat).toHaveBeenCalledTimes(1);
    expect(roomService1.evictOfflineSeat).toHaveBeenCalledWith({
      roomId: 'room-1',
      hostSeatId: 'seat-1',
      sessionSecret: 'secret-1',
      targetSeatId: 'seat-0',
      gameSupportsBots: true,
    });

    manager1.stop();
    manager2.stop();
  });

  it('evicts offline human guest after 30000ms only on active Host and ignores bots', async () => {
    const seats: Seat[] = [
      createSeat({ id: 'seat-0', seatIndex: 0 }),
      createSeat({ id: 'seat-1', seatIndex: 1 }),
      createSeat({ id: 'seat-2', seatIndex: 2, isBot: true, botDifficulty: 'normal' }),
      createSeat({ id: 'seat-3', seatIndex: 3 }),
    ];

    const roomState = {
      hostSeatId: 'seat-0',
      status: 'lobby' as RoomStatus,
      seats,
      gameSupportsBots: true,
    };

    const mock = createMockTransport(['seat-0', 'seat-3']);

    const hostService = {
      claimHost: vi.fn(),
      evictOfflineSeat: vi.fn(async () => ({
        roomDeleted: false,
        matchAborted: false,
        convertedToBot: false,
        newHostSeatId: 'seat-0',
      })),
      heartbeatRoom: vi.fn(async () => ({
        ok: true,
        lastActiveAt: '2026-12-20T00:01:00Z',
      })),
    };

    const guestService = {
      claimHost: vi.fn(),
      evictOfflineSeat: vi.fn(),
      heartbeatRoom: vi.fn(),
    };

    const onRoomChanged = vi.fn();

    const hostManager = new PresenceHostManager({
      roomId: 'room-1',
      mySeatId: 'seat-0',
      sessionSecret: 'secret-0',
      transport: mock.transport,
      roomService: hostService,
      getRoomState: () => roomState,
      onHostChanged: vi.fn(),
      onRoomChanged,
    });

    const guestManager = new PresenceHostManager({
      roomId: 'room-1',
      mySeatId: 'seat-3',
      sessionSecret: 'secret-3',
      transport: mock.transport,
      roomService: guestService,
      getRoomState: () => roomState,
      onHostChanged: vi.fn(),
      onRoomChanged: vi.fn(),
    });

    hostManager.start();
    guestManager.start();

    await vi.advanceTimersByTimeAsync(OFFLINE_EVICT_DELAY_MS - 1);
    expect(hostService.evictOfflineSeat).not.toHaveBeenCalled();
    expect(guestService.evictOfflineSeat).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await flushMicrotasks();

    expect(guestService.evictOfflineSeat).not.toHaveBeenCalled();
    expect(hostService.evictOfflineSeat).toHaveBeenCalledTimes(1);
    expect(hostService.evictOfflineSeat).toHaveBeenCalledWith({
      roomId: 'room-1',
      hostSeatId: 'seat-0',
      sessionSecret: 'secret-0',
      targetSeatId: 'seat-1',
      gameSupportsBots: true,
    });
    expect(onRoomChanged).toHaveBeenCalledTimes(1);
    expect(mock.sentEvents.some((e) => e.type === 'ROOM_SYNC')).toBe(true);

    hostManager.stop();
    guestManager.stop();
  });

  it('sends heartbeat every 60000ms while Host and clears all timers on stop()', async () => {
    const seats: Seat[] = [
      createSeat({ id: 'seat-0', seatIndex: 0 }),
      createSeat({ id: 'seat-1', seatIndex: 1 }),
    ];

    const roomState = {
      hostSeatId: 'seat-0',
      status: 'lobby' as RoomStatus,
      seats,
      gameSupportsBots: true,
    };

    const mock = createMockTransport(['seat-0', 'seat-1']);
    const roomService = {
      claimHost: vi.fn(),
      evictOfflineSeat: vi.fn(async () => ({
        roomDeleted: false,
        matchAborted: false,
        convertedToBot: false,
        newHostSeatId: 'seat-0',
      })),
      heartbeatRoom: vi.fn(async () => ({
        ok: true,
        lastActiveAt: '2026-12-20T00:01:00Z',
      })),
    };

    const manager = new PresenceHostManager({
      roomId: 'room-1',
      mySeatId: 'seat-0',
      sessionSecret: 'secret-0',
      transport: mock.transport,
      roomService,
      getRoomState: () => roomState,
      onHostChanged: vi.fn(),
      onRoomChanged: vi.fn(),
    });

    manager.start();

    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);
    await flushMicrotasks();
    expect(roomService.heartbeatRoom).toHaveBeenCalledTimes(2);
    expect(roomService.heartbeatRoom).toHaveBeenCalledWith({
      roomId: 'room-1',
      hostSeatId: 'seat-0',
      sessionSecret: 'secret-0',
    });

    // Trigger pending eviction timer, then immediately stop() and verify all timers are cleared
    mock.setOnlineSeatIds(['seat-0']);
    manager.stop();

    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);
    await flushMicrotasks();
    expect(roomService.heartbeatRoom).toHaveBeenCalledTimes(2);
    expect(roomService.evictOfflineSeat).not.toHaveBeenCalled();
  });

  it('resets migration timer when hostSeatId changes and schedules next migration if claimHost returns another offline host', async () => {
    const seats: Seat[] = [
      createSeat({ id: 'seat-0', seatIndex: 0 }),
      createSeat({ id: 'seat-1', seatIndex: 1 }),
      createSeat({ id: 'seat-2', seatIndex: 2 }),
      createSeat({ id: 'seat-3', seatIndex: 3 }),
    ];

    const roomState: {
      hostSeatId: string;
      status: RoomStatus;
      seats: Seat[];
      gameSupportsBots: boolean;
    } = {
      hostSeatId: 'seat-0',
      status: 'playing',
      seats,
      gameSupportsBots: true,
    };

    const mock = createMockTransport(['seat-0', 'seat-1', 'seat-3']);

    const roomService = {
      claimHost: vi
        .fn()
        .mockResolvedValueOnce({
          claimed: false,
          hostSeatId: 'seat-2', // seat-2 is offline!
          room: null,
        })
        .mockResolvedValueOnce({
          claimed: true,
          hostSeatId: 'seat-1',
          room: null,
        }),
      evictOfflineSeat: vi.fn(async () => ({
        roomDeleted: false,
        matchAborted: false,
        convertedToBot: true,
        newHostSeatId: 'seat-1',
      })),
      heartbeatRoom: vi.fn(async () => ({
        ok: true,
        lastActiveAt: '2026-12-20T00:01:00Z',
      })),
    };

    const manager = new PresenceHostManager({
      roomId: 'room-1',
      mySeatId: 'seat-1',
      sessionSecret: 'secret-1',
      transport: mock.transport,
      roomService,
      getRoomState: () => roomState,
      onHostChanged: (newHostId) => {
        roomState.hostSeatId = newHostId;
      },
      onRoomChanged: vi.fn(),
    });

    manager.start();

    // seat-0 leaves at t=0, then at t=3000ms host changes via ROOM_SYNC to seat-3 (online), then seat-3 leaves at t=3000ms
    mock.setOnlineSeatIds(['seat-1', 'seat-3']);
    await vi.advanceTimersByTimeAsync(3_000);

    roomState.hostSeatId = 'seat-3';
    manager.refresh();
    mock.setOnlineSeatIds(['seat-1']);

    // At t=4000ms (1000ms after seat-3 went offline), claimHost must NOT fire for seat-0 or seat-3 yet
    await vi.advanceTimersByTimeAsync(1_000);
    expect(roomService.claimHost).not.toHaveBeenCalled();

    // At t=7000ms (4000ms after seat-3 went offline), claimHost fires for seat-3 and gets claimed=false with new offline host seat-2
    await vi.advanceTimersByTimeAsync(3_000);
    await flushMicrotasks();
    expect(roomService.claimHost).toHaveBeenCalledTimes(1);
    expect(roomService.claimHost).toHaveBeenNthCalledWith(1, {
      roomId: 'room-1',
      claimantSeatId: 'seat-1',
      sessionSecret: 'secret-1',
      expectedOldHostId: 'seat-3',
    });

    // Because seat-2 was already offline since t=0, reconcile in finally schedules next claimHost immediately (0ms)
    await vi.advanceTimersByTimeAsync(1);
    await flushMicrotasks();
    expect(roomService.claimHost).toHaveBeenCalledTimes(2);
    expect(roomService.claimHost).toHaveBeenNthCalledWith(2, {
      roomId: 'room-1',
      claimantSeatId: 'seat-1',
      sessionSecret: 'secret-1',
      expectedOldHostId: 'seat-2',
    });

    manager.stop();
  });
});
