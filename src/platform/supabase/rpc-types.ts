import type {
  BotDifficulty,
  PublicRoomSummary,
  Room,
  RoomStatus,
  Seat,
} from '@/core';

/**
 * Raw row shape returned by `public.rooms` queries and RPC JSONB payloads.
 */
export interface DbRoomRow {
  id: string;
  code: string;
  name: string;
  is_public: boolean;
  status: RoomStatus;
  host_seat_id: string;
  selected_game_id: string | null;
  game_config: Record<string, unknown>;
  game_state: unknown | null;
  state_version: number;
  max_players: number;
  created_at: string;
  updated_at: string;
  last_active_at: string;
}

/**
 * Raw row shape returned by `public.public_room_seats` view and RPC JSONB payloads.
 * Intentionally omits `session_id` and `session_secret_hash`.
 */
export interface DbPublicSeatRow {
  id: string;
  room_id: string;
  seat_index: 0 | 1 | 2 | 3;
  is_bot: boolean;
  is_temp_replacement: boolean;
  bot_difficulty: BotDifficulty | null;
  display_name: string;
  avatar_id: string;
  is_ready: boolean;
  joined_at: string;
}

/**
 * Raw row shape returned by `public.list_public_rooms()`.
 */
export interface DbPublicRoomSummaryRow {
  id: string;
  code: string;
  name: string;
  selected_game_id: string | null;
  seat_count: number;
  max_players: number;
  host_display_name: string;
  last_active_at: string;
}

export interface CreateRoomRpcArgs {
  p_name: string;
  p_is_public: boolean;
  p_display_name: string;
  p_avatar_id: string;
  p_session_id: string;
  p_session_secret: string;
}

export interface JoinRoomByCodeRpcArgs {
  p_code: string;
  p_display_name: string;
  p_avatar_id: string;
  p_session_id: string;
  p_session_secret: string;
}

export interface LeaveRoomRpcArgs {
  p_room_id: string;
  p_seat_id: string;
  p_session_secret: string;
  p_game_supports_bots: boolean;
}

export interface KickSeatRpcArgs {
  p_room_id: string;
  p_host_seat_id: string;
  p_session_secret: string;
  p_target_seat_id: string;
}

export interface EvictOfflineSeatRpcArgs {
  p_room_id: string;
  p_host_seat_id: string;
  p_session_secret: string;
  p_target_seat_id: string;
  p_game_supports_bots: boolean;
}

export interface ToggleReadyRpcArgs {
  p_room_id: string;
  p_seat_id: string;
  p_session_secret: string;
  p_is_ready: boolean;
}

export interface UpdateLobbySettingsRpcArgs {
  p_room_id: string;
  p_host_seat_id: string;
  p_session_secret: string;
  p_selected_game_id: string | null;
  p_game_config: Record<string, unknown>;
  p_is_public: boolean;
  p_game_max_players: number;
  p_game_supports_bots: boolean;
}

export interface AddBotRpcArgs {
  p_room_id: string;
  p_host_seat_id: string;
  p_session_secret: string;
  p_difficulty: BotDifficulty;
  p_display_name: string;
  p_avatar_id: string;
}

export interface RemoveBotRpcArgs {
  p_room_id: string;
  p_host_seat_id: string;
  p_session_secret: string;
  p_bot_seat_id: string;
}

export interface StartMatchRpcArgs {
  p_room_id: string;
  p_host_seat_id: string;
  p_session_secret: string;
  p_initial_state: unknown;
}

export interface ReturnToLobbyRpcArgs {
  p_room_id: string;
  p_host_seat_id: string;
  p_session_secret: string;
}

export interface PersistGameSnapshotRpcArgs {
  p_room_id: string;
  p_host_seat_id: string;
  p_session_secret: string;
  p_expected_version: number;
  p_next_state: unknown;
  p_next_version: number;
}

export interface ClaimHostRpcArgs {
  p_room_id: string;
  p_claimant_seat_id: string;
  p_session_secret: string;
  p_expected_old_host_id: string;
}

export interface HeartbeatRoomRpcArgs {
  p_room_id: string;
  p_host_seat_id: string;
  p_session_secret: string;
}

export interface RoomWithSeatsRpcResponse {
  room: DbRoomRow;
  seats: DbPublicSeatRow[];
}

