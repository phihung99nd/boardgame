import {
  createSeededRng,
  type BotDifficulty,
  type GameModule,
  type Seat,
} from '@/core';
import type {
  MatchController,
  MatchSnapshot,
} from '@/platform/match/match-controller';

const DEFAULT_DELAY_RANGE_MS: [number, number] = [600, 1200];
const DEFAULT_TIMEOUT_MS = 5_000;
export const DEFAULT_HUMAN_TURN_TIMEOUT_MS = 30_000;

export interface BotRunnerDeps<
  TState,
  TAction,
  TConfig = Record<string, unknown>,
> {
  module: GameModule<TState, TAction, TConfig>;
  controller: MatchController<TState, TAction, TConfig>;
  getSeats: () => Seat[];
  isHost: () => boolean;
  onBotError: (message: string) => void;
  delayRangeMs?: [number, number];
  timeoutMs?: number;
  humanTurnTimeoutMs?: number;
}

interface ActiveTurn {
  turnKey: string;
  stateVersion: number;
  botSeatId: string;
  abortController: AbortController;
  delayTimer: ReturnType<typeof setTimeout> | null;
  timeoutTimer: ReturnType<typeof setTimeout> | null;
  cancelled: boolean;
}

function hashTurnSeed(stateVersion: number, seatId: string): number {
  let hash = 2166136261 ^ stateVersion;
  for (let i = 0; i < seatId.length; i += 1) {
    hash ^= seatId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function formatBotError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === 'string' && err.length > 0) {
    return err;
  }
  return fallback;
}

/**
 * Host-only heuristic Bot Runner.
 * Watches MatchController snapshots, waits a deterministic natural delay
 * via `createSeededRng`, invokes `module.bot.chooseAction` with an
 * `AbortSignal` and timeout guard, and dispatches the resulting action.
 */
export class BotRunner<
  TState,
  TAction,
  TConfig = Record<string, unknown>,
