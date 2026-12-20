import type {
  GameModule,
  GamePhaseStatus,
  ProtocolEvent,
  RoomTransport,
} from '@/core';

const DEFAULT_ACTION_TIMEOUT_MS = 5_000;

const FALLBACK_PHASE_STATUS: GamePhaseStatus = {
  status: 'playing',
  activeSeatIds: [],
};

export interface MatchSnapshot<TState> {
  state: TState;
  stateVersion: number;
  phaseStatus: GamePhaseStatus;
  moduleError: string | null;
}

export interface MatchActionResult {
  ok: boolean;
  reason?: string;
}

export interface MatchControllerDeps<
  TState,
  TAction,
  TConfig = Record<string, unknown>,
> {
  module: GameModule<TState, TAction, TConfig>;
  transport: RoomTransport;
  mySeatId: string;
  persistSnapshot: (
    expectedVersion: number,
    nextState: unknown,
    nextVersion: number
  ) => Promise<void>;
  actionTimeoutMs?: number;
}

interface PendingGuestAction {
  actorSeatId: string;
  timer: ReturnType<typeof setTimeout>;
  resolve: (result: MatchActionResult) => void;
}

function formatError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === 'string' && err.length > 0) {
    return err;
  }
  return fallback;
}

/**
 * Host-authoritative match state controller.
 * Serializes action execution on the Host via Promise chaining, isolates
 * GameEngine runtime errors into `moduleError`, broadcasts `STATE_SYNC` /
 * `ACTION_REJECTED`, and synchronizes Guest state snapshots.
 */
export class MatchController<
  TState,
  TAction,
  TConfig = Record<string, unknown>,
