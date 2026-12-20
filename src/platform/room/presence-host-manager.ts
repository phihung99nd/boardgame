import type { RoomStatus, RoomTransport, Seat } from '@/core';
import type { RoomService } from './room-service';

export const HOST_MIGRATION_DELAY_MS = 4_000;
export const OFFLINE_EVICT_DELAY_MS = 30_000;
export const HEARTBEAT_INTERVAL_MS = 60_000;

export interface PresenceHostRoomState {
  hostSeatId: string;
  status: RoomStatus;
  seats: Seat[];
  gameSupportsBots: boolean;
}

export interface PresenceHostManagerDeps {
  roomId: string;
  mySeatId: string;
  sessionSecret: string;
  transport: RoomTransport;
  roomService: Pick<RoomService, 'claimHost' | 'evictOfflineSeat' | 'heartbeatRoom'>;
  getRoomState: () => PresenceHostRoomState;
  onHostChanged: (newHostSeatId: string) => void;
  onRoomChanged: () => void;
}

/**
 * Coordinates Presence-driven Host migration (4s), offline guest eviction (30s),
 * and Host heartbeat (60s). Cleans up all active timers on `stop()`.
 */
export class PresenceHostManager {
  private readonly deps: PresenceHostManagerDeps;
  private readonly offlineSinceBySeatId = new Map<string, number>();
  private readonly evictTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly evictingSeats = new Set<string>();

  private running = false;
  private unsubscribePresence: (() => void) | null = null;
  private hostMigrationTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private trackedHostSeatId: string | null = null;
  private hostOfflineSince: number | null = null;
  private claimingHost = false;
  private optimisticHostOverride: {
    previousHostSeatId: string;
    newHostSeatId: string;
  } | null = null;