> {
  private readonly deps: BotRunnerDeps<TState, TAction, TConfig>;

  private running = false;
  private unsubscribe: (() => void) | null = null;
  private activeTurn: ActiveTurn | null = null;
  private handledTurnKey: string | null = null;

  constructor(deps: BotRunnerDeps<TState, TAction, TConfig>) {
    this.deps = deps;
  }

  start(): void {
    if (!this.unsubscribe) {
      this.unsubscribe = this.deps.controller.subscribe((snapshot) => {
        this.evaluateSnapshot(snapshot);
      });
    }

    this.running = true;

    const snapshot = this.deps.controller.getSnapshot();
    if (snapshot) {
      this.evaluateSnapshot(snapshot);
    }
  }

  stop(): void {
    this.running = false;
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    this.cancelActiveTurn();
    this.handledTurnKey = null;
  }

  private evaluateSnapshot(snapshot: MatchSnapshot<TState>): void {
    if (!this.running) {
      return;
    }

    if (!this.deps.isHost()) {
      this.clearInFlightTurnKey();
      this.cancelActiveTurn();
      return;
    }

    if (snapshot.phaseStatus.status !== 'playing' || !this.deps.module.bot) {
      this.cancelActiveTurn();
      return;
    }

    const botSeat = this.findActiveBotSeat(snapshot.phaseStatus.activeSeatIds);
    if (botSeat) {
      const turnKey = `${snapshot.stateVersion}:${botSeat.id}`;
      if (this.handledTurnKey === turnKey) {
        return;
      }

      this.cancelActiveTurn();
      const [rawMin, rawMax] = this.deps.delayRangeMs ?? DEFAULT_DELAY_RANGE_MS;
      const minDelay = Math.max(0, Math.min(rawMin, rawMax));
      const maxDelay = Math.max(minDelay, Math.max(rawMin, rawMax));
      const turnSeed = hashTurnSeed(snapshot.stateVersion, botSeat.id);
      const rng = createSeededRng(turnSeed);
      const delayMs = rng.nextInt(minDelay, maxDelay);
      this.scheduleTurn(
        snapshot,
        botSeat,
        turnKey,
        delayMs,
        botSeat.botDifficulty ?? 'normal'
      );
      return;
    }

    const humanTimeoutMs =
      this.deps.humanTurnTimeoutMs ?? DEFAULT_HUMAN_TURN_TIMEOUT_MS;
    if (humanTimeoutMs <= 0) {
      this.cancelActiveTurn();
      return;
    }

    const humanSeat = this.findActiveHumanSeat(snapshot.phaseStatus.activeSeatIds);
    if (!humanSeat) {
      this.cancelActiveTurn();
      return;
    }

    const turnKey = `${snapshot.stateVersion}:${humanSeat.id}`;
    if (this.handledTurnKey === turnKey) {
      return;
    }

    this.cancelActiveTurn();
    this.scheduleTurn(snapshot, humanSeat, turnKey, humanTimeoutMs, 'easy');
  }

  private findActiveBotSeat(activeSeatIds: readonly string[]): Seat | null {
    if (activeSeatIds.length === 0) {
      return null;
    }
    const seats = this.deps.getSeats();
    for (const activeSeatId of activeSeatIds) {
      const seat = seats.find((item) => item.id === activeSeatId && item.isBot);
      if (seat) {
        return seat;
      }
    }
    return null;
  }

  private findActiveHumanSeat(activeSeatIds: readonly string[]): Seat | null {
    if (activeSeatIds.length === 0) {
      return null;
    }
    const seats = this.deps.getSeats();
    for (const activeSeatId of activeSeatIds) {
      const seat = seats.find((item) => item.id === activeSeatId && !item.isBot);
      if (seat) {
        return seat;
      }
    }
    return null;
  }

  private scheduleTurn(
    snapshot: MatchSnapshot<TState>,
    targetSeat: Seat,
    turnKey: string,
    delayMs: number,
    difficulty: BotDifficulty
  ): void {
    const turnSeed = hashTurnSeed(snapshot.stateVersion, targetSeat.id);
    const rng = createSeededRng(turnSeed);
    const botRngSeed = rng.nextInt(1, 0x7fffffff);

    const turn: ActiveTurn = {
      turnKey,
      stateVersion: snapshot.stateVersion,
      botSeatId: targetSeat.id,
      abortController: new AbortController(),
      delayTimer: null,
      timeoutTimer: null,
      cancelled: false,
    };

    this.handledTurnKey = turnKey;
    this.activeTurn = turn;

    turn.delayTimer = setTimeout(() => {
      turn.delayTimer = null;
      void this.executeTurn(turn, difficulty, botRngSeed);
    }, delayMs);
  }

  private async executeTurn(
    turn: ActiveTurn,
    difficulty: BotDifficulty,
    rngSeed: number
  ): Promise<void> {
    if (turn.cancelled || !this.running) {
      return;
    }

    if (!this.deps.isHost()) {
      this.clearInFlightTurnKey(turn);
      this.cancelActiveTurn();
      return;
    }

    const snapshot = this.deps.controller.getSnapshot();
    if (
      !snapshot ||
      snapshot.stateVersion !== turn.stateVersion ||
      snapshot.phaseStatus.status !== 'playing'
    ) {
      this.cancelActiveTurn();
      return;
    }

    const botAdapter = this.deps.module.bot;
    if (!botAdapter) {
      this.cancelActiveTurn();
      return;
    }

    const timeoutMs = this.deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    let action: TAction | null;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        turn.timeoutTimer = setTimeout(() => {
          turn.timeoutTimer = null;
          turn.abortController.abort();
          reject(new Error(`Bot xử lý quá thời gian (${timeoutMs}ms)`));
        }, timeoutMs);
      });

      const actionPromise = Promise.resolve(
        botAdapter.chooseAction({
          state: snapshot.state,
          botSeatId: turn.botSeatId,
          difficulty,
          rngSeed,
          signal: turn.abortController.signal,
        })
      );
      void actionPromise.catch(() => undefined);

      action = await Promise.race([actionPromise, timeoutPromise]);
    } catch (err) {
      if (turn.cancelled || !this.running) {
        return;
      }
      if (!this.deps.isHost()) {
        this.clearInFlightTurnKey(turn);
        this.cancelActiveTurn();
        return;
      }
      if (this.activeTurn === turn) {
        this.activeTurn = null;
      }
      this.deps.onBotError(
        formatBotError(err, 'Lỗi khi Bot suy nghĩ nước đi')
      );
      return;
    } finally {
      if (turn.timeoutTimer !== null) {
        clearTimeout(turn.timeoutTimer);
        turn.timeoutTimer = null;
      }
    }

    if (turn.cancelled || !this.running) {
      return;
    }

    if (!this.deps.isHost()) {
      this.clearInFlightTurnKey(turn);
      this.cancelActiveTurn();
      return;
    }

    const latestSnapshot = this.deps.controller.getSnapshot();
    if (
      !latestSnapshot ||
      latestSnapshot.stateVersion !== turn.stateVersion ||
      latestSnapshot.phaseStatus.status !== 'playing'
    ) {
      if (this.activeTurn === turn) {
        this.activeTurn = null;
      }
      return;
    }

    if (this.activeTurn === turn) {
      this.activeTurn = null;
    }

    if (action === null || action === undefined) {
      this.deps.onBotError('Bot không chọn được nước đi hợp lệ');
      return;
    }

    try {
      const result = await this.deps.controller.dispatchAction(
        action,
        turn.botSeatId
      );
      if (turn.cancelled || !this.running) {
        return;
      }
      if (!result.ok) {
        this.deps.onBotError(
          result.reason ?? 'Nước đi của Bot không hợp lệ'
        );
      }
    } catch (err) {
      if (turn.cancelled || !this.running) {
        return;
      }
      this.deps.onBotError(
        formatBotError(err, 'Lỗi khi gửi nước đi của Bot')
      );
    }
  }

  private clearInFlightTurnKey(turn?: ActiveTurn): void {
    const targetTurn = turn ?? this.activeTurn;
    if (targetTurn && this.handledTurnKey === targetTurn.turnKey) {
      this.handledTurnKey = null;
    }
  }

  private cancelActiveTurn(): void {
    if (!this.activeTurn) {
      return;
    }
    const turn = this.activeTurn;
    this.activeTurn = null;
    turn.cancelled = true;

    if (turn.delayTimer !== null) {
      clearTimeout(turn.delayTimer);
      turn.delayTimer = null;
    }
    if (turn.timeoutTimer !== null) {
      clearTimeout(turn.timeoutTimer);
      turn.timeoutTimer = null;
    }
    turn.abortController.abort();
  }
}
