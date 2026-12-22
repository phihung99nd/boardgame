import type { SupabaseClient } from '@supabase/supabase-js';
import {
  normalizeRoomCode,
  type BotDifficulty,
  type PublicRoomSummary,
  type Room,
  type Seat,
} from '@/core';
import { getSupabaseClient } from '@/platform/supabase/client';
import {
  mapDbPublicRoomSummary,
  mapDbRoomToRoom,
  mapDbSeatToSeat,
  type DbPublicSeatRow,
  type DbRoomRow,
  type RoomWithSeatsRpcResponse,
  type SeatDepartureRpcResponse,
  type SupabaseRpcContracts,
  type SupabaseRpcName,
} from '@/platform/supabase/rpc-types';

export interface RoomSnapshot {
  room: Room;
  seats: Seat[];
}

export interface CreateRoomParams {
  name: string;
  isPublic: boolean;
  displayName: string;
  avatarId: string;
  sessionId: string;
  sessionSecret: string;
}

export interface CreateRoomResult extends RoomSnapshot {
  seat: Seat;
}

export interface JoinRoomByCodeParams {
  code: string;
  displayName: string;
  avatarId: string;
  sessionId: string;
  sessionSecret: string;
}

export interface JoinRoomResult extends RoomSnapshot {
  seat: Seat;
  reconnected: boolean;
}

export interface LeaveRoomParams {
  roomId: string;
  seatId: string;
  sessionSecret: string;
  gameSupportsBots: boolean;
}

export interface SeatDepartureResult {
  roomDeleted: boolean;
  matchAborted: boolean;
  convertedToBot: boolean;
  newHostSeatId: string | null;
  room?: Room;
  seats?: Seat[];
}

export interface KickSeatParams {
  roomId: string;
  hostSeatId: string;
  sessionSecret: string;
  targetSeatId: string;
}

export interface EvictOfflineSeatParams {
  roomId: string;
  hostSeatId: string;
  sessionSecret: string;
  targetSeatId: string;
  gameSupportsBots: boolean;
}

export interface ToggleReadyParams {
  roomId: string;
  seatId: string;
  sessionSecret: string;
  isReady: boolean;
}

export interface UpdateLobbySettingsParams {
  roomId: string;
  hostSeatId: string;
  sessionSecret: string;
  selectedGameId: string | null;
  gameConfig: Record<string, unknown>;
  isPublic: boolean;
  gameMaxPlayers: number;
  gameSupportsBots: boolean;
}

export interface AddBotParams {
  roomId: string;
  hostSeatId: string;
  sessionSecret: string;
  difficulty: BotDifficulty;
  displayName: string;
  avatarId: string;
}

export interface AddBotResult extends RoomSnapshot {
  seat: Seat;
}

export interface RemoveBotParams {
  roomId: string;
  hostSeatId: string;
  sessionSecret: string;
  botSeatId: string;
}

export interface StartMatchParams {
  roomId: string;
  hostSeatId: string;
  sessionSecret: string;
  initialState: unknown;
}

export interface ReturnToLobbyParams {
  roomId: string;
  hostSeatId: string;
  sessionSecret: string;
}

export interface PersistGameSnapshotParams {
  roomId: string;
  hostSeatId: string;
  sessionSecret: string;
  expectedVersion: number;
  nextState: unknown;
  nextVersion: number;
}

export interface ClaimHostParams {
  roomId: string;
  claimantSeatId: string;
  sessionSecret: string;
  expectedOldHostId: string;
}

export interface ClaimHostResult {
  claimed: boolean;
  hostSeatId: string | null;
  room: Room | null;
}

export interface HeartbeatRoomParams {
  roomId: string;
  hostSeatId: string;
  sessionSecret: string;
}

export interface HeartbeatRoomResult {
  ok: boolean;
  lastActiveAt: string;
}

export interface RoomService {
  createRoom(params: CreateRoomParams): Promise<CreateRoomResult>;
  joinRoomByCode(params: JoinRoomByCodeParams): Promise<JoinRoomResult>;
  leaveRoom(params: LeaveRoomParams): Promise<SeatDepartureResult>;
  kickSeat(params: KickSeatParams): Promise<RoomSnapshot>;
  evictOfflineSeat(params: EvictOfflineSeatParams): Promise<SeatDepartureResult>;
  toggleReady(params: ToggleReadyParams): Promise<RoomSnapshot>;
  updateLobbySettings(params: UpdateLobbySettingsParams): Promise<RoomSnapshot>;
  addBot(params: AddBotParams): Promise<AddBotResult>;
  removeBot(params: RemoveBotParams): Promise<RoomSnapshot>;
  startMatch(params: StartMatchParams): Promise<RoomSnapshot>;
  returnToLobby(params: ReturnToLobbyParams): Promise<RoomSnapshot>;
  persistGameSnapshot(params: PersistGameSnapshotParams): Promise<{ room: Room }>;
  claimHost(params: ClaimHostParams): Promise<ClaimHostResult>;
  heartbeatRoom(params: HeartbeatRoomParams): Promise<HeartbeatRoomResult>;
  listPublicRooms(): Promise<PublicRoomSummary[]>;
  getRoomSnapshot(roomId: string): Promise<RoomSnapshot | null>;
}