  constructor(deps: PresenceHostManagerDeps) {
    this.deps = deps;
  }

  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.unsubscribePresence = this.deps.transport.onPresenceChange((onlineSeatIds) => {
      this.reconcile(onlineSeatIds);
    });
    this.reconcile(this.deps.transport.getOnlineSeatIds());
  }

  stop(): void {
    this.running = false;
    this.unsubscribePresence?.();
    this.unsubscribePresence = null;

    this.clearHostMigrationTimer();
    this.clearHeartbeatTimer();
    this.clearAllEvictTimers();

    this.offlineSinceBySeatId.clear();
    this.evictingSeats.clear();
    this.trackedHostSeatId = null;
    this.hostOfflineSince = null;
    this.claimingHost = false;
    this.optimisticHostOverride = null;
  }

  /**
   * Re-evaluates timers after external room state changes (e.g. ROOM_SYNC snapshot reload).
   */
  refresh(): void {
    if (!this.running) {
      return;
    }
    this.reconcile(this.deps.transport.getOnlineSeatIds());
  }

  private getEffectiveRoomState(): PresenceHostRoomState {
    const state = this.deps.getRoomState();
    if (this.optimisticHostOverride) {
      if (state.hostSeatId !== this.optimisticHostOverride.previousHostSeatId) {
        this.optimisticHostOverride = null;
      } else {
        return {
          ...state,
          hostSeatId: this.optimisticHostOverride.newHostSeatId,
        };
      }
    }
    return state;
  }

  private reconcile(onlineSeatIds: string[]): void {
    if (!this.running) {
      return;
    }

    const now = Date.now();
    const onlineSet = new Set(onlineSeatIds);
    const { hostSeatId, seats } = this.getEffectiveRoomState();
    const iAmOnline = onlineSet.has(this.deps.mySeatId);

    if (hostSeatId !== this.trackedHostSeatId) {
      this.clearHostMigrationTimer();
      this.hostOfflineSince = null;
      this.trackedHostSeatId = hostSeatId;
    }

    this.syncOfflineTimestamps(seats, onlineSet, iAmOnline, now);

    if (hostSeatId === this.deps.mySeatId) {
      this.clearHostMigrationTimer();
      this.hostOfflineSince = null;
      this.ensureHeartbeatRunning();
      this.reconcileHostEvictions(seats, onlineSet, iAmOnline, now);
      return;
    }

    this.clearHeartbeatTimer();
    this.clearAllEvictTimers();
    this.reconcileGuestMigration(hostSeatId, seats, onlineSet, iAmOnline, now);
  }

  private syncOfflineTimestamps(
    seats: Seat[],
    onlineSet: Set<string>,
    iAmOnline: boolean,
    now: number
  ): void {
    const seatById = new Map(seats.map((seat) => [seat.id, seat]));

    for (const seatId of [...this.offlineSinceBySeatId.keys()]) {
      const seat = seatById.get(seatId);
      if (!seat || seat.isBot || onlineSet.has(seatId)) {
        this.offlineSinceBySeatId.delete(seatId);
        this.clearEvictTimer(seatId);
      }
    }

    for (const seatId of [...this.evictTimers.keys()]) {
      const seat = seatById.get(seatId);
      if (!seat || seat.isBot || seat.id === this.deps.mySeatId || onlineSet.has(seatId)) {
        this.clearEvictTimer(seatId);
      }
    }

    if (!iAmOnline) {
      return;
    }

    for (const seat of seats) {
      if (!seat.isBot && !onlineSet.has(seat.id) && !this.offlineSinceBySeatId.has(seat.id)) {
        this.offlineSinceBySeatId.set(seat.id, now);
      }
    }
  }

  private reconcileHostEvictions(
    seats: Seat[],
    onlineSet: Set<string>,
    iAmOnline: boolean,
    now: number
  ): void {
    if (!iAmOnline) {
      return;
    }

    for (const seat of seats) {
      if (seat.isBot || seat.id === this.deps.mySeatId || onlineSet.has(seat.id)) {
        continue;
      }
      if (this.evictTimers.has(seat.id) || this.evictingSeats.has(seat.id)) {
        continue;
      }

      const offlineSince = this.offlineSinceBySeatId.get(seat.id) ?? now;
      this.offlineSinceBySeatId.set(seat.id, offlineSince);
      const remainingMs = Math.max(0, OFFLINE_EVICT_DELAY_MS - (now - offlineSince));

      const timer = setTimeout(() => {
        void this.executeEvictSeat(seat.id);
      }, remainingMs);
      this.evictTimers.set(seat.id, timer);
    }
  }

  private reconcileGuestMigration(
    hostSeatId: string,
    seats: Seat[],
    onlineSet: Set<string>,
    iAmOnline: boolean,
    now: number
  ): void {
    if (onlineSet.has(hostSeatId)) {
      this.clearHostMigrationTimer();
      this.hostOfflineSince = null;
      return;
    }

    if (!iAmOnline) {
      this.clearHostMigrationTimer();
      return;
    }

    if (this.hostOfflineSince === null) {
      this.hostOfflineSince = this.offlineSinceBySeatId.get(hostSeatId) ?? now;
    }

    const lowestOnlineHuman = this.findLowestOnlineHuman(seats, onlineSet);
    if (lowestOnlineHuman?.id !== this.deps.mySeatId) {
      this.clearHostMigrationTimer();
      return;
    }

    if (this.hostMigrationTimer || this.claimingHost) {
      return;
    }

    const remainingMs = Math.max(0, HOST_MIGRATION_DELAY_MS - (now - this.hostOfflineSince));
    this.hostMigrationTimer = setTimeout(() => {
      void this.executeClaimHost(hostSeatId);
    }, remainingMs);
  }

  private findLowestOnlineHuman(seats: Seat[], onlineSet: Set<string>): Seat | undefined {
    let best: Seat | undefined;
    for (const seat of seats) {
      if (seat.isBot || !onlineSet.has(seat.id)) {
        continue;
      }
      if (!best || seat.seatIndex < best.seatIndex) {
        best = seat;
      }
    }
    return best;
  }

  private ensureHeartbeatRunning(): void {
    if (this.heartbeatTimer) {
      return;
    }

    this.heartbeatTimer = setInterval(() => {
      if (!this.running) {
        return;
      }
      const { hostSeatId } = this.getEffectiveRoomState();
      if (hostSeatId !== this.deps.mySeatId) {
        this.clearHeartbeatTimer();
        return;
      }

      void this.deps.roomService
        .heartbeatRoom({
          roomId: this.deps.roomId,
          hostSeatId: this.deps.mySeatId,
          sessionSecret: this.deps.sessionSecret,
        })
        .catch(() => {
          // Heartbeat failures are non-fatal; next tick will retry
        });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private async executeClaimHost(expectedOldHostId: string): Promise<void> {
    this.hostMigrationTimer = null;
    if (!this.running || this.claimingHost) {
      return;
    }

    const onlineSet = new Set(this.deps.transport.getOnlineSeatIds());
    const { hostSeatId, seats } = this.getEffectiveRoomState();
    if (hostSeatId !== expectedOldHostId || onlineSet.has(expectedOldHostId)) {
      return;
    }

    const lowestOnlineHuman = this.findLowestOnlineHuman(seats, onlineSet);
    if (lowestOnlineHuman?.id !== this.deps.mySeatId) {
      return;
    }

    this.claimingHost = true;
    try {
      const result = await this.deps.roomService.claimHost({
        roomId: this.deps.roomId,
        claimantSeatId: this.deps.mySeatId,
        sessionSecret: this.deps.sessionSecret,
        expectedOldHostId,
      });

      if (!this.running) {
        return;
      }

      if (result.claimed) {
        const nextHostSeatId = result.hostSeatId ?? this.deps.mySeatId;
        this.optimisticHostOverride = {
          previousHostSeatId: expectedOldHostId,
          newHostSeatId: nextHostSeatId,
        };
        this.trackedHostSeatId = nextHostSeatId;
        this.hostOfflineSince = null;
        this.deps.onHostChanged(nextHostSeatId);
        await this.safeSendRoomSync('host_migrated');
        this.deps.onRoomChanged();
        return;
      }

      if (result.hostSeatId && result.hostSeatId !== expectedOldHostId) {
        this.optimisticHostOverride = {
          previousHostSeatId: expectedOldHostId,
          newHostSeatId: result.hostSeatId,
        };
        this.trackedHostSeatId = result.hostSeatId;
        this.hostOfflineSince = null;
        this.deps.onHostChanged(result.hostSeatId);
        this.deps.onRoomChanged();
        return;
      }

      this.hostOfflineSince = Date.now();
    } catch {
      // Avoid tight 0ms retry loop; wait another migration window on transient failures
      this.hostOfflineSince = Date.now();
    } finally {
      this.claimingHost = false;
      if (this.running) {
        this.reconcile(this.deps.transport.getOnlineSeatIds());
      }
    }
  }

  private async executeEvictSeat(targetSeatId: string): Promise<void> {
    this.evictTimers.delete(targetSeatId);
    if (!this.running || this.evictingSeats.has(targetSeatId)) {
      return;
    }

    const onlineSet = new Set(this.deps.transport.getOnlineSeatIds());
    const { hostSeatId, seats, gameSupportsBots } = this.getEffectiveRoomState();
    if (hostSeatId !== this.deps.mySeatId) {
      return;
    }

    const targetSeat = seats.find((seat) => seat.id === targetSeatId);
    if (!targetSeat || targetSeat.isBot || onlineSet.has(targetSeatId)) {
      return;
    }

    this.evictingSeats.add(targetSeatId);
    try {
      const result = await this.deps.roomService.evictOfflineSeat({
        roomId: this.deps.roomId,
        hostSeatId: this.deps.mySeatId,
        sessionSecret: this.deps.sessionSecret,
        targetSeatId,
        gameSupportsBots,
      });

      this.offlineSinceBySeatId.delete(targetSeatId);
      if (!this.running) {
        return;
      }

      if (!result.roomDeleted) {
        await this.safeSendRoomSync('seat_evicted');
      }
      this.deps.onRoomChanged();
    } catch {
      // Ignore transient eviction errors; next refresh/presence cycle can retry
    } finally {
      this.evictingSeats.delete(targetSeatId);
    }
  }

  private async safeSendRoomSync(reason: string): Promise<void> {
    try {
      await this.deps.transport.send({
        type: 'ROOM_SYNC',
        payload: {
          reason,
          triggeredBySeatId: this.deps.mySeatId,
        },
      });
    } catch {
      // Transport broadcast errors should not block state reconciliation
    }
  }

  private clearHostMigrationTimer(): void {
    if (this.hostMigrationTimer !== null) {
      clearTimeout(this.hostMigrationTimer);
      this.hostMigrationTimer = null;
    }
  }

  private clearHeartbeatTimer(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearEvictTimer(seatId: string): void {
    const timer = this.evictTimers.get(seatId);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.evictTimers.delete(seatId);
    }
  }

  private clearAllEvictTimers(): void {
    for (const timer of this.evictTimers.values()) {
      clearTimeout(timer);
    }
    this.evictTimers.clear();
  }
}
