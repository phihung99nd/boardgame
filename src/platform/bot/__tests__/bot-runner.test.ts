import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type {
  GameBotAdapter,
  GameModule,
  GamePhaseStatus,
  ProtocolEvent,
  RoomTransport,
  Seat,
} from '@/core';
import { MatchController } from '@/platform/match/match-controller';
import { BotRunner } from '../bot-runner';

interface TestState {
  turnSeatId: string;
  moves: Array<{ seatId: string; value: number }>;
  finished?: boolean;
  maxMoves?: number;
}

type TestAction = { type: 'MOVE'; value: number };

function createMockTransport(): RoomTransport {
  const listeners = new Set<(event: ProtocolEvent) => void>();
  return {
    connect: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn().mockResolvedValue(undefined),
    send: vi.fn(async (event: ProtocolEvent) => {
      for (const listener of [...listeners]) {
        listener(event);
      }
    }),
    onEvent: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    onPresenceChange: () => () => undefined,
    getOnlineSeatIds: () => ['seat-0', 'seat-1'],
  };
}

function createSeat(overrides: Partial<Seat> & { id: string; seatIndex: 0 | 1 | 2 | 3 }): Seat {
  return {
    roomId: 'room-1',
    isBot: false,
    isTempReplacement: false,
    botDifficulty: null,
    displayName: `Player ${overrides.seatIndex}`,
    avatarId: 'avatar-1',
    isReady: true,
    joinedAt: '2026-12-20T00:00:00.000Z',
    ...overrides,
  };
}

function createTestModule(
  botAdapter?: GameBotAdapter<TestState, TestAction>
): GameModule<TestState, TestAction> {
  return {
    manifest: {
      id: 'test-bot-game',
      name: 'Test Bot Game',
      shortDescription: 'Test',
      rulesSummary: ['Rule 1'],
      minPlayers: 2,
      maxPlayers: 4,
      estimatedMinutes: 5,
      tags: ['test'],
      supportsBots: true,
      botDifficulties: ['easy', 'normal'],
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
          return { valid: false, reason: 'Nước đi không hợp lệ' };
        }
        return { valid: true };
      },
      applyAction: (state, action, actorSeatId) => {
        const nextMoves = [...state.moves, { seatId: actorSeatId, value: action.value }];
        const finished = state.maxMoves !== undefined && nextMoves.length >= state.maxMoves;
        return {
          ...state,
          turnSeatId: actorSeatId === 'seat-0' ? 'seat-1' : 'seat-0',
          moves: nextMoves,
          finished,
        };
      },
      getPhaseStatus: (state): GamePhaseStatus => ({
        status: state.finished ? 'finished' : 'playing',
        activeSeatIds: state.finished ? [] : [state.turnSeatId],
      }),
    },
    bot: botAdapter ?? {
      chooseAction: vi.fn(async () => ({ type: 'MOVE' as const, value: 1 })),
    },
    BoardComponent: () => null,
  };
}

function setupHarness(options?: {
  seats?: Seat[];
  initialState?: TestState;
  isHost?: () => boolean;
  botAdapter?: GameBotAdapter<TestState, TestAction>;
  delayRangeMs?: [number, number];
  timeoutMs?: number;
}) {
  const transport = createMockTransport();
  const module = createTestModule(options?.botAdapter);
  const controller = new MatchController<TestState, TestAction>({
    module,
    transport,
    mySeatId: 'seat-0',
    persistSnapshot: vi.fn().mockResolvedValue(undefined),
  });
  const seats = options?.seats ?? [
    createSeat({ id: 'seat-0', seatIndex: 0, isBot: false }),
    createSeat({
      id: 'seat-1',
      seatIndex: 1,
      isBot: true,
      botDifficulty: 'normal',
    }),
  ];
  const onBotError = vi.fn();
  const isHostFn = options?.isHost ?? (() => true);

  const runner = new BotRunner({
    module,
    controller,
    getSeats: () => seats,
    isHost: isHostFn,
    onBotError,
    delayRangeMs: options?.delayRangeMs,
    timeoutMs: options?.timeoutMs,
  });

  const initialState: TestState = options?.initialState ?? {
    turnSeatId: 'seat-1',
    moves: [],
  };

  return {
    module,
    controller,
    runner,
    seats,
    onBotError,
    initialState,
    transport,
  };
}

