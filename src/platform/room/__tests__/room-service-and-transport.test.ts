import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ProtocolEvent } from '@/core';
import type { DbPublicSeatRow, DbRoomRow } from '@/platform/supabase/rpc-types';
import { SupabaseRoomService } from '../room-service';
import { SupabaseRoomTransport } from '../supabase-transport';

const SAMPLE_ROOM_ROW: DbRoomRow = {
  id: 'room-1',
  code: 'A7K9M2',
  name: 'Phòng Chơi Vui',
  is_public: true,
  status: 'lobby',
  host_seat_id: 'seat-0',
  selected_game_id: '_sandbox',
  game_config: { target: 10 },
  game_state: null,
  state_version: 0,
  max_players: 4,
  created_at: '2026-12-20T00:00:00Z',
  updated_at: '2026-12-20T00:00:00Z',
  last_active_at: '2026-12-20T00:00:00Z',
};

const SAMPLE_SEAT_ROW: DbPublicSeatRow = {
  id: 'seat-0',
  room_id: 'room-1',
  seat_index: 0,
  is_bot: false,
  is_temp_replacement: false,
  bot_difficulty: null,
  display_name: 'Lan',
  avatar_id: 'fox',
  is_ready: false,
  joined_at: '2026-12-20T00:00:00Z',
};

