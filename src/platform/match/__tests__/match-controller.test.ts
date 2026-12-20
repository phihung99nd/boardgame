import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type {
  GameModule,
  GamePhaseStatus,
  ProtocolEvent,
  RoomTransport,
} from '@/core';
import { MatchController, type MatchSnapshot } from '../match-controller';

interface TestState {
  turnSeatId: string;
  moves: Array<{ seatId: string; value: number }>;
  finished?: boolean;
}

type TestAction = { type: 'MOVE'; value: number };

function createMockTransportPair() {
  const listenersA = new Set<(event: ProtocolEvent) => void>();
  const listenersB = new Set<(event: ProtocolEvent) => void>();
  const sentEvents: ProtocolEvent[] = [];

  const makeTransport = (
    ownListeners: Set<(event: ProtocolEvent) => void>,
    peerListeners: Set<(event: ProtocolEvent) => void>
  ): RoomTransport => ({
    connect: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn().mockResolvedValue(undefined),
    send: vi.fn(async (event: ProtocolEvent) => {
      sentEvents.push(event);
      for (const listener of [...ownListeners, ...peerListeners]) {
        listener(event);
      }
    }),
    onEvent: (listener) => {
      ownListeners.add(listener);
      return () => {
        ownListeners.delete(listener);
      };
    },
    onPresenceChange: () => () => undefined,
    getOnlineSeatIds: () => ['seat-0', 'seat-1'],
  });

  return {
    hostTransport: makeTransport(listenersA, listenersB),
    guestTransport: makeTransport(listenersB, listenersA),
    emitToHost: (event: ProtocolEvent) => {
      for (const listener of listenersA) {
        listener(event);
      }
    },
    emitToGuest: (event: ProtocolEvent) => {
      for (const listener of listenersB) {
        listener(event);
      }
    },
    sentEvents,
  };
}

function createTestModule(
  overrides: Partial<GameModule<TestState, TestAction>['engine']> = {}
): GameModule<TestState, TestAction> {
  return {
    manifest: {
      id: 'test-game',
      name: 'Test Game',
      shortDescription: 'Test',
      rulesSummary: ['Test rule'],
      minPlayers: 2,
      maxPlayers: 4,
      estimatedMinutes: 5,
      tags: ['test'],
      supportsBots: false,
      defaultConfig: {},
    },
    engine: {
      createInitialState: ({ players }) => ({
        turnSeatId: players[0]?.seatId ?? 'seat-0',
        moves: [],
      }),
      validateAction: (state, action, actorSeatId) => {
        if (state.finished) {
          return { valid: false, reason: 'Ván đấu đã kết thúc' };
        }
        if (state.turnSeatId !== actorSeatId) {
          return { valid: false, reason: 'Chưa tới lượt của bạn' };
        }
        if (action.value <= 0) {
          return { valid: false, reason: 'Giá trị không hợp lệ' };
        }
        return { valid: true };
      },
      applyAction: (state, action, actorSeatId) => ({
        turnSeatId: actorSeatId === 'seat-0' ? 'seat-1' : 'seat-0',
        moves: [...state.moves, { seatId: actorSeatId, value: action.value }],
      }),
      getPhaseStatus: (state): GamePhaseStatus => ({
        status: state.finished ? 'finished' : 'playing',
        activeSeatIds: state.finished ? [] : [state.turnSeatId],
      }),
      getPlayerView: (state, viewerSeatId) => ({
        ...state,
        moves: state.moves.filter((m) => m.seatId === viewerSeatId),
      }),
      ...overrides,
    },
    BoardComponent: () => null,
  };
}