export interface CreateRoomRpcResponse extends RoomWithSeatsRpcResponse {
  seat: DbPublicSeatRow;
}

export interface JoinRoomRpcResponse extends RoomWithSeatsRpcResponse {
  seat: DbPublicSeatRow;
  reconnected: boolean;
}

export interface AddBotRpcResponse extends RoomWithSeatsRpcResponse {
  seat: DbPublicSeatRow;
}

export interface SeatDepartureRpcResponse {
  room_deleted: boolean;
  match_aborted: boolean;
  converted_to_bot: boolean;
  new_host_seat_id: string | null;
  room?: DbRoomRow;
  seats?: DbPublicSeatRow[];
}

export interface PersistGameSnapshotRpcResponse {
  room: DbRoomRow;
}

export interface ClaimHostRpcResponse {
  claimed: boolean;
  host_seat_id: string | null;
  room: DbRoomRow | null;
}

export interface HeartbeatRoomRpcResponse {
  ok: boolean;
  last_active_at: string;
}

export interface SupabaseRpcContracts {
  create_room: { args: CreateRoomRpcArgs; returns: CreateRoomRpcResponse };
  join_room_by_code: { args: JoinRoomByCodeRpcArgs; returns: JoinRoomRpcResponse };
  leave_room: { args: LeaveRoomRpcArgs; returns: SeatDepartureRpcResponse };
  kick_seat: { args: KickSeatRpcArgs; returns: RoomWithSeatsRpcResponse };
  evict_offline_seat: { args: EvictOfflineSeatRpcArgs; returns: SeatDepartureRpcResponse };
  toggle_ready: { args: ToggleReadyRpcArgs; returns: RoomWithSeatsRpcResponse };
  update_lobby_settings: { args: UpdateLobbySettingsRpcArgs; returns: RoomWithSeatsRpcResponse };
  add_bot: { args: AddBotRpcArgs; returns: AddBotRpcResponse };
  remove_bot: { args: RemoveBotRpcArgs; returns: RoomWithSeatsRpcResponse };
  start_match: { args: StartMatchRpcArgs; returns: RoomWithSeatsRpcResponse };
  return_to_lobby: { args: ReturnToLobbyRpcArgs; returns: RoomWithSeatsRpcResponse };
  persist_game_snapshot: {
    args: PersistGameSnapshotRpcArgs;
    returns: PersistGameSnapshotRpcResponse;
  };
  claim_host: { args: ClaimHostRpcArgs; returns: ClaimHostRpcResponse };
  heartbeat_room: { args: HeartbeatRoomRpcArgs; returns: HeartbeatRoomRpcResponse };
  list_public_rooms: { args: Record<string, never>; returns: DbPublicRoomSummaryRow[] };
}

export type SupabaseRpcName = keyof SupabaseRpcContracts;

/** Maps a raw Postgres `rooms` row to the domain `Room` model. */
export function mapDbRoomToRoom(row: DbRoomRow): Room {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    isPublic: row.is_public,
    status: row.status,
    hostSeatId: row.host_seat_id,
    selectedGameId: row.selected_game_id,
    gameConfig: row.game_config ?? {},
    gameState: row.game_state ?? null,
    stateVersion: row.state_version,
    maxPlayers: row.max_players,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastActiveAt: row.last_active_at,
  };
}

/** Maps a raw `public_room_seats` row to the domain `Seat` model. */
export function mapDbSeatToSeat(row: DbPublicSeatRow): Seat {
  return {
    id: row.id,
    roomId: row.room_id,
    seatIndex: row.seat_index,
    isBot: row.is_bot,
    isTempReplacement: row.is_temp_replacement,
    botDifficulty: row.bot_difficulty,
    displayName: row.display_name,
    avatarId: row.avatar_id,
    isReady: row.is_ready,
    joinedAt: row.joined_at,
  };
}

/** Maps a raw `list_public_rooms` row to the domain `PublicRoomSummary` model. */
export function mapDbPublicRoomSummary(row: DbPublicRoomSummaryRow): PublicRoomSummary {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    selectedGameId: row.selected_game_id,
    seatCount: row.seat_count,
    maxPlayers: row.max_players,
    hostDisplayName: row.host_display_name,
    lastActiveAt: row.last_active_at,
  };
}