> {
  private readonly deps: MatchControllerDeps<TState, TAction, TConfig>;
  private readonly listeners = new Set<
    (snapshot: MatchSnapshot<TState>) => void
  >();
  private readonly pendingGuestActions = new Map<string, PendingGuestAction>();

  private started = false;
  private isHost = false;
  private state!: TState;
  private stateVersion = 0;
  private phaseStatus: GamePhaseStatus = FALLBACK_PHASE_STATUS;
  private moduleError: string | null = null;
  private actionQueue: Promise<void> = Promise.resolve();
  private persistQueue: Promise<void> = Promise.resolve();
  private unsubscribeTransport: (() => void) | null = null;

  constructor(deps: MatchControllerDeps<TState, TAction, TConfig>) {
    this.deps = deps;
  }

  start(initialState: TState, initialVersion: number, isHost: boolean): void {
    this.cleanupSession();

    this.started = true;
    this.isHost = isHost;
    this.state = initialState;
    this.stateVersion = initialVersion;
    this.actionQueue = Promise.resolve();
    this.persistQueue = Promise.resolve();

    const phaseResult = this.safeGetPhaseStatus(initialState);
    this.phaseStatus = phaseResult.phaseStatus;
    this.moduleError = phaseResult.error;

    this.ensureTransportSubscribed();
    this.emitSnapshot();
  }

  stop(): void {
    this.started = false;
    this.isHost = false;
    this.cleanupSession();
  }

  promoteToHost(latestState: TState, latestVersion: number): void {
    this.clearPendingGuestActions('Đã chuyển quyền chủ phòng');

    this.started = true;
    this.isHost = true;
    this.state = latestState;
    this.stateVersion = latestVersion;
    this.actionQueue = Promise.resolve();
    this.persistQueue = Promise.resolve();

    const phaseResult = this.safeGetPhaseStatus(latestState);
    this.phaseStatus = phaseResult.phaseStatus;
    this.moduleError = phaseResult.error;

    this.ensureTransportSubscribed();
    this.emitSnapshot();
  }

  demoteFromHost(): void {
    this.isHost = false;
  }

  isHostMode(): boolean {
    return this.started && this.isHost;
  }

  async flushPersistence(): Promise<void> {
    await this.actionQueue;
    await this.persistQueue;
  }

  syncExternalState(state: TState, version: number): void {
    if (!this.started || version <= this.stateVersion) {
      return;
    }
    this.state = state;
    this.stateVersion = version;

    const phaseResult = this.safeGetPhaseStatus(state);
    this.phaseStatus = phaseResult.phaseStatus;
    this.moduleError = phaseResult.error;
    this.emitSnapshot();
  }

  persistCurrentState(expectedVersion: number): void {
    if (!this.started || !this.isHost || this.stateVersion <= expectedVersion) {
      return;
    }
    this.enqueuePersistSnapshot(expectedVersion, this.state, this.stateVersion);
  }

  dispatchAction(
    action: TAction,
    actorSeatId?: string
  ): Promise<MatchActionResult> {
    if (!this.started) {
      return Promise.resolve({
        ok: false,
        reason: 'Trận đấu chưa bắt đầu',
      });
    }

    const resolvedSeatId = actorSeatId ?? this.deps.mySeatId;

    if (this.isHost) {
      return this.enqueueHostAction(action, resolvedSeatId);
    }

    return this.sendGuestAction(action, resolvedSeatId);
  }

  getPlayerViewState(viewerSeatId: string): TState {
    if (!this.started) {
      throw new Error('MatchController chưa được khởi động');
    }

    if (!this.deps.module.engine.getPlayerView) {
      return this.state;
    }

    try {
      return this.deps.module.engine.getPlayerView(this.state, viewerSeatId);
    } catch (err) {
      const nextError = formatError(err, 'Lỗi getPlayerView từ module game');
      if (this.moduleError !== nextError) {
        this.moduleError = nextError;
        queueMicrotask(() => {
          if (this.started) {
            this.emitSnapshot();
          }
        });
      }
      return this.state;
    }
  }

  getSnapshot(): MatchSnapshot<TState> | null {
    if (!this.started) {
      return null;
    }
    return {
      state: this.state,
      stateVersion: this.stateVersion,
      phaseStatus: this.phaseStatus,
      moduleError: this.moduleError,
    };
  }

  subscribe(listener: (snapshot: MatchSnapshot<TState>) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private ensureTransportSubscribed(): void {
    if (this.unsubscribeTransport) {
      return;
    }
    this.unsubscribeTransport = this.deps.transport.onEvent((event) => {
      this.handleTransportEvent(event);
    });
  }

  private cleanupSession(): void {
    if (this.unsubscribeTransport) {
      this.unsubscribeTransport();
      this.unsubscribeTransport = null;
    }
    this.clearPendingGuestActions('Trận đấu đã dừng');
    this.actionQueue = Promise.resolve();
    this.persistQueue = Promise.resolve();
  }

  private clearPendingGuestActions(reason: string): void {
    for (const [actionId, pending] of this.pendingGuestActions.entries()) {
      clearTimeout(pending.timer);
      this.pendingGuestActions.delete(actionId);
      pending.resolve({ ok: false, reason });
    }
  }

  private handleTransportEvent(event: ProtocolEvent): void {
    if (!this.started) {
      return;
    }

    switch (event.type) {
      case 'PLAYER_ACTION': {
        if (!this.isHost) {
          return;
        }
        const { actionId, actorSeatId, payload } = event.payload;
        void this.enqueueHostAction(payload as TAction, actorSeatId, actionId);
        return;
      }

      case 'STATE_SYNC': {
        const { stateVersion, gameState, actionId } = event.payload;
        if (stateVersion > this.stateVersion) {
          const nextState = gameState as TState;
          this.state = nextState;
          this.stateVersion = stateVersion;

          const phaseResult = this.safeGetPhaseStatus(nextState);
          this.phaseStatus = phaseResult.phaseStatus;
          this.moduleError = phaseResult.error;
          this.emitSnapshot();
        }

        if (actionId) {
          this.resolvePendingGuestAction(actionId, { ok: true });
        }
        return;
      }

      case 'ACTION_REJECTED': {
        const { actionId, targetSeatId, reason } = event.payload;
        const pending = this.pendingGuestActions.get(actionId);
        if (pending && pending.actorSeatId === targetSeatId) {
          this.resolvePendingGuestAction(actionId, { ok: false, reason });
        }
        return;
      }

      default:
        return;
    }
  }

  private enqueueHostAction(
    action: TAction,
    actorSeatId: string,
    remoteActionId?: string
  ): Promise<MatchActionResult> {
    const task = this.actionQueue.then(() =>
      this.executeHostAction(action, actorSeatId, remoteActionId)
    );
    this.actionQueue = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }

  private async executeHostAction(
    action: TAction,
    actorSeatId: string,
    remoteActionId?: string
  ): Promise<MatchActionResult> {
    if (!this.started || !this.isHost) {
      return { ok: false, reason: 'Không còn là chủ phòng' };
    }

    let validation: { valid: true } | { valid: false; reason: string };
    try {
      validation = this.deps.module.engine.validateAction(
        this.state,
        action,
        actorSeatId
      );
    } catch (err) {
      const reason = formatError(err, 'Lỗi validateAction từ module game');
      this.moduleError = reason;
      this.emitSnapshot();
      await this.rejectRemoteActionIfNeeded(remoteActionId, actorSeatId, reason);
      return { ok: false, reason };
    }

    if (!validation.valid) {
      await this.rejectRemoteActionIfNeeded(
        remoteActionId,
        actorSeatId,
        validation.reason
      );
      return { ok: false, reason: validation.reason };
    }

    let nextState: TState;
    try {
      nextState = this.deps.module.engine.applyAction(
        this.state,
        action,
        actorSeatId
      );
    } catch (err) {
      const reason = formatError(err, 'Lỗi applyAction từ module game');
      this.moduleError = reason;
      this.emitSnapshot();
      await this.rejectRemoteActionIfNeeded(remoteActionId, actorSeatId, reason);
      return { ok: false, reason };
    }

    const phaseResult = this.safeGetPhaseStatus(nextState);
    if (phaseResult.error !== null) {
      this.moduleError = phaseResult.error;
      this.emitSnapshot();
      await this.rejectRemoteActionIfNeeded(
        remoteActionId,
        actorSeatId,
        phaseResult.error
      );
      return { ok: false, reason: phaseResult.error };
    }

    const expectedVersion = this.stateVersion;
    const nextVersion = expectedVersion + 1;

    this.state = nextState;
    this.stateVersion = nextVersion;
    this.phaseStatus = phaseResult.phaseStatus;
    this.moduleError = null;
    this.emitSnapshot();

    await this.safeSend({
      type: 'STATE_SYNC',
      payload: {
        stateVersion: nextVersion,
        gameState: nextState,
        lastActorSeatId: actorSeatId,
        ...(remoteActionId ? { actionId: remoteActionId } : {}),
      },
    });

    this.enqueuePersistSnapshot(expectedVersion, nextState, nextVersion);

    return { ok: true };
  }

  private enqueuePersistSnapshot(
    expectedVersion: number,
    nextState: TState,
    nextVersion: number
  ): void {
    this.persistQueue = this.persistQueue
      .then(async () => {
        if (!this.started || !this.isHost) {
          return;
        }
        await this.deps.persistSnapshot(expectedVersion, nextState, nextVersion);
      })
      .catch((err) => {
        console.warn('[MatchController] Lưu snapshot thất bại:', err);
      });
  }

  private async rejectRemoteActionIfNeeded(
    remoteActionId: string | undefined,
    targetSeatId: string,
    reason: string
  ): Promise<void> {
    if (!remoteActionId) {
      return;
    }
    await this.safeSend({
      type: 'ACTION_REJECTED',
      payload: {
        actionId: remoteActionId,
        targetSeatId,
        reason,
      },
    });
  }

  private sendGuestAction(
    action: TAction,
    actorSeatId: string
  ): Promise<MatchActionResult> {
    const actionId = crypto.randomUUID();
    const timeoutMs = this.deps.actionTimeoutMs ?? DEFAULT_ACTION_TIMEOUT_MS;

    return new Promise<MatchActionResult>((resolve) => {
      const timer = setTimeout(() => {
        if (!this.pendingGuestActions.has(actionId)) {
          return;
        }
        this.pendingGuestActions.delete(actionId);
        resolve({
          ok: false,
          reason: `Hết thời gian chờ phản hồi từ chủ phòng (${timeoutMs}ms)`,
        });
      }, timeoutMs);

      this.pendingGuestActions.set(actionId, {
        actorSeatId,
        timer,
        resolve,
      });

      void Promise.resolve(
        this.deps.transport.send({
          type: 'PLAYER_ACTION',
          payload: {
            actionId,
            actorSeatId,
            payload: action,
            clientStateVersion: this.stateVersion,
          },
        })
      ).catch((err) => {
        const reason = formatError(err, 'Không thể gửi nước đi');
        this.resolvePendingGuestAction(actionId, { ok: false, reason });
      });
    });
  }

  private resolvePendingGuestAction(
    actionId: string,
    result: MatchActionResult
  ): void {
    const pending = this.pendingGuestActions.get(actionId);
    if (!pending) {
      return;
    }
    clearTimeout(pending.timer);
    this.pendingGuestActions.delete(actionId);
    pending.resolve(result);
  }

  private safeGetPhaseStatus(state: TState): {
    phaseStatus: GamePhaseStatus;
    error: string | null;
  } {
    try {
      const phaseStatus = this.deps.module.engine.getPhaseStatus(state);
      return { phaseStatus, error: null };
    } catch (err) {
      return {
        phaseStatus: FALLBACK_PHASE_STATUS,
        error: formatError(err, 'Lỗi getPhaseStatus từ module game'),
      };
    }
  }

  private async safeSend(event: ProtocolEvent): Promise<void> {
    try {
      await this.deps.transport.send(event);
    } catch (err) {
      console.warn('[MatchController] Gửi sự kiện realtime thất bại:', err);
    }
  }

  private emitSnapshot(): void {
    const snapshot: MatchSnapshot<TState> = {
      state: this.state,
      stateVersion: this.stateVersion,
      phaseStatus: this.phaseStatus,
      moduleError: this.moduleError,
    };
    for (const listener of [...this.listeners]) {
      listener(snapshot);
    }
  }
}
