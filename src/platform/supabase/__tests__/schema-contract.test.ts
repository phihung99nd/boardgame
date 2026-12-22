import { describe, it, expect } from 'vitest';
import sql from '../../../../supabase/migrations/001_initial_schema.sql?raw';
import { getSupabaseClient, isSupabaseConfigured } from '../client';
import {
  mapDbPublicRoomSummary,
  mapDbRoomToRoom,
  mapDbSeatToSeat,
  type SupabaseRpcName,
} from '../rpc-types';

const REQUIRED_RPCS: readonly SupabaseRpcName[] = [
  'create_room',
  'join_room_by_code',
  'leave_room',
  'kick_seat',
  'evict_offline_seat',
  'toggle_ready',
  'update_lobby_settings',
  'add_bot',
  'remove_bot',
  'start_match',
  'return_to_lobby',
  'persist_game_snapshot',
  'claim_host',
  'heartbeat_room',
  'list_public_rooms',
];

describe('supabase schema contract', () => {
  it('enables pgcrypto and defines rooms, room_seats with constraints, RLS, and safe public view', () => {
    expect(sql).toMatch(/create extension if not exists pgcrypto/i);
    expect(sql).toMatch(/create table\s+(if not exists\s+)?public\.rooms/i);
    expect(sql).toMatch(/create table\s+(if not exists\s+)?public\.room_seats/i);
    expect(sql).toMatch(/is_temp_replacement\s+boolean\s+not null\s+default\s+false/i);
    expect(sql).toMatch(
      /max_players\s+integer\s+not null\s+default\s+4\s+check\s*\(\s*max_players\s+between\s+2\s+and\s+16\s*\)/i
    );
    expect(sql).toMatch(
      /seat_index\s+integer\s+not null\s+check\s*\(\s*seat_index\s+between\s+0\s+and\s+15\s*\)/i
    );
    expect(sql).toMatch(/unique\s*\(\s*room_id\s*,\s*seat_index\s*\)/i);
    expect(sql).toMatch(/alter table\s+public\.rooms\s+enable row level security/i);
    expect(sql).toMatch(/alter table\s+public\.room_seats\s+enable row level security/i);
    expect(sql).toMatch(/create\s+(or replace\s+)?view\s+public\.public_room_seats/i);
  });

  it('hides session_id and session_secret_hash from public_room_seats view', () => {
    const viewMatch = sql.match(
      /create\s+(or replace\s+)?view\s+public\.public_room_seats\s+as\s+select([\s\S]*?)from\s+public\.room_seats/i
    );
    expect(viewMatch).not.toBeNull();
    const selectedColumns = viewMatch?.[2] ?? '';
    expect(selectedColumns).toMatch(/\bid\b/i);
    expect(selectedColumns).toMatch(/\broom_id\b/i);
    expect(selectedColumns).toMatch(/\bseat_index\b/i);
    expect(selectedColumns).toMatch(/\bis_bot\b/i);
    expect(selectedColumns).toMatch(/\bis_temp_replacement\b/i);
    expect(selectedColumns).toMatch(/\bbot_difficulty\b/i);
    expect(selectedColumns).toMatch(/\bdisplay_name\b/i);
    expect(selectedColumns).toMatch(/\bavatar_id\b/i);
    expect(selectedColumns).toMatch(/\bis_ready\b/i);
    expect(selectedColumns).toMatch(/\bjoined_at\b/i);
    expect(selectedColumns).not.toMatch(/session_id/i);
    expect(selectedColumns).not.toMatch(/session_secret_hash/i);
  });

  it('defines all 15 SECURITY DEFINER RPC functions with search_path = public', () => {
    expect(REQUIRED_RPCS).toHaveLength(15);
    for (const fn of REQUIRED_RPCS) {
      const fnRegex = new RegExp(
        `create\\s+(or replace\\s+)?function\\s+public\\.${fn}\\s*\\([\\s\\S]*?\\$\\$;`,
        'i'
      );
      const match = sql.match(fnRegex);
      expect(match, `Missing function public.${fn}`).not.toBeNull();
      const body = match?.[0] ?? '';
      expect(body).toMatch(/security definer/i);
      expect(body).toMatch(/set search_path\s*=\s*public/i);
    }
  });

  it('hashes secrets via pgcrypto digest and enforces safe room code alphabet without 0, O, 1, I, L', () => {
    expect(sql).toMatch(/digest\s*\(/i);
    expect(sql).toContain('ABCDEFGHJKMNPQRSTUVWXYZ23456789');
  });

  it('covers mid-match departure, lobby cleanup, optimistic concurrency, atomic claim_host, and public room listing rules', () => {
    expect(sql).toMatch(/p_game_supports_bots/i);
    expect(sql).toMatch(/is_temp_replacement\s*=\s*true/i);
    expect(sql).toMatch(
      /state_version\s*(<>|!=)\s*p_expected_version|and\s+state_version\s*=\s*p_expected_version/i
    );
    expect(sql).toMatch(/host_seat_id\s*=\s*p_expected_old_host_id/i);
    expect(sql).toMatch(/interval\s+'24 hours'/i);
    expect(sql).toMatch(/interval\s+'15 minutes'/i);
  });

  it('maps database row shapes cleanly to core domain models', () => {
    const room = mapDbRoomToRoom({
      id: 'r1',
      code: 'A7K9M2',
      name: 'Phòng thử',
      is_public: true,
      status: 'lobby',
      host_seat_id: 's1',
      selected_game_id: '_sandbox',
      game_config: { target: 10 },
      game_state: null,
      state_version: 0,
      max_players: 4,
      created_at: '2026-12-20T00:00:00Z',
      updated_at: '2026-12-20T00:00:00Z',
      last_active_at: '2026-12-20T00:00:00Z',
    });
    expect(room.hostSeatId).toBe('s1');
    expect(room.selectedGameId).toBe('_sandbox');

    const seat = mapDbSeatToSeat({
      id: 's1',
      room_id: 'r1',
      seat_index: 0,
      is_bot: false,
      is_temp_replacement: false,
      bot_difficulty: null,
      display_name: 'Minh',
      avatar_id: 'fox',
      is_ready: true,
      joined_at: '2026-12-20T00:00:00Z',
    });
    expect(seat.seatIndex).toBe(0);
    expect(seat.isTempReplacement).toBe(false);

    const summary = mapDbPublicRoomSummary({
      id: 'r1',
      code: 'A7K9M2',
      name: 'Phòng thử',
      selected_game_id: null,
      seat_count: 2,
      max_players: 4,
      host_display_name: 'Minh',
      last_active_at: '2026-12-20T00:00:00Z',
    });
    expect(summary.seatCount).toBe(2);
    expect(summary.hostDisplayName).toBe('Minh');
  });

  it('reports unconfigured when env vars are missing and throws clear error on getSupabaseClient()', () => {
    expect(typeof isSupabaseConfigured()).toBe('boolean');
    if (!isSupabaseConfigured()) {
      expect(() => getSupabaseClient()).toThrow(/VITE_SUPABASE_URL|Supabase/i);
    }
  });
});