describe('MatchController', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('queues concurrent PLAYER_ACTION events sequentially on Host without stateVersion collision', async () => {
    const { hostTransport } = createMockTransportPair();
    // Simulate async network delay on transport.send so concurrent dispatches overlap if not queued
    let sendCallCount = 0;
    hostTransport.send = vi.fn(async () => {
      sendCallCount += 1;
      const delay = sendCallCount === 1 ? 20 : 5;
      await new Promise((resolve) => setTimeout(resolve, delay));
    });

    const persistSnapshot = vi.fn().mockResolvedValue(undefined);
    const module = createTestModule({
      // Allow same player to act twice consecutively for this concurrency test
      validateAction: () => ({ valid: true }),
      applyAction: (state, action, actorSeatId) => ({
        turnSeatId: state.turnSeatId,
        moves: [...state.moves, { seatId: actorSeatId, value: action.value }],
      }),
    });

    const controller = new MatchController({
      module,
      transport: hostTransport,
      mySeatId: 'seat-0',
      persistSnapshot,
    });

    const snapshots: MatchSnapshot<TestState>[] = [];
    controller.subscribe((snap) => snapshots.push(snap));

    controller.start({ turnSeatId: 'seat-0', moves: [] }, 0, true);

    const [res1, res2] = await Promise.all([
      controller.dispatchAction({ type: 'MOVE', value: 10 }, 'seat-0'),
      controller.dispatchAction({ type: 'MOVE', value: 20 }, 'seat-0'),
    ]);

    expect(res1).toEqual({ ok: true });
    expect(res2).toEqual({ ok: true });

    expect(snapshots.map((s) => s.stateVersion)).toEqual([0, 1, 2]);
    expect(snapshots[2].state.moves).toEqual([
      { seatId: 'seat-0', value: 10 },
      { seatId: 'seat-0', value: 20 },
    ]);

    await vi.waitFor(() => {
      expect(persistSnapshot).toHaveBeenCalledTimes(2);
    });
    expect(persistSnapshot).toHaveBeenNthCalledWith(
      1,
      0,
      expect.objectContaining({
        moves: [{ seatId: 'seat-0', value: 10 }],
      }),
      1
    );
    expect(persistSnapshot).toHaveBeenNthCalledWith(
      2,
      1,
      expect.objectContaining({
        moves: [
          { seatId: 'seat-0', value: 10 },
          { seatId: 'seat-0', value: 20 },
        ],
      }),
      2
    );

    expect(hostTransport.send).toHaveBeenCalledTimes(2);
    expect(hostTransport.send).toHaveBeenNthCalledWith(1, {
      type: 'STATE_SYNC',
      payload: expect.objectContaining({
        stateVersion: 1,
        lastActorSeatId: 'seat-0',
      }),
    });
    expect(hostTransport.send).toHaveBeenNthCalledWith(2, {
      type: 'STATE_SYNC',
      payload: expect.objectContaining({
        stateVersion: 2,
        lastActorSeatId: 'seat-0',
      }),
    });

    controller.stop();
  });

  it('rejects invalid or stale double-click actions via ACTION_REJECTED without mutating state', async () => {
    const { hostTransport, guestTransport, sentEvents } =
      createMockTransportPair();
    const persistSnapshot = vi.fn().mockResolvedValue(undefined);
    const module = createTestModule();

    const host = new MatchController({
      module,
      transport: hostTransport,
      mySeatId: 'seat-0',
      persistSnapshot,
    });
    const guest = new MatchController({
      module,
      transport: guestTransport,
      mySeatId: 'seat-1',
      persistSnapshot: vi.fn().mockResolvedValue(undefined),
    });

    const initialState: TestState = { turnSeatId: 'seat-1', moves: [] };
    host.start(initialState, 0, true);
    guest.start(initialState, 0, false);

    // Guest double-clicks on its turn (seat-1); first moves turn to seat-0, second fails validateAction
    const [res1, res2] = await Promise.all([
      guest.dispatchAction({ type: 'MOVE', value: 1 }),
      guest.dispatchAction({ type: 'MOVE', value: 2 }),
    ]);

    expect(res1).toEqual({ ok: true });
    expect(res2).toEqual({ ok: false, reason: 'Chưa tới lượt của bạn' });

    expect(host.getSnapshot()?.stateVersion).toBe(1);
    expect(guest.getSnapshot()?.stateVersion).toBe(1);
    expect(host.getSnapshot()?.state.moves).toEqual([
      { seatId: 'seat-1', value: 1 },
    ]);
    await vi.waitFor(() => {
      expect(persistSnapshot).toHaveBeenCalledTimes(1);
    });

    const rejectedEvents = sentEvents.filter(
      (e) => e.type === 'ACTION_REJECTED'
    );
    expect(rejectedEvents).toHaveLength(1);
    expect(rejectedEvents[0]).toEqual({
      type: 'ACTION_REJECTED',
      payload: expect.objectContaining({
        targetSeatId: 'seat-1',
        reason: 'Chưa tới lượt của bạn',
      }),
    });

    host.stop();
    guest.stop();
  });

  it('accepts full snapshot from STATE_SYNC when stateVersion jumps ahead and ignores stale versions', () => {
    const { guestTransport, emitToGuest } = createMockTransportPair();
    const module = createTestModule();

    const guest = new MatchController({
      module,
      transport: guestTransport,
      mySeatId: 'seat-1',
      persistSnapshot: vi.fn().mockResolvedValue(undefined),
    });

    const snapshots: MatchSnapshot<TestState>[] = [];
    guest.subscribe((snap) => snapshots.push(snap));

    guest.start({ turnSeatId: 'seat-0', moves: [] }, 1, false);
    expect(snapshots).toHaveLength(1);

    // Version jumps from 1 -> 4
    const jumpedState: TestState = {
      turnSeatId: 'seat-0',
      moves: [
        { seatId: 'seat-0', value: 1 },
        { seatId: 'seat-1', value: 2 },
        { seatId: 'seat-0', value: 3 },
      ],
    };
    emitToGuest({
      type: 'STATE_SYNC',
      payload: {
        stateVersion: 4,
        gameState: jumpedState,
        lastActorSeatId: 'seat-0',
      },
    });

    expect(snapshots).toHaveLength(2);
    expect(guest.getSnapshot()?.stateVersion).toBe(4);
    expect(guest.getSnapshot()?.state).toEqual(jumpedState);

    // Stale version 3 (and duplicate version 4) should be ignored
    emitToGuest({
      type: 'STATE_SYNC',
      payload: {
        stateVersion: 3,
        gameState: { turnSeatId: 'seat-1', moves: [] },
        lastActorSeatId: 'seat-1',
      },
    });
    emitToGuest({
      type: 'STATE_SYNC',
      payload: {
        stateVersion: 4,
        gameState: { turnSeatId: 'seat-1', moves: [] },
        lastActorSeatId: 'seat-1',
      },
    });

    expect(snapshots).toHaveLength(2);
    expect(guest.getSnapshot()?.stateVersion).toBe(4);
    expect(guest.getSnapshot()?.state).toEqual(jumpedState);

    guest.stop();
  });

  it('catches runtime exceptions thrown by engine.applyAction and sets moduleError instead of crashing', async () => {
    const { hostTransport, guestTransport } = createMockTransportPair();
    const persistSnapshot = vi.fn().mockResolvedValue(undefined);
    const module = createTestModule({
      applyAction: () => {
        throw new Error('boom');
      },
    });

    const host = new MatchController({
      module,
      transport: hostTransport,
      mySeatId: 'seat-0',
      persistSnapshot,
    });
    const guest = new MatchController({
      module,
      transport: guestTransport,
      mySeatId: 'seat-1',
      persistSnapshot: vi.fn().mockResolvedValue(undefined),
    });

    const initialState: TestState = { turnSeatId: 'seat-0', moves: [] };
    host.start(initialState, 0, true);
    guest.start(initialState, 0, false);

    // Local Host dispatch throws inside applyAction
    const hostResult = await host.dispatchAction({ type: 'MOVE', value: 1 });
    expect(hostResult.ok).toBe(false);
    expect(hostResult.reason).toContain('boom');
    expect(host.getSnapshot()?.moduleError).toContain('boom');
    expect(host.getSnapshot()?.stateVersion).toBe(0);
    expect(persistSnapshot).not.toHaveBeenCalled();

    // Remote Guest dispatch also triggers applyAction throw -> Guest gets ACTION_REJECTED cleanly
    const module2 = createTestModule({
      applyAction: () => {
        throw new Error('remote-boom');
      },
    });
    host.stop();
    guest.stop();

    const { hostTransport: ht2, guestTransport: gt2 } =
      createMockTransportPair();
    const host2 = new MatchController({
      module: module2,
      transport: ht2,
      mySeatId: 'seat-0',
      persistSnapshot,
    });
    const guest2 = new MatchController({
      module: module2,
      transport: gt2,
      mySeatId: 'seat-1',
      persistSnapshot: vi.fn().mockResolvedValue(undefined),
    });

    const s2: TestState = { turnSeatId: 'seat-1', moves: [] };
    host2.start(s2, 0, true);
    guest2.start(s2, 0, false);

    const guestResult = await guest2.dispatchAction({ type: 'MOVE', value: 5 });
    expect(guestResult.ok).toBe(false);
    expect(guestResult.reason).toContain('remote-boom');
    expect(host2.getSnapshot()?.moduleError).toContain('remote-boom');
    expect(host2.getSnapshot()?.stateVersion).toBe(0);

    host2.stop();
    guest2.stop();
  });

  it('catches runtime exceptions in validateAction, getPhaseStatus, and getPlayerView without crashing', async () => {
    const { hostTransport } = createMockTransportPair();
    const persistSnapshot = vi.fn().mockResolvedValue(undefined);

    const module = createTestModule({
      validateAction: () => {
        throw new Error('validate-boom');
      },
      getPlayerView: () => {
        throw new Error('view-boom');
      },
    });

    const host = new MatchController({
      module,
      transport: hostTransport,
      mySeatId: 'seat-0',
      persistSnapshot,
    });
    const initialState: TestState = { turnSeatId: 'seat-0', moves: [] };
    host.start(initialState, 0, true);

    const res = await host.dispatchAction({ type: 'MOVE', value: 1 });
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('validate-boom');
    expect(host.getSnapshot()?.moduleError).toContain('validate-boom');

    // getPlayerView throws -> falls back to raw state and updates moduleError
    const viewState = host.getPlayerViewState('seat-0');
    expect(viewState).toEqual(initialState);
    expect(host.getSnapshot()?.moduleError).toContain('view-boom');

    // getPhaseStatus throws -> sets moduleError without throwing from start/action
    const badPhaseModule = createTestModule({
      getPhaseStatus: () => {
        throw new Error('phase-boom');
      },
    });
    const hostPhase = new MatchController({
      module: badPhaseModule,
      transport: hostTransport,
      mySeatId: 'seat-0',
      persistSnapshot,
    });
    expect(() => hostPhase.start(initialState, 0, true)).not.toThrow();
    expect(hostPhase.getSnapshot()?.moduleError).toContain('phase-boom');

    const resPhase = await hostPhase.dispatchAction({ type: 'MOVE', value: 1 });
    expect(resPhase.ok).toBe(false);
    expect(resPhase.reason).toContain('phase-boom');
    expect(hostPhase.getSnapshot()?.stateVersion).toBe(0);

    host.stop();
    hostPhase.stop();
  });

  it('times out Guest dispatchAction after 5000ms if no matching STATE_SYNC or ACTION_REJECTED arrives', async () => {
    vi.useFakeTimers();
    const { guestTransport } = createMockTransportPair();
    // Disconnect from host so no response ever arrives
    guestTransport.send = vi.fn().mockResolvedValue(undefined);

    const guest = new MatchController({
      module: createTestModule(),
      transport: guestTransport,
      mySeatId: 'seat-1',
      persistSnapshot: vi.fn().mockResolvedValue(undefined),
    });

    guest.start({ turnSeatId: 'seat-1', moves: [] }, 0, false);

    let resolved: { ok: boolean; reason?: string } | null = null;
    const promise = guest
      .dispatchAction({ type: 'MOVE', value: 1 })
      .then((r) => {
        resolved = r;
        return r;
      });

    await vi.advanceTimersByTimeAsync(4999);
    expect(resolved).toBeNull();

    await vi.advanceTimersByTimeAsync(1);
    const result = await promise;
    expect(result.ok).toBe(false);
    expect(result.reason).toBeTruthy();

    guest.stop();
  });

  it('logs warning when persistSnapshot fails without stalling subsequent turns', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { hostTransport } = createMockTransportPair();
    const persistSnapshot = vi
      .fn()
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce(undefined);

    const host = new MatchController({
      module: createTestModule(),
      transport: hostTransport,
      mySeatId: 'seat-0',
      persistSnapshot,
    });

    host.start({ turnSeatId: 'seat-0', moves: [] }, 0, true);

    const r1 = await host.dispatchAction({ type: 'MOVE', value: 1 }, 'seat-0');
    const r2 = await host.dispatchAction({ type: 'MOVE', value: 2 }, 'seat-1');

    expect(r1).toEqual({ ok: true });
    expect(r2).toEqual({ ok: true });
    expect(host.getSnapshot()?.stateVersion).toBe(2);
    await vi.waitFor(() => {
      expect(warnSpy).toHaveBeenCalledTimes(1);
    });

    warnSpy.mockRestore();
    host.stop();
  });

  it('supports promoteToHost and demoteFromHost transitions cleanly', async () => {
    const { hostTransport, guestTransport } = createMockTransportPair();
    const persistSnapshot = vi.fn().mockResolvedValue(undefined);
    const module = createTestModule();

    const controller = new MatchController({
      module,
      transport: hostTransport,
      mySeatId: 'seat-1',
      persistSnapshot,
    });

    const s0: TestState = { turnSeatId: 'seat-1', moves: [] };
    controller.start(s0, 3, false);

    // Promote to Host with latest state at version 5
    const latest: TestState = {
      turnSeatId: 'seat-1',
      moves: [{ seatId: 'seat-0', value: 9 }],
    };
    controller.promoteToHost(latest, 5);
    expect(controller.getSnapshot()?.stateVersion).toBe(5);

    const res = await controller.dispatchAction({ type: 'MOVE', value: 4 });
    expect(res).toEqual({ ok: true });
    expect(controller.getSnapshot()?.stateVersion).toBe(6);
    await vi.waitFor(() => {
      expect(persistSnapshot).toHaveBeenCalledWith(5, expect.anything(), 6);
    });

    // Demote back to Guest -> subsequent dispatch sends PLAYER_ACTION instead of applying locally
    controller.demoteFromHost();
    const sendSpy = vi.fn().mockResolvedValue(undefined);
    const guestOnly = new MatchController({
      module,
      transport: { ...guestTransport, send: sendSpy },
      mySeatId: 'seat-1',
      persistSnapshot,
    });
    guestOnly.start(latest, 5, true);
    guestOnly.demoteFromHost();

    const pending = guestOnly.dispatchAction({ type: 'MOVE', value: 7 });
    expect(sendSpy).toHaveBeenCalledWith({
      type: 'PLAYER_ACTION',
      payload: expect.objectContaining({
        actorSeatId: 'seat-1',
        clientStateVersion: 5,
      }),
    });

    // stop() resolves pending guest action without waiting 5000ms
    guestOnly.stop();
    const stoppedRes = await pending;
    expect(stoppedRes.ok).toBe(false);

    controller.stop();
  });

  it('defers moduleError notification via microtask when getPlayerView throws and prevents subscriber recursion', async () => {
    const { hostTransport } = createMockTransportPair();
    const module = createTestModule({
      getPlayerView: () => {
        throw new Error('view-boom');
      },
    });

    const controller = new MatchController({
      module,
      transport: hostTransport,
      mySeatId: 'seat-0',
      persistSnapshot: vi.fn().mockResolvedValue(undefined),
    });

    const initialState: TestState = { turnSeatId: 'seat-0', moves: [] };
    controller.start(initialState, 0, true);

    const receivedErrors: Array<string | null> = [];
    controller.subscribe((snap) => {
      receivedErrors.push(snap.moduleError);
      // Subscriber reading getPlayerViewState during notification must not trigger infinite recursion
      const fallback = controller.getPlayerViewState('seat-0');
      expect(fallback).toEqual(initialState);
    });

    // Synchronous call must NOT emit synchronously inside getPlayerViewState
    const view = controller.getPlayerViewState('seat-0');
    expect(view).toEqual(initialState);
    expect(receivedErrors).toEqual([]);

    // Microtask delivers exactly one notification despite subscriber calling getPlayerViewState again
    await Promise.resolve();
    expect(receivedErrors).toEqual(['view-boom']);

    // Further calls with the same error do not spam duplicate notifications
    controller.getPlayerViewState('seat-0');
    await Promise.resolve();
    expect(receivedErrors).toEqual(['view-boom']);

    controller.stop();
  });

  it('serializes persistSnapshot calls in version order without stalling subsequent turns and skips if demoted', async () => {
    const { hostTransport } = createMockTransportPair();
    const persistTimeline: string[] = [];

    const persistSnapshot = vi.fn(
      async (expectedVersion: number, _nextState: unknown, nextVersion: number) => {
        persistTimeline.push(`start:${expectedVersion}->${nextVersion}`);
        const delayMs = expectedVersion === 0 ? 30 : 5;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        persistTimeline.push(`end:${expectedVersion}->${nextVersion}`);
      }
    );

    const module = createTestModule({
      validateAction: () => ({ valid: true }),
      applyAction: (state, action, actorSeatId) => ({
        turnSeatId: state.turnSeatId,
        moves: [...state.moves, { seatId: actorSeatId, value: action.value }],
      }),
    });

    const host = new MatchController({
      module,
      transport: hostTransport,
      mySeatId: 'seat-0',
      persistSnapshot,
    });

    host.start({ turnSeatId: 'seat-0', moves: [] }, 0, true);

    const [r1, r2] = await Promise.all([
      host.dispatchAction({ type: 'MOVE', value: 1 }, 'seat-0'),
      host.dispatchAction({ type: 'MOVE', value: 2 }, 'seat-0'),
    ]);

    // Both turns finish immediately without waiting for slow 30ms DB persistence
    expect(r1).toEqual({ ok: true });
    expect(r2).toEqual({ ok: true });
    expect(host.getSnapshot()?.stateVersion).toBe(2);

    // Wait for serialized persistQueue to drain
    await vi.waitFor(() => {
      expect(persistTimeline).toHaveLength(4);
    });
    expect(persistTimeline).toEqual([
      'start:0->1',
      'end:0->1',
      'start:1->2',
      'end:1->2',
    ]);

    // Verify demoteFromHost cancels queued persistSnapshot that has not started yet
    const delay30 = (
      expectedVersion: number,
      _nextState: unknown,
      nextVersion: number
    ) => {
      persistTimeline.push(`start:${expectedVersion}->${nextVersion}`);
      return new Promise<void>((resolve) => {
        setTimeout(() => {
          persistTimeline.push(`end:${expectedVersion}->${nextVersion}`);
          resolve();
        }, 30);
      });
    };
    persistSnapshot.mockImplementationOnce(delay30);

    const [r3, r4] = await Promise.all([
      host.dispatchAction({ type: 'MOVE', value: 3 }, 'seat-0'),
      host.dispatchAction({ type: 'MOVE', value: 4 }, 'seat-0'),
    ]);
    expect(r3).toEqual({ ok: true });
    expect(r4).toEqual({ ok: true });

    // r3's persistSnapshot (2->3) is in-flight for 30ms; demote before it completes so 3->4 is skipped
    host.demoteFromHost();
    await new Promise((resolve) => setTimeout(resolve, 45));
    expect(persistSnapshot).toHaveBeenCalledTimes(3);

    host.stop();
  });

  it('exposes isHostMode, flushPersistence, and syncExternalState helpers', async () => {
    const { hostTransport, guestTransport } = createMockTransportPair();
    let resolvePersist!: () => void;
    let persistDone = false;

    const persistSnapshot = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolvePersist = () => {
            persistDone = true;
            resolve();
          };
        })
    );

    const module = createTestModule();
    const host = new MatchController({
      module,
      transport: hostTransport,
      mySeatId: 'seat-0',
      persistSnapshot,
    });
    const guest = new MatchController({
      module,
      transport: guestTransport,
      mySeatId: 'seat-1',
      persistSnapshot: vi.fn().mockResolvedValue(undefined),
    });

    expect(host.isHostMode()).toBe(false);
    host.start({ turnSeatId: 'seat-0', moves: [] }, 0, true);
    guest.start({ turnSeatId: 'seat-0', moves: [] }, 0, false);

    expect(host.isHostMode()).toBe(true);
    expect(guest.isHostMode()).toBe(false);

    await host.dispatchAction({ type: 'MOVE', value: 1 }, 'seat-0');
    expect(persistDone).toBe(false);

    const flushPromise = host.flushPersistence();
    await Promise.resolve();
    expect(persistDone).toBe(false);

    resolvePersist();
    await flushPromise;
    expect(persistDone).toBe(true);

    // syncExternalState updates only when version is strictly newer
    const newerState: TestState = {
      turnSeatId: 'seat-1',
      moves: [{ seatId: 'seat-0', value: 1 }],
    };
    guest.syncExternalState(newerState, 3);
    expect(guest.getSnapshot()?.stateVersion).toBe(3);
    expect(guest.getSnapshot()?.state).toEqual(newerState);

    // Older/equal versions are ignored
    guest.syncExternalState({ turnSeatId: 'seat-0', moves: [] }, 2);
    expect(guest.getSnapshot()?.stateVersion).toBe(3);

    host.demoteFromHost();
    expect(host.isHostMode()).toBe(false);

    host.stop();
    guest.stop();
  });
});