describe('BotRunner', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('never executes when client is not Host', async () => {
    const chooseAction = vi.fn(async () => ({ type: 'MOVE' as const, value: 1 }));
    const { controller, runner, initialState } = setupHarness({
      isHost: () => false,
      botAdapter: { chooseAction },
    });
    const dispatchSpy = vi.spyOn(controller, 'dispatchAction');

    controller.start(initialState, 1, false);
    runner.start();

    await vi.advanceTimersByTimeAsync(5000);

    expect(chooseAction).not.toHaveBeenCalled();
    expect(dispatchSpy).not.toHaveBeenCalled();

    runner.stop();
  });

  it('aborts pending delay without executing if Host status is lost before delay ends', async () => {
    let host = true;
    const chooseAction = vi.fn(async () => ({ type: 'MOVE' as const, value: 1 }));
    const { controller, runner, initialState } = setupHarness({
      isHost: () => host,
      botAdapter: { chooseAction },
    });
    const dispatchSpy = vi.spyOn(controller, 'dispatchAction');

    controller.start(initialState, 1, true);
    runner.start();

    await vi.advanceTimersByTimeAsync(400);
    host = false;
    await vi.advanceTimersByTimeAsync(2000);

    expect(chooseAction).not.toHaveBeenCalled();
    expect(dispatchSpy).not.toHaveBeenCalled();

    runner.stop();
  });

  it('waits 600-1200ms then dispatches bot action on Host, including isTempReplacement bots', async () => {
    const chooseAction = vi.fn(async () => ({ type: 'MOVE' as const, value: 2 }));
    const tempBotSeats = [
      createSeat({ id: 'seat-0', seatIndex: 0, isBot: false }),
      createSeat({
        id: 'seat-1',
        seatIndex: 1,
        isBot: true,
        isTempReplacement: true,
        botDifficulty: 'normal',
        displayName: 'Minh (Bot)',
      }),
    ];
    const { controller, runner, initialState, onBotError } = setupHarness({
      seats: tempBotSeats,
      botAdapter: { chooseAction },
    });
    const dispatchSpy = vi.spyOn(controller, 'dispatchAction');

    controller.start(initialState, 1, true);
    runner.start();

    await vi.advanceTimersByTimeAsync(500);
    expect(chooseAction).not.toHaveBeenCalled();
    expect(dispatchSpy).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(700);
    expect(chooseAction).toHaveBeenCalledTimes(1);
    expect(chooseAction).toHaveBeenCalledWith(
      expect.objectContaining({
        state: initialState,
        botSeatId: 'seat-1',
        difficulty: 'normal',
        rngSeed: expect.any(Number),
        signal: expect.any(AbortSignal),
      })
    );
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
    expect(dispatchSpy).toHaveBeenCalledWith({ type: 'MOVE', value: 2 }, 'seat-1');
    expect(controller.getSnapshot()?.stateVersion).toBe(2);
    expect(controller.getSnapshot()?.state.moves).toEqual([{ seatId: 'seat-1', value: 2 }]);
    expect(onBotError).not.toHaveBeenCalled();

    runner.stop();
  });

  it('aborts pending delay and in-flight chooseAction immediately on stop() without dispatching ghost moves', async () => {
    let capturedSignal: AbortSignal | null = null;
    let resolvePendingMove: ((action: TestAction) => void) | null = null;

    const chooseAction = vi.fn(
      ({ signal }: { signal: AbortSignal }) =>
        new Promise<TestAction>((resolve) => {
          capturedSignal = signal;
          resolvePendingMove = resolve;
        })
    );

    const { controller, runner, initialState, onBotError } = setupHarness({
      botAdapter: { chooseAction },
      delayRangeMs: [200, 200],
    });
    const dispatchSpy = vi.spyOn(controller, 'dispatchAction');

    controller.start(initialState, 1, true);
    runner.start();

    // Advance past 200ms delay so chooseAction is in-flight
    await vi.advanceTimersByTimeAsync(250);
    expect(chooseAction).toHaveBeenCalledTimes(1);
    expect(capturedSignal).not.toBeNull();
    expect(capturedSignal!.aborted).toBe(false);

    // Stop immediately aborts signal
    runner.stop();
    expect(capturedSignal!.aborted).toBe(true);

    // Resolve delayed promise after stop() — must NOT dispatch ghost move
    resolvePendingMove!({ type: 'MOVE', value: 5 });
    await vi.advanceTimersByTimeAsync(5000);

    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(onBotError).not.toHaveBeenCalled();
  });

  it('aborts pending delay on stop() before chooseAction is even invoked', async () => {
    const chooseAction = vi.fn(async () => ({ type: 'MOVE' as const, value: 1 }));
    const { controller, runner, initialState } = setupHarness({
      botAdapter: { chooseAction },
    });
    const dispatchSpy = vi.spyOn(controller, 'dispatchAction');

    controller.start(initialState, 1, true);
    runner.start();

    await vi.advanceTimersByTimeAsync(400);
    runner.stop();
    await vi.advanceTimersByTimeAsync(5000);

    expect(chooseAction).not.toHaveBeenCalled();
    expect(dispatchSpy).not.toHaveBeenCalled();
  });

  it('aborts stale in-flight chooseAction when stateVersion advances externally', async () => {
    let capturedSignal: AbortSignal | null = null;
    let resolvePendingMove: ((action: TestAction) => void) | null = null;

    const chooseAction = vi.fn(({ state, signal }: { state: TestState; signal: AbortSignal }) => {
      if (state.moves.length === 0) {
        return new Promise<TestAction>((resolve) => {
          capturedSignal = signal;
          resolvePendingMove = resolve;
        });
      }
      return Promise.resolve({ type: 'MOVE' as const, value: 9 });
    });

    const { controller, runner, initialState, transport } = setupHarness({
      botAdapter: { chooseAction },
      delayRangeMs: [200, 200],
    });
    const dispatchSpy = vi.spyOn(controller, 'dispatchAction');

    controller.start(initialState, 1, true);
    runner.start();

    await vi.advanceTimersByTimeAsync(250);
    expect(capturedSignal).not.toBeNull();
    expect(capturedSignal!.aborted).toBe(false);

    // External STATE_SYNC bumps stateVersion to 2 while still seat-1's turn
    await transport.send({
      type: 'STATE_SYNC',
      payload: {
        stateVersion: 2,
        gameState: {
          turnSeatId: 'seat-1',
          moves: [{ seatId: 'seat-0', value: 1 }],
        } satisfies TestState,
        lastActorSeatId: 'seat-0',
      },
    });

    expect(capturedSignal!.aborted).toBe(true);

    // Old chooseAction resolves late -> must be ignored as ghost move
    resolvePendingMove!({ type: 'MOVE', value: 99 });
    await vi.advanceTimersByTimeAsync(250);

    expect(dispatchSpy).toHaveBeenCalledTimes(1);
    expect(dispatchSpy).toHaveBeenCalledWith({ type: 'MOVE', value: 9 }, 'seat-1');

    runner.stop();
  });

  describe('error & timeout guards without infinite retry', () => {
    it('times out after 5000ms when chooseAction hangs, aborts signal, calls onBotError, and does not retry', async () => {
      let capturedSignal: AbortSignal | null = null;
      const chooseAction = vi.fn(
        ({ signal }: { signal: AbortSignal }) =>
          new Promise<TestAction>(() => {
            capturedSignal = signal;
          })
      );

      const { controller, runner, initialState, onBotError } = setupHarness({
        botAdapter: { chooseAction },
        delayRangeMs: [600, 600],
        timeoutMs: 5000,
      });
      const dispatchSpy = vi.spyOn(controller, 'dispatchAction');

      controller.start(initialState, 1, true);
      runner.start();

      // Advance past 600ms delay + 4900ms (not yet timed out)
      await vi.advanceTimersByTimeAsync(5500);
      expect(chooseAction).toHaveBeenCalledTimes(1);
      expect(capturedSignal!.aborted).toBe(false);
      expect(onBotError).not.toHaveBeenCalled();

      // Cross 5000ms timeout mark (600 + 5000 = 5600ms)
      await vi.advanceTimersByTimeAsync(150);
      expect(capturedSignal!.aborted).toBe(true);
      expect(onBotError).toHaveBeenCalledTimes(1);
      expect(dispatchSpy).not.toHaveBeenCalled();

      // Advance more time to ensure no infinite retry on same (stateVersion, botSeatId)
      await vi.advanceTimersByTimeAsync(10000);
      expect(chooseAction).toHaveBeenCalledTimes(1);
      expect(onBotError).toHaveBeenCalledTimes(1);

      runner.stop();
    });

    it('reports error and does not retry when chooseAction rejects', async () => {
      const chooseAction = vi.fn(async () => {
        throw new Error('Bot crash');
      });

      const { controller, runner, initialState, onBotError } = setupHarness({
        botAdapter: { chooseAction },
        delayRangeMs: [600, 600],
      });
      const dispatchSpy = vi.spyOn(controller, 'dispatchAction');

      controller.start(initialState, 1, true);
      runner.start();

      await vi.advanceTimersByTimeAsync(700);
      expect(chooseAction).toHaveBeenCalledTimes(1);
      expect(onBotError).toHaveBeenCalledTimes(1);
      expect(onBotError).toHaveBeenCalledWith(expect.stringContaining('Bot crash'));
      expect(dispatchSpy).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(5000);
      expect(chooseAction).toHaveBeenCalledTimes(1);

      runner.stop();
    });

    it('reports error and does not loop infinitely when bot returns an illegal move', async () => {
      const chooseAction = vi.fn(async () => ({ type: 'MOVE' as const, value: -1 }));

      const { controller, runner, initialState, onBotError } = setupHarness({
        botAdapter: { chooseAction },
        delayRangeMs: [600, 600],
      });

      controller.start(initialState, 1, true);
      runner.start();

      await vi.advanceTimersByTimeAsync(700);
      expect(chooseAction).toHaveBeenCalledTimes(1);
      expect(onBotError).toHaveBeenCalledTimes(1);
      expect(onBotError).toHaveBeenCalledWith('Nước đi không hợp lệ');

      await vi.advanceTimersByTimeAsync(5000);
      expect(chooseAction).toHaveBeenCalledTimes(1);
      expect(onBotError).toHaveBeenCalledTimes(1);

      runner.stop();
    });

    it('reports error and does not retry when chooseAction returns null', async () => {
      const chooseAction = vi.fn(async () => null);

      const { controller, runner, initialState, onBotError } = setupHarness({
        botAdapter: { chooseAction },
        delayRangeMs: [600, 600],
      });
      const dispatchSpy = vi.spyOn(controller, 'dispatchAction');

      controller.start(initialState, 1, true);
      runner.start();

      await vi.advanceTimersByTimeAsync(700);
      expect(chooseAction).toHaveBeenCalledTimes(1);
      expect(onBotError).toHaveBeenCalledTimes(1);
      expect(dispatchSpy).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(5000);
      expect(chooseAction).toHaveBeenCalledTimes(1);

      runner.stop();
    });
  });

  it('chains consecutive bot turns naturally as stateVersion increments until finished', async () => {
    const chooseAction = vi.fn(async ({ botSeatId }: { botSeatId: string }) => ({
      type: 'MOVE' as const,
      value: botSeatId === 'seat-0' ? 1 : 2,
    }));

    const twoBotSeats = [
      createSeat({ id: 'seat-0', seatIndex: 0, isBot: true, botDifficulty: 'easy' }),
      createSeat({ id: 'seat-1', seatIndex: 1, isBot: true, botDifficulty: 'normal' }),
    ];

    const { controller, runner, onBotError } = setupHarness({
      seats: twoBotSeats,
      initialState: {
        turnSeatId: 'seat-0',
        moves: [],
        maxMoves: 3,
      },
      botAdapter: { chooseAction },
    });

    controller.start({ turnSeatId: 'seat-0', moves: [], maxMoves: 3 }, 1, true);
    runner.start();

    // 3 turns, each at most 1200ms -> after 4000ms all 3 turns should complete and stop
    await vi.advanceTimersByTimeAsync(4000);

    const snapshot = controller.getSnapshot();
    expect(snapshot?.stateVersion).toBe(4);
    expect(snapshot?.phaseStatus.status).toBe('finished');
    expect(snapshot?.state.moves).toEqual([
      { seatId: 'seat-0', value: 1 },
      { seatId: 'seat-1', value: 2 },
      { seatId: 'seat-0', value: 1 },
    ]);
    expect(chooseAction).toHaveBeenCalledTimes(3);
    expect(onBotError).not.toHaveBeenCalled();

    // Ensure no further calls after game finished
    await vi.advanceTimersByTimeAsync(5000);
    expect(chooseAction).toHaveBeenCalledTimes(3);

    runner.stop();
  });

  it('schedules each (stateVersion, botSeatId) at most once and avoids Math.random()', async () => {
    const randomSpy = vi.spyOn(Math, 'random');
    const chooseAction = vi.fn(async () => ({ type: 'MOVE' as const, value: 1 }));
    const { controller, runner, initialState } = setupHarness({
      botAdapter: { chooseAction },
    });

    controller.start(initialState, 1, true);
    runner.start();
    runner.start();

    await vi.advanceTimersByTimeAsync(1300);
    expect(chooseAction).toHaveBeenCalledTimes(1);
    expect(randomSpy).not.toHaveBeenCalled();

    runner.stop();
  });

  it('starts executing bot turns when promoted to Host mid-match', async () => {
    let host = false;
    const chooseAction = vi.fn(async () => ({ type: 'MOVE' as const, value: 3 }));
    const { controller, runner, initialState } = setupHarness({
      isHost: () => host,
      botAdapter: { chooseAction },
    });

    controller.start(initialState, 1, false);
    runner.start();

    await vi.advanceTimersByTimeAsync(2000);
    expect(chooseAction).not.toHaveBeenCalled();

    // Promote client to Host
    host = true;
    controller.promoteToHost(initialState, 1);

    await vi.advanceTimersByTimeAsync(1200);
    expect(chooseAction).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot()?.stateVersion).toBe(2);

    runner.stop();
  });

  it('auto-dispatches a valid fallback action when a human player times out', async () => {
    const chooseAction = vi.fn(async () => ({ type: 'MOVE' as const, value: 9 }));
    const { controller, runner, initialState } = setupHarness({
      seats: [
        createSeat({ id: 'seat-0', seatIndex: 0, isBot: false }),
        createSeat({ id: 'seat-1', seatIndex: 1, isBot: false }),
      ],
      initialState: {
        ...{ turnSeatId: 'seat-0', moves: [], maxMoves: 3 },
      },
      botAdapter: { chooseAction },
    });

    controller.start(initialState, 1, true);
    runner.start();

    // Before 30s timeout: no auto-action
    await vi.advanceTimersByTimeAsync(29_000);
    expect(chooseAction).not.toHaveBeenCalled();

    // At 30s: auto-action executes for seat-0
    await vi.advanceTimersByTimeAsync(1_500);
    expect(chooseAction).toHaveBeenCalledTimes(1);
    expect(chooseAction).toHaveBeenCalledWith(
      expect.objectContaining({
        botSeatId: 'seat-0',
        difficulty: 'easy',
      })
    );
    expect(controller.getSnapshot()?.state.moves).toEqual([{ seatId: 'seat-0', value: 9 }]);

    runner.stop();
  });
});
