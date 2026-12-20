import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { PresenceState, ProtocolEvent, RoomTransport } from '@/core';
import { getSupabaseClient } from '@/platform/supabase/client';

const PROTOCOL_BROADCAST_EVENT = 'protocol';

function areStringArraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Supabase Realtime implementation of `RoomTransport` using channel `room:<roomId>`
 * with Broadcast (`protocol` events) and Presence (`seatId` keys).
 */
export class SupabaseRoomTransport implements RoomTransport {
  private readonly explicitClient?: SupabaseClient;
  private readonly eventListeners = new Set<(event: ProtocolEvent) => void>();
  private readonly presenceListeners = new Set<(onlineSeatIds: string[]) => void>();

  private channel: RealtimeChannel | null = null;
  private onlineSeatIds: string[] = [];

  constructor(client?: SupabaseClient) {
    this.explicitClient = client;
  }

  private getClient(): SupabaseClient {
    return this.explicitClient ?? getSupabaseClient();
  }

  async connect(roomId: string, seatId: string): Promise<void> {
    if (this.channel) {
      await this.disconnect();
    }

    const client = this.getClient();
    const channel = client.channel(`room:${roomId}`, {
      config: {
        broadcast: { self: false },
        presence: { key: seatId, enabled: true },
      },
    });
    this.channel = channel;

    channel.on('broadcast', { event: PROTOCOL_BROADCAST_EVENT }, (message) => {
      const event = message.payload as ProtocolEvent | undefined;
      if (!event || typeof event.type !== 'string') {
        return;
      }
      for (const listener of this.eventListeners) {
        listener(event);
      }
    });

    channel.on('presence', { event: 'sync' }, () => {
      if (this.channel === channel) {
        this.syncPresence(channel);
      }
    });

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let cleanedUp = false;

      const cleanupFailedChannel = (): void => {
        if (this.channel === channel) {
          this.channel = null;
        }
        if (!cleanedUp) {
          cleanedUp = true;
          void client.removeChannel(channel);
        }
      };

      const finishResolve = (): void => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      const finishReject = (err: Error): void => {
        if (!settled) {
          settled = true;
          reject(err);
        }
      };

      channel.subscribe((status, err) => {
        if (this.channel !== channel) {
          finishReject(new Error('Kết nối phòng đã bị hủy'));
          return;
        }

        if (status === 'SUBSCRIBED') {
          const presencePayload: PresenceState = {
            seatId,
            onlineAt: new Date().toISOString(),
          };
          void channel
            .track(presencePayload)
            .then((trackStatus) => {
              if (this.channel !== channel) {
                finishReject(new Error('Kết nối phòng đã bị hủy'));
                return;
              }
              if (trackStatus !== 'ok') {
                cleanupFailedChannel();
                finishReject(new Error(`Không thể bật Presence (${trackStatus})`));
                return;
              }
              this.syncPresence(channel);
              finishResolve();
            })
            .catch((trackErr: unknown) => {
              cleanupFailedChannel();
              const message =
                trackErr instanceof Error ? trackErr.message : 'Lỗi khởi tạo Presence';
              finishReject(new Error(message));
            });
          return;
        }

        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          cleanupFailedChannel();
          const detail = err?.message ? `: ${err.message}` : '';
          finishReject(new Error(`Không thể kết nối kênh realtime${detail}`));
          return;
        }

        if (status === 'CLOSED' && !settled) {
          cleanupFailedChannel();
          finishReject(new Error('Kênh realtime đã đóng trước khi kết nối hoàn tất'));
        }
      });
    });
  }

  async disconnect(): Promise<void> {
    const channel = this.channel;
    this.channel = null;

    if (channel) {
      const client = this.getClient();
      try {
        await channel.untrack();
      } catch {
        // Ignore untrack failures during teardown
      }
      await client.removeChannel(channel);
    }

    this.updateOnlineSeatIds([]);
  }

  async send(event: ProtocolEvent): Promise<void> {
    if (!this.channel) {
      throw new Error('Chưa kết nối kênh phòng realtime');
    }

    const result = await this.channel.send({
      type: 'broadcast',
      event: PROTOCOL_BROADCAST_EVENT,
      payload: event,
    });

    if (result !== 'ok') {
      throw new Error(`Gửi thông điệp realtime thất bại (${result})`);
    }
  }

  onEvent(listener: (event: ProtocolEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  onPresenceChange(listener: (onlineSeatIds: string[]) => void): () => void {
    this.presenceListeners.add(listener);
    return () => {
      this.presenceListeners.delete(listener);
    };
  }

  getOnlineSeatIds(): string[] {
    return [...this.onlineSeatIds];
  }

  private syncPresence(channel: RealtimeChannel): void {
    const state = channel.presenceState<PresenceState>();
    const seatIds = new Set<string>();

    for (const [key, presences] of Object.entries(state)) {
      if (Array.isArray(presences) && presences.length > 0) {
        let foundSeatId = false;
        for (const item of presences) {
          if (typeof item.seatId === 'string' && item.seatId.length > 0) {
            seatIds.add(item.seatId);
            foundSeatId = true;
          }
        }
        if (!foundSeatId && key.length > 0) {
          seatIds.add(key);
        }
      }
    }

    this.updateOnlineSeatIds([...seatIds].sort());
  }

  private updateOnlineSeatIds(nextIds: string[]): void {
    if (areStringArraysEqual(this.onlineSeatIds, nextIds)) {
      return;
    }
    this.onlineSeatIds = nextIds;
    const snapshot = [...nextIds];
    for (const listener of this.presenceListeners) {
      listener(snapshot);
    }
  }
}