describe('SupabaseRoomService', () => {
  it('invokes all 15 RPCs with exact snake_case args and maps domain results', async () => {
    const rpcResponses: Record<string, unknown> = {
      create_room: { room: SAMPLE_ROOM_ROW, seat: SAMPLE_SEAT_ROW, seats: [SAMPLE_SEAT_ROW] },
      join_room_by_code: {
        room: SAMPLE_ROOM_ROW,
        seat: SAMPLE_SEAT_ROW,
        seats: [SAMPLE_SEAT_ROW],
        reconnected: true,
      },
      leave_room: {
        room_deleted: false,
        match_aborted: false,
        converted_to_bot: true,
        new_host_seat_id: 'seat-1',
        room: SAMPLE_ROOM_ROW,
        seats: [SAMPLE_SEAT_ROW],
      },
      kick_seat: { room: SAMPLE_ROOM_ROW, seats: [SAMPLE_SEAT_ROW] },
      evict_offline_seat: {
        room_deleted: false,
        match_aborted: false,
        converted_to_bot: false,
        new_host_seat_id: 'seat-0',
        room: SAMPLE_ROOM_ROW,
        seats: [SAMPLE_SEAT_ROW],
      },
      toggle_ready: { room: SAMPLE_ROOM_ROW, seats: [SAMPLE_SEAT_ROW] },
      update_lobby_settings: { room: SAMPLE_ROOM_ROW, seats: [SAMPLE_SEAT_ROW] },
      add_bot: { room: SAMPLE_ROOM_ROW, seat: SAMPLE_SEAT_ROW, seats: [SAMPLE_SEAT_ROW] },
      remove_bot: { room: SAMPLE_ROOM_ROW, seats: [SAMPLE_SEAT_ROW] },
      start_match: { room: SAMPLE_ROOM_ROW, seats: [SAMPLE_SEAT_ROW] },
      return_to_lobby: { room: SAMPLE_ROOM_ROW, seats: [SAMPLE_SEAT_ROW] },
      persist_game_snapshot: { room: SAMPLE_ROOM_ROW },
      claim_host: { claimed: true, host_seat_id: 'seat-1', room: SAMPLE_ROOM_ROW },
      heartbeat_room: { ok: true, last_active_at: '2026-12-20T00:05:00Z' },
      list_public_rooms: [
        {
          id: 'room-1',
          code: 'A7K9M2',
          name: 'Phòng Chơi Vui',
          selected_game_id: '_sandbox',
          seat_count: 1,
          max_players: 4,
          host_display_name: 'Lan',
          last_active_at: '2026-12-20T00:00:00Z',
        },
      ],
    };

    const rpcSpy = vi.fn(async (fn: string) => ({
      data: rpcResponses[fn],
      error: null,
    }));

    const fromSpy = vi.fn((table: string) => {
      if (table === 'rooms') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: SAMPLE_ROOM_ROW, error: null }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            order: () => ({
              returns: async () => ({ data: [SAMPLE_SEAT_ROW], error: null }),
            }),
          }),
        }),
      };
    });

    const mockClient = { rpc: rpcSpy, from: fromSpy } as unknown as SupabaseClient;
    const service = new SupabaseRoomService(mockClient);

    const created = await service.createRoom({
      name: 'Phòng Chơi Vui',
      isPublic: true,
      displayName: 'Lan',
      avatarId: 'fox',
      sessionId: 'sess-1',
      sessionSecret: 'sec-1',
    });
    expect(created.room.hostSeatId).toBe('seat-0');
    expect(created.seat.displayName).toBe('Lan');

    const joined = await service.joinRoomByCode({
      code: ' a7k-9m2 ',
      displayName: 'Lan',
      avatarId: 'fox',
      sessionId: 'sess-1',
      sessionSecret: 'sec-1',
    });
    expect(joined.reconnected).toBe(true);
    expect(rpcSpy).toHaveBeenCalledWith(
      'join_room_by_code',
      expect.objectContaining({ p_code: 'A7K9M2' })
    );

    const left = await service.leaveRoom({
      roomId: 'room-1',
      seatId: 'seat-0',
      sessionSecret: 'sec-1',
      gameSupportsBots: true,
    });
    expect(left.convertedToBot).toBe(true);
    expect(left.newHostSeatId).toBe('seat-1');

    await service.kickSeat({
      roomId: 'room-1',
      hostSeatId: 'seat-0',
      sessionSecret: 'sec-1',
      targetSeatId: 'seat-1',
    });
    await service.evictOfflineSeat({
      roomId: 'room-1',
      hostSeatId: 'seat-0',
      sessionSecret: 'sec-1',
      targetSeatId: 'seat-1',
      gameSupportsBots: false,
    });
    await service.toggleReady({
      roomId: 'room-1',
      seatId: 'seat-1',
      sessionSecret: 'sec-2',
      isReady: true,
    });
    await service.updateLobbySettings({
      roomId: 'room-1',
      hostSeatId: 'seat-0',
      sessionSecret: 'sec-1',
      selectedGameId: '_sandbox',
      gameConfig: { target: 10 },
      isPublic: true,
      gameMaxPlayers: 4,
      gameSupportsBots: true,
    });
    await service.addBot({
      roomId: 'room-1',
      hostSeatId: 'seat-0',
      sessionSecret: 'sec-1',
      difficulty: 'normal',
      displayName: 'Bot Thông Minh',
      avatarId: 'robot',
    });
    await service.removeBot({
      roomId: 'room-1',
      hostSeatId: 'seat-0',
      sessionSecret: 'sec-1',
      botSeatId: 'seat-2',
    });
    await service.startMatch({
      roomId: 'room-1',
      hostSeatId: 'seat-0',
      sessionSecret: 'sec-1',
      initialState: { turn: 0 },
    });
    await service.returnToLobby({
      roomId: 'room-1',
      hostSeatId: 'seat-0',
      sessionSecret: 'sec-1',
    });
    await service.persistGameSnapshot({
      roomId: 'room-1',
      hostSeatId: 'seat-0',
      sessionSecret: 'sec-1',
      expectedVersion: 0,
      nextState: { turn: 1 },
      nextVersion: 1,
    });

    const claimed = await service.claimHost({
      roomId: 'room-1',
      claimantSeatId: 'seat-1',
      sessionSecret: 'sec-2',
      expectedOldHostId: 'seat-0',
    });
    expect(claimed.claimed).toBe(true);
    expect(claimed.hostSeatId).toBe('seat-1');

    const hb = await service.heartbeatRoom({
      roomId: 'room-1',
      hostSeatId: 'seat-0',
      sessionSecret: 'sec-1',
    });
    expect(hb.ok).toBe(true);

    const publicRooms = await service.listPublicRooms();
    expect(publicRooms).toHaveLength(1);
    expect(publicRooms[0].seatCount).toBe(1);

    const snapshot = await service.getRoomSnapshot('room-1');
    expect(snapshot?.room.code).toBe('A7K9M2');
    expect(snapshot?.seats).toHaveLength(1);
    expect(rpcSpy).toHaveBeenCalledTimes(15);
  });

  it('throws RPC errors with message preserved', async () => {
    const mockClient = {
      rpc: vi.fn(async () => ({ data: null, error: { message: 'Phòng không tồn tại' } })),
    } as unknown as SupabaseClient;

    const service = new SupabaseRoomService(mockClient);
    await expect(service.listPublicRooms()).rejects.toThrow('Phòng không tồn tại');
  });
});

