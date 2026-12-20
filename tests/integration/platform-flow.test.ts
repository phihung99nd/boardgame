import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GamePlayer, ProtocolEvent, RoomTransport, Seat } from '@/core';
import { BotRunner } from '@/platform/bot/bot-runner';
import { MatchController } from '@/platform/match/match-controller';
import {
  HOST_MIGRATION_DELAY_MS,
  OFFLINE_EVICT_DELAY_MS,
  PresenceHostManager,
  type PresenceHostRoomState,
} from '@/platform/room/presence-host-manager';
import type {
  ClaimHostParams,
  EvictOfflineSeatParams,
  RoomService,
} from '@/platform/room/room-service';
import { createGameRegistry, gameRegistry } from '@/registry/game-registry';
import sandboxModule from '@/games/_sandbox';

interface BusClient {
  seatId: string;
  connected: boolean;
  eventListeners: Set<(event: ProtocolEvent) => void>;
  presenceListeners: Set<(onlineSeatIds: string[]) => void>;
}

function createSharedRoomBus() {
  const clients = new Map<string, BusClient>();
  const broadcastedSyncVersions: number[] = [];

  function getOnlineSeatIds(): string[] {
    return Array.from(clients.values())
      .filter((client) => client.connected)
      .map((client) => client.seatId);
  }

  function notifyPresence(): void {
    const onlineIds = getOnlineSeatIds();
    for (const client of clients.values()) {
      if (!client.connected) {
        continue;
      }
      for (const listener of [...client.presenceListeners]) {
        listener([...onlineIds]);
      }
    }
  }

  function createTransportForSeat(seatId: string): RoomTransport {
    const client: BusClient = {
      seatId,
      connected: false,
      eventListeners: new Set(),
      presenceListeners: new Set(),
    };
    clients.set(seatId, client);

    return {
      async connect(_roomId: string, connectedSeatId: string): Promise<void> {
        if (connectedSeatId !== seatId) {
          throw new Error(`Seat mismatch: expected ${seatId}, got ${connectedSeatId}`);
        }
        client.connected = true;
        notifyPresence();
      },
      async disconnect(): Promise<void> {
        client.connected = false;
        notifyPresence();
      },
      async send(event: ProtocolEvent): Promise<void> {
        if (event.type === 'STATE_SYNC') {
          broadcastedSyncVersions.push(event.payload.stateVersion);
        }
        for (const target of clients.values()) {
          if (!target.connected) {
            continue;
          }
          for (const listener of [...target.eventListeners]) {
            listener(event);
          }
        }
      },
      onEvent(listener) {
        client.eventListeners.add(listener);
        return () => {
          client.eventListeners.delete(listener);
        };
      },
      onPresenceChange(listener) {
        client.presenceListeners.add(listener);
        return () => {
          client.presenceListeners.delete(listener);
        };
      },
      getOnlineSeatIds,
    };
  }

  return {
    createTransportForSeat,
    getBroadcastedSyncVersions: () => [...broadcastedSyncVersions],
  };
}

function makeSeat(overrides: Partial<Seat> & { id: string; seatIndex: 0 | 1 | 2 | 3 }): Seat {
  return {
    roomId: 'room-int-1',
    isBot: false,
    isTempReplacement: false,
    botDifficulty: null,
    displayName: `Người chơi ${overrides.seatIndex + 1}`,
    avatarId: 'cat',
    isReady: true,
    joinedAt: '2026-12-20T12:00:00.000Z',
    ...overrides,
  };
}