function mapRoomSnapshot(payload: RoomWithSeatsRpcResponse): RoomSnapshot {
  return {
    room: mapDbRoomToRoom(payload.room),
    seats: (payload.seats ?? []).map(mapDbSeatToSeat),
  };
}

function mapSeatDeparture(payload: SeatDepartureRpcResponse): SeatDepartureResult {
  return {
    roomDeleted: payload.room_deleted,
    matchAborted: payload.match_aborted,
    convertedToBot: payload.converted_to_bot,
    newHostSeatId: payload.new_host_seat_id,
    room: payload.room ? mapDbRoomToRoom(payload.room) : undefined,
    seats: payload.seats ? payload.seats.map(mapDbSeatToSeat) : undefined,
  };
}

export class SupabaseRoomService implements RoomService {
  private readonly explicitClient?: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.explicitClient = client;
  }

  private getClient(): SupabaseClient {
    return this.explicitClient ?? getSupabaseClient();
  }

  private async callRpc<TName extends SupabaseRpcName>(
    fn: TName,
    args: SupabaseRpcContracts[TName]['args']
  ): Promise<SupabaseRpcContracts[TName]['returns']> {
    const { data, error } = await this.getClient().rpc(fn, args);
    if (error) {
      throw new Error(error.message);
    }
    return data as SupabaseRpcContracts[TName]['returns'];
  }

  async createRoom(params: CreateRoomParams): Promise<CreateRoomResult> {
    const res = await this.callRpc('create_room', {
      p_name: params.name,
      p_is_public: params.isPublic,
      p_display_name: params.displayName,
      p_avatar_id: params.avatarId,
      p_session_id: params.sessionId,
      p_session_secret: params.sessionSecret,
    });
    return {
      ...mapRoomSnapshot(res),
      seat: mapDbSeatToSeat(res.seat),
    };
  }

  async joinRoomByCode(params: JoinRoomByCodeParams): Promise<JoinRoomResult> {
    const res = await this.callRpc('join_room_by_code', {
      p_code: normalizeRoomCode(params.code),
      p_display_name: params.displayName,
      p_avatar_id: params.avatarId,
      p_session_id: params.sessionId,
      p_session_secret: params.sessionSecret,
    });
    return {
      ...mapRoomSnapshot(res),
      seat: mapDbSeatToSeat(res.seat),
      reconnected: res.reconnected,
    };
  }

  async leaveRoom(params: LeaveRoomParams): Promise<SeatDepartureResult> {
    const res = await this.callRpc('leave_room', {
      p_room_id: params.roomId,
      p_seat_id: params.seatId,
      p_session_secret: params.sessionSecret,
      p_game_supports_bots: params.gameSupportsBots,
    });
    return mapSeatDeparture(res);
  }

  async kickSeat(params: KickSeatParams): Promise<RoomSnapshot> {
    const res = await this.callRpc('kick_seat', {
      p_room_id: params.roomId,
      p_host_seat_id: params.hostSeatId,
      p_session_secret: params.sessionSecret,
      p_target_seat_id: params.targetSeatId,
    });
    return mapRoomSnapshot(res);
  }

  async evictOfflineSeat(params: EvictOfflineSeatParams): Promise<SeatDepartureResult> {
    const res = await this.callRpc('evict_offline_seat', {
      p_room_id: params.roomId,
      p_host_seat_id: params.hostSeatId,
      p_session_secret: params.sessionSecret,
      p_target_seat_id: params.targetSeatId,
      p_game_supports_bots: params.gameSupportsBots,
    });
    return mapSeatDeparture(res);
  }

  async toggleReady(params: ToggleReadyParams): Promise<RoomSnapshot> {
    const res = await this.callRpc('toggle_ready', {
      p_room_id: params.roomId,
      p_seat_id: params.seatId,
      p_session_secret: params.sessionSecret,
      p_is_ready: params.isReady,
    });
    return mapRoomSnapshot(res);
  }

  async updateLobbySettings(params: UpdateLobbySettingsParams): Promise<RoomSnapshot> {
    const res = await this.callRpc('update_lobby_settings', {
      p_room_id: params.roomId,
      p_host_seat_id: params.hostSeatId,
      p_session_secret: params.sessionSecret,
      p_selected_game_id: params.selectedGameId,
      p_game_config: params.gameConfig,
      p_is_public: params.isPublic,
      p_game_max_players: params.gameMaxPlayers,
      p_game_supports_bots: params.gameSupportsBots,
    });
    return mapRoomSnapshot(res);
  }

  async addBot(params: AddBotParams): Promise<AddBotResult> {
    const res = await this.callRpc('add_bot', {
      p_room_id: params.roomId,
      p_host_seat_id: params.hostSeatId,
      p_session_secret: params.sessionSecret,
      p_difficulty: params.difficulty,
      p_display_name: params.displayName,
      p_avatar_id: params.avatarId,
    });
    return {
      ...mapRoomSnapshot(res),
      seat: mapDbSeatToSeat(res.seat),
    };
  }

  async removeBot(params: RemoveBotParams): Promise<RoomSnapshot> {
    const res = await this.callRpc('remove_bot', {
      p_room_id: params.roomId,
      p_host_seat_id: params.hostSeatId,
      p_session_secret: params.sessionSecret,
      p_bot_seat_id: params.botSeatId,
    });
    return mapRoomSnapshot(res);
  }

  async startMatch(params: StartMatchParams): Promise<RoomSnapshot> {
    const res = await this.callRpc('start_match', {
      p_room_id: params.roomId,
      p_host_seat_id: params.hostSeatId,
      p_session_secret: params.sessionSecret,
      p_initial_state: params.initialState,
    });
    return mapRoomSnapshot(res);
  }

  async returnToLobby(params: ReturnToLobbyParams): Promise<RoomSnapshot> {
    const res = await this.callRpc('return_to_lobby', {
      p_room_id: params.roomId,
      p_host_seat_id: params.hostSeatId,
      p_session_secret: params.sessionSecret,
    });
    return mapRoomSnapshot(res);
  }

  async persistGameSnapshot(params: PersistGameSnapshotParams): Promise<{ room: Room }> {
    const res = await this.callRpc('persist_game_snapshot', {
      p_room_id: params.roomId,
      p_host_seat_id: params.hostSeatId,
      p_session_secret: params.sessionSecret,
      p_expected_version: params.expectedVersion,
      p_next_state: params.nextState,
      p_next_version: params.nextVersion,
    });
    return {
      room: mapDbRoomToRoom(res.room),
    };
  }

  async claimHost(params: ClaimHostParams): Promise<ClaimHostResult> {
    const res = await this.callRpc('claim_host', {
      p_room_id: params.roomId,
      p_claimant_seat_id: params.claimantSeatId,
      p_session_secret: params.sessionSecret,
      p_expected_old_host_id: params.expectedOldHostId,
    });
    return {
      claimed: res.claimed,
      hostSeatId: res.host_seat_id,
      room: res.room ? mapDbRoomToRoom(res.room) : null,
    };
  }

  async heartbeatRoom(params: HeartbeatRoomParams): Promise<HeartbeatRoomResult> {
    const res = await this.callRpc('heartbeat_room', {
      p_room_id: params.roomId,
      p_host_seat_id: params.hostSeatId,
      p_session_secret: params.sessionSecret,
    });
    return {
      ok: res.ok,
      lastActiveAt: res.last_active_at,
    };
  }

  async listPublicRooms(): Promise<PublicRoomSummary[]> {
    const rows = await this.callRpc('list_public_rooms', {});
    return (rows ?? []).map(mapDbPublicRoomSummary);
  }

  async getRoomSnapshot(roomId: string): Promise<RoomSnapshot | null> {
    const client = this.getClient();
    const [roomResult, seatsResult] = await Promise.all([
      client.from('rooms').select('*').eq('id', roomId).maybeSingle<DbRoomRow>(),
      client
        .from('public_room_seats')
        .select('*')
        .eq('room_id', roomId)
        .order('seat_index', { ascending: true })
        .returns<DbPublicSeatRow[]>(),
    ]);

    if (roomResult.error) {
      throw new Error(roomResult.error.message);
    }
    if (seatsResult.error) {
      throw new Error(seatsResult.error.message);
    }
    if (!roomResult.data) {
      return null;
    }

    return {
      room: mapDbRoomToRoom(roomResult.data),
      seats: (seatsResult.data ?? []).map(mapDbSeatToSeat),
    };
  }
}