describe('SupabaseRoomTransport', () => {
  it('connects to room:<roomId>, tracks presence, sends/receives broadcast events, and cleans up on disconnect', async () => {
    const handlers: {
      broadcast?: (msg: { payload: unknown }) => void;
      presenceSync?: () => void;
    } = {};

    let currentPresenceState: Record<string, Array<{ seatId: string; onlineAt: string }>> = {
      'seat-0': [{ seatId: 'seat-0', onlineAt: '2026-12-20T00:00:00Z' }],
    };

    const mockChannel = {
      on: vi.fn((type: string, _filter: unknown, cb: (arg?: unknown) => void) => {
        if (type === 'broadcast') {
          handlers.broadcast = cb as (msg: { payload: unknown }) => void;
        } else if (type === 'presence') {
          handlers.presenceSync = cb as () => void;
        }
        return mockChannel;
      }),
      subscribe: vi.fn((cb: (status: string) => void) => {
        cb('SUBSCRIBED');
        return mockChannel;
      }),
      track: vi.fn(async () => 'ok'),
      untrack: vi.fn(async () => 'ok'),
      send: vi.fn(async () => 'ok'),
      presenceState: vi.fn(() => currentPresenceState),
    };

    const mockClient = {
      channel: vi.fn(() => mockChannel),
      removeChannel: vi.fn(async () => 'ok'),
    } as unknown as SupabaseClient;

    const transport = new SupabaseRoomTransport(mockClient);
    const receivedEvents: ProtocolEvent[] = [];
    const presenceUpdates: string[][] = [];

    const unsubEvent = transport.onEvent((event) => receivedEvents.push(event));
    const unsubPresence = transport.onPresenceChange((ids) => presenceUpdates.push(ids));

    await transport.connect('room-1', 'seat-0');

    expect(mockClient.channel).toHaveBeenCalledWith('room:room-1', {
      config: {
        broadcast: { self: false },
        presence: { key: 'seat-0', enabled: true },
      },
    });
    expect(mockChannel.track).toHaveBeenCalledWith(
      expect.objectContaining({ seatId: 'seat-0' })
    );
    expect(transport.getOnlineSeatIds()).toEqual(['seat-0']);
    expect(presenceUpdates).toEqual([['seat-0']]);

    currentPresenceState = {
      'seat-0': [{ seatId: 'seat-0', onlineAt: '2026-12-20T00:00:00Z' }],
      'seat-1': [{ seatId: 'seat-1', onlineAt: '2026-12-20T00:00:01Z' }],
    };
    handlers.presenceSync?.();
    expect(transport.getOnlineSeatIds()).toEqual(['seat-0', 'seat-1']);

    const syncEvent: ProtocolEvent = {
      type: 'ROOM_SYNC',
      payload: { reason: 'ready_changed', triggeredBySeatId: 'seat-1' },
    };
    handlers.broadcast?.({ payload: syncEvent });
    expect(receivedEvents).toEqual([syncEvent]);

    await transport.send(syncEvent);
    expect(mockChannel.send).toHaveBeenCalledWith({
      type: 'broadcast',
      event: 'protocol',
      payload: syncEvent,
    });

    await transport.disconnect();
    expect(mockChannel.untrack).toHaveBeenCalledTimes(1);
    expect(mockClient.removeChannel).toHaveBeenCalledWith(mockChannel);
    expect(transport.getOnlineSeatIds()).toEqual([]);

    unsubEvent();
    unsubPresence();
  });

  it('cleans up leaked channel on subscribe error or track failure and ignores stale track completion after disconnect', async () => {
    const mockChannelError = {
      on: vi.fn(() => mockChannelError),
      subscribe: vi.fn((cb: (status: string, err?: Error) => void) => {
        cb('CHANNEL_ERROR', new Error('boom'));
        return mockChannelError;
      }),
      track: vi.fn(async () => 'ok'),
      untrack: vi.fn(async () => 'ok'),
      send: vi.fn(async () => 'ok'),
      presenceState: vi.fn(() => ({})),
    };

    const mockClient1 = {
      channel: vi.fn(() => mockChannelError),
      removeChannel: vi.fn(async () => 'ok'),
    } as unknown as SupabaseClient;

    const transport1 = new SupabaseRoomTransport(mockClient1);
    await expect(transport1.connect('room-1', 'seat-0')).rejects.toThrow(
      'Không thể kết nối kênh realtime: boom'
    );
    expect(mockClient1.removeChannel).toHaveBeenCalledWith(mockChannelError);
    await expect(
      transport1.send({ type: 'ROOM_SYNC', payload: {} })
    ).rejects.toThrow('Chưa kết nối kênh phòng realtime');

    // Track failure cleans up channel
    const mockChannelTrackFail = {
      on: vi.fn(() => mockChannelTrackFail),
      subscribe: vi.fn((cb: (status: string) => void) => {
        cb('SUBSCRIBED');
        return mockChannelTrackFail;
      }),
      track: vi.fn(async () => 'timed out'),
      untrack: vi.fn(async () => 'ok'),
      send: vi.fn(async () => 'ok'),
      presenceState: vi.fn(() => ({})),
    };

    const mockClient2 = {
      channel: vi.fn(() => mockChannelTrackFail),
      removeChannel: vi.fn(async () => 'ok'),
    } as unknown as SupabaseClient;

    const transport2 = new SupabaseRoomTransport(mockClient2);
    await expect(transport2.connect('room-1', 'seat-0')).rejects.toThrow(
      'Không thể bật Presence (timed out)'
    );
    expect(mockClient2.removeChannel).toHaveBeenCalledWith(mockChannelTrackFail);

    // Disconnecting while track() is in-flight does not syncPresence on late resolution
    let resolveTrack!: (status: string) => void;
    const mockChannelPendingTrack = {
      on: vi.fn(() => mockChannelPendingTrack),
      subscribe: vi.fn((cb: (status: string) => void) => {
        cb('SUBSCRIBED');
        return mockChannelPendingTrack;
      }),
      track: vi.fn(
        () =>
          new Promise<string>((resolve) => {
            resolveTrack = resolve;
          })
      ),
      untrack: vi.fn(async () => 'ok'),
      send: vi.fn(async () => 'ok'),
      presenceState: vi.fn(() => ({
        'seat-0': [{ seatId: 'seat-0', onlineAt: '2026-12-20T00:00:00Z' }],
      })),
    };

    const mockClient3 = {
      channel: vi.fn(() => mockChannelPendingTrack),
      removeChannel: vi.fn(async () => 'ok'),
    } as unknown as SupabaseClient;

    const transport3 = new SupabaseRoomTransport(mockClient3);
    const presenceListener = vi.fn();
    transport3.onPresenceChange(presenceListener);

    const connectPromise = transport3.connect('room-1', 'seat-0');
    await transport3.disconnect();
    resolveTrack('ok');

    await expect(connectPromise).rejects.toThrow('Kết nối phòng đã bị hủy');
    expect(mockChannelPendingTrack.presenceState).not.toHaveBeenCalled();
    expect(presenceListener).not.toHaveBeenCalled();
    expect(transport3.getOnlineSeatIds()).toEqual([]);
  });
});