describe('platform end-to-end integration flow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('runs a 4-seat match (2 humans + 2 bots), handles mid-match human departure -> temp bot takeover, host migration, finish, and synced state', async () => {
    const bus = createSharedRoomBus();
    const transport0 = bus.createTransportForSeat('seat-0');
    const transport1 = bus.createTransportForSeat('seat-1');
    const observerTransport = bus.createTransportForSeat('observer');

    await transport0.connect('room-int-1', 'seat-0');
    await transport1.connect('room-int-1', 'seat-1');
    await observerTransport.connect('room-int-1', 'observer');

    let seats: Seat[] = [
      makeSeat({ id: 'seat-0', seatIndex: 0, displayName: 'Minh', avatarId: 'cat' }),
      makeSeat({ id: 'seat-1', seatIndex: 1, displayName: 'Lan', avatarId: 'fox' }),
      makeSeat({
        id: 'seat-2',
        seatIndex: 2,
        isBot: true,
        botDifficulty: 'easy',
        displayName: 'Bot Dễ',
        avatarId: 'panda',
      }),
      makeSeat({
        id: 'seat-3',
        seatIndex: 3,
        isBot: true,
        botDifficulty: 'normal',
        displayName: 'Bot Thường',
        avatarId: 'owl',
      }),
    ];

    const roomState: PresenceHostRoomState = {
      hostSeatId: 'seat-0',
      status: 'playing',
      seats,
      gameSupportsBots: sandboxModule.manifest.supportsBots,
    };

    const players: GamePlayer[] = seats.map((seat) => ({
      seatId: seat.id,
      seatIndex: seat.seatIndex,
      displayName: seat.displayName,
      avatarId: seat.avatarId,
      isBot: seat.isBot,
      ...(seat.botDifficulty ? { botDifficulty: seat.botDifficulty } : {}),
    }));

    const initialState = sandboxModule.engine.createInitialState({
      players,
      config: sandboxModule.manifest.defaultConfig,
      rngSeed: 20261220,
    });

    let persistedVersion = 1;
    let persistedState = initialState;
    const persistSnapshot = vi.fn(
      async (expectedVersion: number, nextState: unknown, nextVersion: number) => {
        expect(expectedVersion).toBe(persistedVersion);
        persistedVersion = nextVersion;
        persistedState = nextState as typeof initialState;
      }
    );

    const hostController = new MatchController({
      module: sandboxModule,
      transport: transport0,
      mySeatId: 'seat-0',
      persistSnapshot,
    });

    const guestController = new MatchController({
      module: sandboxModule,
      transport: transport1,
      mySeatId: 'seat-1',
      persistSnapshot,
    });

    const observerController = new MatchController({
      module: sandboxModule,
      transport: observerTransport,
      mySeatId: 'observer',
      persistSnapshot,
    });

    hostController.start(initialState, 1, true);
    guestController.start(initialState, 1, false);
    observerController.start(initialState, 1, false);

    const botErrors: string[] = [];
    const hostBotRunner = new BotRunner({
      module: sandboxModule,
      controller: hostController,
      getSeats: () => roomState.seats,
      isHost: () => roomState.hostSeatId === 'seat-0' && hostController.isHostMode(),
      onBotError: (message) => botErrors.push(message),
    });

    const guestBotRunner = new BotRunner({
      module: sandboxModule,
      controller: guestController,
      getSeats: () => roomState.seats,
      isHost: () => roomState.hostSeatId === 'seat-1' && guestController.isHostMode(),
      onBotError: (message) => botErrors.push(message),
    });

    const roomService: Pick<RoomService, 'claimHost' | 'evictOfflineSeat' | 'heartbeatRoom'> = {
      claimHost: vi.fn(async ({ claimantSeatId, expectedOldHostId }: ClaimHostParams) => {
        if (roomState.hostSeatId !== expectedOldHostId) {
          return { claimed: false, hostSeatId: roomState.hostSeatId, room: null };
        }
        roomState.hostSeatId = claimantSeatId;
        return { claimed: true, hostSeatId: claimantSeatId, room: null };
      }),
      evictOfflineSeat: vi.fn(
        async ({ targetSeatId, gameSupportsBots }: EvictOfflineSeatParams) => {
          if (gameSupportsBots) {
            seats = seats.map((seat) =>
              seat.id === targetSeatId
                ? {
                    ...seat,
                    isBot: true,
                    isTempReplacement: true,
                    botDifficulty: 'normal',
                    displayName: `${seat.displayName} (Bot)`,
                  }
                : seat
            );
            roomState.seats = seats;
          }
          return {
            roomDeleted: false,
            matchAborted: false,
            convertedToBot: gameSupportsBots,
            newHostSeatId: roomState.hostSeatId,
          };
        }
      ),
      heartbeatRoom: vi.fn(async () => ({
        ok: true,
        lastActiveAt: '2026-12-20T12:01:00.000Z',
      })),
    };

    const presenceHostManager1 = new PresenceHostManager({
      roomId: 'room-int-1',
      mySeatId: 'seat-1',
      sessionSecret: 'secret-seat-1',
      transport: transport1,
      roomService,
      getRoomState: () => roomState,
      onHostChanged: (newHostSeatId) => {
        if (newHostSeatId === 'seat-1') {
          const latest = guestController.getSnapshot()!;
          guestController.promoteToHost(latest.state, latest.stateVersion);
        }
      },
      onRoomChanged: () => undefined,
    });

    hostBotRunner.start();
    guestBotRunner.start();
    presenceHostManager1.start();

    // Verify hidden-state filtering per viewer before playing
    const seat0View = hostController.getPlayerViewState('seat-0');
    const seat1View = guestController.getPlayerViewState('seat-1');
    expect(seat0View.players.find((p) => p.seatId === 'seat-0')?.bonusAvailable).toBe(true);
    expect(seat0View.players.find((p) => p.seatId === 'seat-1')?.bonusAvailable).toBeNull();
    expect(seat1View.players.find((p) => p.seatId === 'seat-1')?.bonusAvailable).toBe(true);
    expect(seat1View.players.find((p) => p.seatId === 'seat-0')?.bonusAvailable).toBeNull();

    // 1. Seat 0 (Host) & Seat 1 (Guest) play their opening turns
    expect(await hostController.dispatchAction({ type: 'roll' })).toEqual({ ok: true });
    expect(await guestController.dispatchAction({ type: 'roll' })).toEqual({ ok: true });

    // 2. Bots (seat 2 & seat 3) auto-play via Host's BotRunner
    await vi.advanceTimersByTimeAsync(1500);
    await vi.advanceTimersByTimeAsync(1500);

    expect(hostController.getSnapshot()?.stateVersion).toBe(5);
    expect(guestController.getSnapshot()?.stateVersion).toBe(5);
    expect(observerController.getSnapshot()?.stateVersion).toBe(5);
    expect(hostController.getSnapshot()?.phaseStatus.activeSeatIds).toEqual(['seat-0']);

    // 3. Simulate Seat 0 (Host) departing mid-match
    hostBotRunner.stop();
    hostController.stop();
    await transport0.disconnect();

    // Presence detects Host offline -> after 4s, Seat 1 claims Host
    await vi.advanceTimersByTimeAsync(HOST_MIGRATION_DELAY_MS + 50);
    expect(roomService.claimHost).toHaveBeenCalledTimes(1);
    expect(roomState.hostSeatId).toBe('seat-1');
    expect(guestController.isHostMode()).toBe(true);

    // After 30s offline window, Seat 0 is converted to an isTempReplacement bot
    await vi.advanceTimersByTimeAsync(OFFLINE_EVICT_DELAY_MS);
    expect(roomService.evictOfflineSeat).toHaveBeenCalledWith(
      expect.objectContaining({
        targetSeatId: 'seat-0',
        gameSupportsBots: true,
      })
    );
    const convertedSeat0 = roomState.seats.find((s) => s.id === 'seat-0');
    expect(convertedSeat0).toMatchObject({
      id: 'seat-0',
      isBot: true,
      isTempReplacement: true,
      botDifficulty: 'normal',
    });

    // Trigger evaluation if BotRunner was waiting on the newly converted bot seat
    guestBotRunner.stop();
    guestBotRunner.start();

    // 4. Seat 1's BotRunner drives remaining bot turns (seat-0 temp bot, seat-2, seat-3)
    // while Seat 1 plays its own human turns until the match finishes
    let guard = 0;
    while (guestController.getSnapshot()?.phaseStatus.status === 'playing' && guard < 60) {
      const snapshot = guestController.getSnapshot()!;
      const activeSeatId = snapshot.phaseStatus.activeSeatIds[0];
      if (activeSeatId === 'seat-1') {
        const me = snapshot.state.players.find((p) => p.seatId === 'seat-1')!;
        const action =
          me.bonusAvailable === true && me.score + 2 >= snapshot.state.targetScore
            ? ({ type: 'use_bonus' } as const)
            : ({ type: 'roll' } as const);
        expect(await guestController.dispatchAction(action)).toEqual({ ok: true });
      } else {
        await vi.advanceTimersByTimeAsync(1500);
      }
      guard += 1;
    }

    await guestController.flushPersistence();

    // 5. Verify finished state, non-empty winnerSeatIds, zero bot errors, and synced stateVersion
    const finalHostSnapshot = guestController.getSnapshot()!;
    const finalObserverSnapshot = observerController.getSnapshot()!;

    expect(botErrors).toEqual([]);
    expect(finalHostSnapshot.phaseStatus.status).toBe('finished');
    expect(finalHostSnapshot.phaseStatus.winnerSeatIds).toBeDefined();
    expect(finalHostSnapshot.phaseStatus.winnerSeatIds!.length).toBeGreaterThan(0);

    expect(finalObserverSnapshot.stateVersion).toBe(finalHostSnapshot.stateVersion);
    expect(persistedVersion).toBe(finalHostSnapshot.stateVersion);
    expect(persistedState).toEqual(finalHostSnapshot.state);
    expect(bus.getBroadcastedSyncVersions().at(-1)).toBe(finalHostSnapshot.stateVersion);

    guestBotRunner.stop();
    presenceHostManager1.stop();
    guestController.stop();
    observerController.stop();
  });

  it('keeps registry and app build clean when _sandbox module is removed', () => {
    const emptyRegistry = createGameRegistry({}, {});
    expect(emptyRegistry.listManifests()).toEqual([]);
    expect(emptyRegistry.hasGame('_sandbox')).toBe(false);
  });

  it('auto-discovers _sandbox via gameRegistry and lazy-loads it cleanly', async () => {
    expect(gameRegistry.hasGame('_sandbox')).toBe(true);
    const loaded = await gameRegistry.loadModule('_sandbox');
    expect(loaded).not.toBeNull();
    expect(loaded?.manifest.id).toBe('_sandbox');
  });
});
