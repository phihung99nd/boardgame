-- ============================================================================
-- 001_initial_schema.sql
-- Modular Boardgame Platform: Tables, Indexes, Safe View, RLS & 15 Atomic RPCs
-- Run once (or idempotently) in Supabase SQL Editor.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tables & Constraints
-- ----------------------------------------------------------------------------

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (
    char_length(code) = 6
    and code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$'
  ),
  name text not null check (char_length(trim(name)) between 1 and 40),
  is_public boolean not null default true,
  status text not null default 'lobby' check (status in ('lobby', 'playing')),
  host_seat_id uuid,
  selected_game_id text,
  game_config jsonb not null default '{}'::jsonb,
  game_state jsonb,
  state_version integer not null default 0 check (state_version >= 0),
  max_players integer not null default 4 check (max_players between 2 and 16),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_active_at timestamptz not null default now()
);

create table if not exists public.room_seats (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  seat_index integer not null check (seat_index between 0 and 15),
  session_id text,
  session_secret_hash text,
  is_bot boolean not null default false,
  is_temp_replacement boolean not null default false,
  bot_difficulty text check (bot_difficulty in ('easy', 'normal')),
  display_name text not null check (char_length(trim(display_name)) between 1 and 40),
  avatar_id text not null check (char_length(trim(avatar_id)) > 0),
  is_ready boolean not null default false,
  joined_at timestamptz not null default now(),
  unique (room_id, seat_index)
);

-- Ensure existing tables created with older 2..4 / 0..3 constraints are upgraded idempotently
alter table public.rooms
  drop constraint if exists rooms_max_players_check,
  add constraint rooms_max_players_check check (max_players between 2 and 16);

alter table public.room_seats
  drop constraint if exists room_seats_seat_index_check,
  add constraint room_seats_seat_index_check check (seat_index between 0 and 15);

create index if not exists idx_rooms_public_lobby
  on public.rooms (is_public, status, last_active_at desc);

create index if not exists idx_rooms_last_active
  on public.rooms (last_active_at);

create index if not exists idx_room_seats_room_id
  on public.room_seats (room_id, seat_index);

create unique index if not exists idx_room_seats_room_session
  on public.room_seats (room_id, session_id)
  where session_id is not null;

-- ----------------------------------------------------------------------------
-- 2. Safe Public View (never exposes session_id or session_secret_hash)
-- ----------------------------------------------------------------------------

create or replace view public.public_room_seats as
select
  id,
  room_id,
  seat_index,
  is_bot,
  is_temp_replacement,
  bot_difficulty,
  display_name,
  avatar_id,
  is_ready,
  joined_at
from public.room_seats;

-- ----------------------------------------------------------------------------
-- 3. Row Level Security (RLS) & Privileges
-- ----------------------------------------------------------------------------

alter table public.rooms enable row level security;
alter table public.room_seats enable row level security;

revoke all on public.rooms from anon, authenticated;
revoke all on public.room_seats from anon, authenticated;

grant select on public.rooms to anon, authenticated;
grant select on public.public_room_seats to anon, authenticated;

drop policy if exists rooms_select_public on public.rooms;
create policy rooms_select_public
  on public.rooms
  for select
  to anon, authenticated
  using (true);

-- Note: public.room_seats intentionally has NO SELECT/INSERT/UPDATE/DELETE policies
-- for anon/authenticated. Direct table reads are blocked; clients must read via
-- public.public_room_seats or RPCs, and all writes go through SECURITY DEFINER RPCs.

-- ----------------------------------------------------------------------------
-- 4. Internal Helpers (not directly callable by anon/authenticated)
-- ----------------------------------------------------------------------------

create or replace function public.hash_session_secret(p_secret text)
returns text
language sql
stable
security definer
set search_path = public, extensions
as $$
  select encode(digest(p_secret, 'sha256'), 'hex');
$$;

create or replace function public.verify_seat_secret(p_seat_id uuid, p_secret text)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1
    from public.room_seats s
    where s.id = p_seat_id
      and s.is_bot = false
      and p_secret is not null
      and char_length(p_secret) > 0
      and s.session_secret_hash = public.hash_session_secret(p_secret)
  );
$$;

create or replace function public.generate_room_code()
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_alphabet_len constant integer := char_length(v_alphabet);
  v_code text;
  v_attempt integer := 0;
  v_i integer;
  v_pos integer;
begin
  loop
    v_attempt := v_attempt + 1;
    if v_attempt > 50 then
      raise exception 'Không thể tạo mã phòng duy nhất, vui lòng thử lại';
    end if;

    v_code := '';
    for v_i in 1..6 loop
      v_pos := floor(random() * v_alphabet_len)::integer + 1;
      v_code := v_code || substr(v_alphabet, v_pos, 1);
    end loop;

    exit when not exists (select 1 from public.rooms where code = v_code);
  end loop;

  return v_code;
end;
$$;

create or replace function public.get_public_seats_json(p_room_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select jsonb_agg(to_jsonb(ps) order by ps.seat_index asc)
      from public.public_room_seats ps
      where ps.room_id = p_room_id
    ),
    '[]'::jsonb
  );
$$;

create or replace function public.handle_seat_departure(
  p_room_id uuid,
  p_target_seat_id uuid,
  p_game_supports_bots boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
  v_target public.room_seats%rowtype;
  v_next_human_id uuid;
  v_new_host_id uuid;
begin
  select * into v_room from public.rooms where id = p_room_id;
  if not found then
    return jsonb_build_object(
      'room_deleted', true,
      'match_aborted', false,
      'converted_to_bot', false,
      'new_host_seat_id', null
    );
  end if;

  select * into v_target
  from public.room_seats
  where id = p_target_seat_id and room_id = p_room_id;

  if not found then
    raise exception 'Không tìm thấy ghế trong phòng';
  end if;

  -- Find lowest seat_index remaining human seat (excluding departing seat)
  select s.id into v_next_human_id
  from public.room_seats s
  where s.room_id = p_room_id
    and s.is_bot = false
    and s.id <> p_target_seat_id
  order by s.seat_index asc
  limit 1;

  -- No human players left -> delete room cleanly
  if v_next_human_id is null then
    delete from public.rooms where id = p_room_id;
    return jsonb_build_object(
      'room_deleted', true,
      'match_aborted', false,
      'converted_to_bot', false,
      'new_host_seat_id', null
    );
  end if;

  -- Migrate Host first if the departing seat was Host
  v_new_host_id := v_room.host_seat_id;
  if v_room.host_seat_id = p_target_seat_id then
    v_new_host_id := v_next_human_id;
    update public.rooms
    set host_seat_id = v_new_host_id
    where id = p_room_id;
  end if;

  -- Lobby departure: delete seat
  if v_room.status = 'lobby' then
    delete from public.room_seats where id = p_target_seat_id and room_id = p_room_id;

    update public.rooms
    set updated_at = now(),
        last_active_at = now()
    where id = p_room_id
    returning * into v_room;

    return jsonb_build_object(
      'room_deleted', false,
      'match_aborted', false,
      'converted_to_bot', false,
      'new_host_seat_id', v_new_host_id,
      'room', to_jsonb(v_room),
      'seats', public.get_public_seats_json(p_room_id)
    );
  end if;

  -- Mid-match departure when game supports bots: convert to temporary replacement bot
  if coalesce(p_game_supports_bots, false) = true then
    update public.room_seats
    set is_bot = true,
        is_temp_replacement = true,
        bot_difficulty = 'normal',
        is_ready = true,
        session_id = null,
        session_secret_hash = null,
        display_name = case
          when display_name like '% (Bot)' then display_name
          else left(display_name, 34) || ' (Bot)'
        end
    where id = p_target_seat_id and room_id = p_room_id;

    update public.rooms
    set updated_at = now(),
        last_active_at = now()
    where id = p_room_id
    returning * into v_room;

    return jsonb_build_object(
      'room_deleted', false,
      'match_aborted', false,
      'converted_to_bot', true,
      'new_host_seat_id', v_new_host_id,
      'room', to_jsonb(v_room),
      'seats', public.get_public_seats_json(p_room_id)
    );
  end if;

  -- Mid-match departure when game does NOT support bots: abort match back to lobby & remove seat
  delete from public.room_seats where id = p_target_seat_id and room_id = p_room_id;
  delete from public.room_seats where room_id = p_room_id and is_temp_replacement = true;
  update public.room_seats
  set is_ready = false
  where room_id = p_room_id and is_bot = false;

  update public.rooms
  set status = 'lobby',
      game_state = null,
      state_version = 0,
      updated_at = now(),
      last_active_at = now()
  where id = p_room_id
  returning * into v_room;

  return jsonb_build_object(
    'room_deleted', false,
    'match_aborted', true,
    'converted_to_bot', false,
    'new_host_seat_id', v_new_host_id,
    'room', to_jsonb(v_room),
    'seats', public.get_public_seats_json(p_room_id)
  );
end;
$$;

revoke all on function public.hash_session_secret(text) from public, anon, authenticated;
revoke all on function public.verify_seat_secret(uuid, text) from public, anon, authenticated;
revoke all on function public.generate_room_code() from public, anon, authenticated;
revoke all on function public.get_public_seats_json(uuid) from public, anon, authenticated;
revoke all on function public.handle_seat_departure(uuid, uuid, boolean) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. The 15 SECURITY DEFINER RPC Functions (all with set search_path = public)
-- ----------------------------------------------------------------------------

-- 1) create_room
create or replace function public.create_room(
  p_name text,
  p_is_public boolean,
  p_display_name text,
  p_avatar_id text,
  p_session_id text,
  p_session_secret text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room_name text := trim(coalesce(p_name, ''));
  v_display_name text := trim(coalesce(p_display_name, ''));
  v_avatar_id text := trim(coalesce(p_avatar_id, ''));
  v_session_id text := trim(coalesce(p_session_id, ''));
  v_code text;
  v_room_id uuid := gen_random_uuid();
  v_seat_id uuid := gen_random_uuid();
  v_room public.rooms%rowtype;
  v_seat public.public_room_seats%rowtype;
begin
  if char_length(v_room_name) < 1 or char_length(v_room_name) > 40 then
    raise exception 'Tên phòng phải từ 1 đến 40 ký tự';
  end if;
  if char_length(v_display_name) < 1 or char_length(v_display_name) > 24 then
    raise exception 'Tên hiển thị phải từ 1 đến 24 ký tự';
  end if;
  if char_length(v_avatar_id) = 0 then
    raise exception 'Avatar không hợp lệ';
  end if;
  if char_length(v_session_id) = 0 or p_session_secret is null or char_length(p_session_secret) = 0 then
    raise exception 'Thông tin phiên làm việc không hợp lệ';
  end if;

  v_code := public.generate_room_code();

  insert into public.rooms (
    id, code, name, is_public, status, host_seat_id, max_players
  ) values (
    v_room_id, v_code, v_room_name, coalesce(p_is_public, true), 'lobby', v_seat_id, 4
  )
  returning * into v_room;

  insert into public.room_seats (
    id, room_id, seat_index, session_id, session_secret_hash,
    is_bot, is_temp_replacement, bot_difficulty, display_name, avatar_id, is_ready
  ) values (
    v_seat_id, v_room_id, 0, v_session_id, public.hash_session_secret(p_session_secret),
    false, false, null, v_display_name, v_avatar_id, false
  );

  select * into v_seat from public.public_room_seats where id = v_seat_id;

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'seat', to_jsonb(v_seat),
    'seats', public.get_public_seats_json(v_room_id)
  );
end;
$$;

-- 2) join_room_by_code
create or replace function public.join_room_by_code(
  p_code text,
  p_display_name text,
  p_avatar_id text,
  p_session_id text,
  p_session_secret text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(regexp_replace(trim(coalesce(p_code, '')), '[\s-]+', '', 'g'));
  v_display_name text := trim(coalesce(p_display_name, ''));
  v_avatar_id text := trim(coalesce(p_avatar_id, ''));
  v_session_id text := trim(coalesce(p_session_id, ''));
  v_room public.rooms%rowtype;
  v_existing_seat public.room_seats%rowtype;
  v_seat public.public_room_seats%rowtype;
  v_seat_count integer;
  v_next_index integer;
  v_new_seat_id uuid := gen_random_uuid();
begin
  if char_length(v_code) <> 6 then
    raise exception 'Mã phòng phải gồm đúng 6 ký tự';
  end if;
  if char_length(v_display_name) < 1 or char_length(v_display_name) > 24 then
    raise exception 'Tên hiển thị phải từ 1 đến 24 ký tự';
  end if;
  if char_length(v_avatar_id) = 0 then
    raise exception 'Avatar không hợp lệ';
  end if;
  if char_length(v_session_id) = 0 or p_session_secret is null or char_length(p_session_secret) = 0 then
    raise exception 'Thông tin phiên làm việc không hợp lệ';
  end if;

  select * into v_room
  from public.rooms
  where code = v_code
  for update;

  if not found then
    raise exception 'Không tìm thấy phòng với mã %', v_code;
  end if;

  -- Reconnect check for matching session_id in the same room
  select * into v_existing_seat
  from public.room_seats
  where room_id = v_room.id
    and session_id = v_session_id
    and is_bot = false;

  if found then
    if not public.verify_seat_secret(v_existing_seat.id, p_session_secret) then
      raise exception 'Phiên làm việc không khớp để nhận lại ghế cũ';
    end if;

    update public.room_seats
    set display_name = v_display_name,
        avatar_id = v_avatar_id
    where id = v_existing_seat.id;

    update public.rooms
    set last_active_at = now(),
        updated_at = now()
    where id = v_room.id
    returning * into v_room;

    select * into v_seat from public.public_room_seats where id = v_existing_seat.id;

    return jsonb_build_object(
      'room', to_jsonb(v_room),
      'seat', to_jsonb(v_seat),
      'seats', public.get_public_seats_json(v_room.id),
      'reconnected', true
    );
  end if;

  if v_room.status <> 'lobby' then
    raise exception 'Phòng đang trong ván chơi, không thể tham gia mới';
  end if;

  select count(*) into v_seat_count
  from public.room_seats
  where room_id = v_room.id;

  if v_seat_count >= v_room.max_players then
    raise exception 'Phòng đã đủ người chơi';
  end if;

  select gs.idx into v_next_index
  from generate_series(0, v_room.max_players - 1) as gs(idx)
  where not exists (
    select 1 from public.room_seats s
    where s.room_id = v_room.id and s.seat_index = gs.idx
  )
  order by gs.idx asc
  limit 1;

  if v_next_index is null then
    raise exception 'Phòng đã đủ ghế';
  end if;

  insert into public.room_seats (
    id, room_id, seat_index, session_id, session_secret_hash,
    is_bot, is_temp_replacement, bot_difficulty, display_name, avatar_id, is_ready
  ) values (
    v_new_seat_id, v_room.id, v_next_index, v_session_id, public.hash_session_secret(p_session_secret),
    false, false, null, v_display_name, v_avatar_id, false
  );

  update public.rooms
  set last_active_at = now(),
      updated_at = now()
  where id = v_room.id
  returning * into v_room;

  select * into v_seat from public.public_room_seats where id = v_new_seat_id;

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'seat', to_jsonb(v_seat),
    'seats', public.get_public_seats_json(v_room.id),
    'reconnected', false
  );
end;
$$;

-- 3) leave_room
create or replace function public.leave_room(
  p_room_id uuid,
  p_seat_id uuid,
  p_session_secret text,
  p_game_supports_bots boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
begin
  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    return jsonb_build_object(
      'room_deleted', true,
      'match_aborted', false,
      'converted_to_bot', false,
      'new_host_seat_id', null
    );
  end if;

  if not exists (
    select 1 from public.room_seats where id = p_seat_id and room_id = p_room_id
  ) then
    raise exception 'Không tìm thấy ghế trong phòng';
  end if;

  if not public.verify_seat_secret(p_seat_id, p_session_secret) then
    raise exception 'Không có quyền rời ghế này';
  end if;

  return public.handle_seat_departure(p_room_id, p_seat_id, p_game_supports_bots);
end;
$$;

-- 4) kick_seat
create or replace function public.kick_seat(
  p_room_id uuid,
  p_host_seat_id uuid,
  p_session_secret text,
  p_target_seat_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
begin
  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'Phòng không tồn tại';
  end if;
  if v_room.host_seat_id <> p_host_seat_id or not public.verify_seat_secret(p_host_seat_id, p_session_secret) then
    raise exception 'Chỉ Chủ phòng mới có quyền mời người chơi ra';
  end if;
  if v_room.status <> 'lobby' then
    raise exception 'Chỉ có thể mời ra khi đang ở phòng chờ';
  end if;
  if p_target_seat_id = p_host_seat_id then
    raise exception 'Chủ phòng không thể tự mời chính mình';
  end if;

  delete from public.room_seats
  where id = p_target_seat_id and room_id = p_room_id;

  if not found then
    raise exception 'Không tìm thấy ghế cần mời ra';
  end if;

  update public.rooms
  set updated_at = now(),
      last_active_at = now()
  where id = p_room_id
  returning * into v_room;

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'seats', public.get_public_seats_json(p_room_id)
  );
end;
$$;

-- 5) evict_offline_seat
create or replace function public.evict_offline_seat(
  p_room_id uuid,
  p_host_seat_id uuid,
  p_session_secret text,
  p_target_seat_id uuid,
  p_game_supports_bots boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
  v_target public.room_seats%rowtype;
begin
  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'Phòng không tồn tại';
  end if;
  if v_room.host_seat_id <> p_host_seat_id or not public.verify_seat_secret(p_host_seat_id, p_session_secret) then
    raise exception 'Chỉ Chủ phòng mới có quyền dọn ghế mất kết nối';
  end if;
  if p_target_seat_id = p_host_seat_id then
    raise exception 'Không thể tự dọn ghế của Chủ phòng';
  end if;

  select * into v_target
  from public.room_seats
  where id = p_target_seat_id and room_id = p_room_id;

  if not found then
    raise exception 'Không tìm thấy ghế cần dọn';
  end if;
  if v_target.is_bot then
    raise exception 'Không thể dọn ghế Bot như ghế mất kết nối';
  end if;

  return public.handle_seat_departure(p_room_id, p_target_seat_id, p_game_supports_bots);
end;
$$;

-- 6) toggle_ready
create or replace function public.toggle_ready(
  p_room_id uuid,
  p_seat_id uuid,
  p_session_secret text,
  p_is_ready boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
begin
  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'Phòng không tồn tại';
  end if;
  if v_room.status <> 'lobby' then
    raise exception 'Chỉ có thể đổi trạng thái sẵn sàng ở phòng chờ';
  end if;
  if not exists (
    select 1 from public.room_seats where id = p_seat_id and room_id = p_room_id
  ) then
    raise exception 'Không tìm thấy ghế trong phòng';
  end if;
  if not public.verify_seat_secret(p_seat_id, p_session_secret) then
    raise exception 'Không có quyền cập nhật trạng thái sẵn sàng';
  end if;

  update public.room_seats
  set is_ready = coalesce(p_is_ready, false)
  where id = p_seat_id and room_id = p_room_id;

  update public.rooms
  set updated_at = now(),
      last_active_at = now()
  where id = p_room_id
  returning * into v_room;

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'seats', public.get_public_seats_json(p_room_id)
  );
end;
$$;

-- 7) update_lobby_settings
create or replace function public.update_lobby_settings(
  p_room_id uuid,
  p_host_seat_id uuid,
  p_session_secret text,
  p_selected_game_id text,
  p_game_config jsonb,
  p_is_public boolean,
  p_game_max_players integer,
  p_game_supports_bots boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
  v_max_players integer := coalesce(p_game_max_players, 4);
  v_total_seats integer;
begin
  if v_max_players < 2 or v_max_players > 16 then
    raise exception 'Số người tối đa phải từ 2 đến 16';
  end if;

  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'Phòng không tồn tại';
  end if;
  if v_room.host_seat_id <> p_host_seat_id or not public.verify_seat_secret(p_host_seat_id, p_session_secret) then
    raise exception 'Chỉ Chủ phòng mới có quyền thay đổi cài đặt phòng';
  end if;
  if v_room.status <> 'lobby' then
    raise exception 'Chỉ có thể thay đổi cài đặt khi ở phòng chờ';
  end if;

  -- Remove all bots if the newly selected game does not support bots
  if coalesce(p_game_supports_bots, false) = false then
    delete from public.room_seats
    where room_id = p_room_id and is_bot = true;
  end if;

  -- Remove excess bots (highest seat_index first) if seat count exceeds new max_players
  select count(*) into v_total_seats
  from public.room_seats
  where room_id = p_room_id;

  if v_total_seats > v_max_players then
    delete from public.room_seats
    where id in (
      select id
      from public.room_seats
      where room_id = p_room_id and is_bot = true
      order by seat_index desc
      limit (v_total_seats - v_max_players)
    );
  end if;

  select count(*) into v_total_seats
  from public.room_seats
  where room_id = p_room_id;

  if v_total_seats > v_max_players then
    raise exception 'Số người chơi hiện tại vượt quá giới hạn tối đa (%) của trò chơi', v_max_players;
  end if;

  update public.rooms
  set selected_game_id = p_selected_game_id,
      game_config = coalesce(p_game_config, '{}'::jsonb),
      is_public = coalesce(p_is_public, v_room.is_public),
      max_players = v_max_players,
      updated_at = now(),
      last_active_at = now()
  where id = p_room_id
  returning * into v_room;

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'seats', public.get_public_seats_json(p_room_id)
  );
end;
$$;

-- 8) add_bot
create or replace function public.add_bot(
  p_room_id uuid,
  p_host_seat_id uuid,
  p_session_secret text,
  p_difficulty text,
  p_display_name text,
  p_avatar_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
  v_display_name text := trim(coalesce(p_display_name, ''));
  v_avatar_id text := trim(coalesce(p_avatar_id, ''));
  v_seat_count integer;
  v_next_index integer;
  v_bot_id uuid := gen_random_uuid();
  v_seat public.public_room_seats%rowtype;
begin
  if p_difficulty is null or p_difficulty not in ('easy', 'normal') then
    raise exception 'Độ khó Bot chỉ chấp nhận easy hoặc normal';
  end if;
  if char_length(v_display_name) < 1 or char_length(v_display_name) > 24 then
    raise exception 'Tên Bot phải từ 1 đến 24 ký tự';
  end if;
  if char_length(v_avatar_id) = 0 then
    raise exception 'Avatar Bot không hợp lệ';
  end if;

  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'Phòng không tồn tại';
  end if;
  if v_room.host_seat_id <> p_host_seat_id or not public.verify_seat_secret(p_host_seat_id, p_session_secret) then
    raise exception 'Chỉ Chủ phòng mới có quyền thêm Bot';
  end if;
  if v_room.status <> 'lobby' then
    raise exception 'Chỉ có thể thêm Bot khi ở phòng chờ';
  end if;

  select count(*) into v_seat_count
  from public.room_seats
  where room_id = p_room_id;

  if v_seat_count >= v_room.max_players then
    raise exception 'Phòng đã đủ số người tối đa';
  end if;

  select gs.idx into v_next_index
  from generate_series(0, v_room.max_players - 1) as gs(idx)
  where not exists (
    select 1 from public.room_seats s
    where s.room_id = p_room_id and s.seat_index = gs.idx
  )
  order by gs.idx asc
  limit 1;

  if v_next_index is null then
    raise exception 'Không còn ghế trống';
  end if;

  insert into public.room_seats (
    id, room_id, seat_index, session_id, session_secret_hash,
    is_bot, is_temp_replacement, bot_difficulty, display_name, avatar_id, is_ready
  ) values (
    v_bot_id, p_room_id, v_next_index, null, null,
    true, false, p_difficulty, v_display_name, v_avatar_id, true
  );

  update public.rooms
  set updated_at = now(),
      last_active_at = now()
  where id = p_room_id
  returning * into v_room;

  select * into v_seat from public.public_room_seats where id = v_bot_id;

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'seat', to_jsonb(v_seat),
    'seats', public.get_public_seats_json(p_room_id)
  );
end;
$$;

-- 9) remove_bot
create or replace function public.remove_bot(
  p_room_id uuid,
  p_host_seat_id uuid,
  p_session_secret text,
  p_bot_seat_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
begin
  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'Phòng không tồn tại';
  end if;
  if v_room.host_seat_id <> p_host_seat_id or not public.verify_seat_secret(p_host_seat_id, p_session_secret) then
    raise exception 'Chỉ Chủ phòng mới có quyền xóa Bot';
  end if;
  if v_room.status <> 'lobby' then
    raise exception 'Chỉ có thể xóa Bot khi ở phòng chờ';
  end if;

  delete from public.room_seats
  where id = p_bot_seat_id and room_id = p_room_id and is_bot = true;

  if not found then
    raise exception 'Không tìm thấy ghế Bot cần xóa';
  end if;

  update public.rooms
  set updated_at = now(),
      last_active_at = now()
  where id = p_room_id
  returning * into v_room;

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'seats', public.get_public_seats_json(p_room_id)
  );
end;
$$;

-- 10) start_match
create or replace function public.start_match(
  p_room_id uuid,
  p_host_seat_id uuid,
  p_session_secret text,
  p_initial_state jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
  v_seat_count integer;
begin
  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'Phòng không tồn tại';
  end if;
  if v_room.host_seat_id <> p_host_seat_id or not public.verify_seat_secret(p_host_seat_id, p_session_secret) then
    raise exception 'Chỉ Chủ phòng mới có quyền bắt đầu ván chơi';
  end if;
  if v_room.status <> 'lobby' then
    raise exception 'Ván chơi đã bắt đầu trước đó';
  end if;
  if v_room.selected_game_id is null then
    raise exception 'Vui lòng chọn trò chơi trước khi bắt đầu';
  end if;

  select count(*) into v_seat_count
  from public.room_seats
  where room_id = p_room_id;

  if v_seat_count < 2 then
    raise exception 'Cần ít nhất 2 người chơi (hoặc Bot) để bắt đầu';
  end if;

  if exists (
    select 1
    from public.room_seats
    where room_id = p_room_id
      and id <> p_host_seat_id
      and is_ready = false
  ) then
    raise exception 'Vẫn còn người chơi chưa sẵn sàng';
  end if;

  update public.rooms
  set status = 'playing',
      game_state = p_initial_state,
      state_version = 0,
      updated_at = now(),
      last_active_at = now()
  where id = p_room_id
  returning * into v_room;

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'seats', public.get_public_seats_json(p_room_id)
  );
end;
$$;

-- 11) return_to_lobby
create or replace function public.return_to_lobby(
  p_room_id uuid,
  p_host_seat_id uuid,
  p_session_secret text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
begin
  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'Phòng không tồn tại';
  end if;
  if v_room.host_seat_id <> p_host_seat_id or not public.verify_seat_secret(p_host_seat_id, p_session_secret) then
    raise exception 'Chỉ Chủ phòng mới có quyền đưa phòng về sảnh chờ';
  end if;

  -- Remove all temporary replacement bots created during mid-match departures
  delete from public.room_seats
  where room_id = p_room_id
    and is_temp_replacement = true;

  -- Reset ready state for human players
  update public.room_seats
  set is_ready = false
  where room_id = p_room_id
    and is_bot = false;

  update public.rooms
  set status = 'lobby',
      game_state = null,
      state_version = 0,
      updated_at = now(),
      last_active_at = now()
  where id = p_room_id
  returning * into v_room;

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'seats', public.get_public_seats_json(p_room_id)
  );
end;
$$;

-- 12) persist_game_snapshot
create or replace function public.persist_game_snapshot(
  p_room_id uuid,
  p_host_seat_id uuid,
  p_session_secret text,
  p_expected_version integer,
  p_next_state jsonb,
  p_next_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
begin
  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'Phòng không tồn tại';
  end if;
  if v_room.host_seat_id <> p_host_seat_id or not public.verify_seat_secret(p_host_seat_id, p_session_secret) then
    raise exception 'Chỉ Chủ phòng mới có quyền lưu trạng thái ván chơi';
  end if;
  if v_room.status <> 'playing' then
    raise exception 'Phòng không ở trạng thái đang chơi';
  end if;
  if v_room.state_version <> p_expected_version then
    raise exception 'Xung đột phiên bản trạng thái (kỳ vọng %, hiện tại %)', p_expected_version, v_room.state_version;
  end if;
  if p_next_version <= p_expected_version then
    raise exception 'Phiên bản kế tiếp phải lớn hơn phiên bản hiện tại';
  end if;

  update public.rooms
  set game_state = p_next_state,
      state_version = p_next_version,
      updated_at = now(),
      last_active_at = now()
  where id = p_room_id
    and state_version = p_expected_version
  returning * into v_room;

  if not found then
    raise exception 'Không thể lưu trạng thái do xung đột đồng thời';
  end if;

  return jsonb_build_object(
    'room', to_jsonb(v_room)
  );
end;
$$;

-- 13) claim_host
create or replace function public.claim_host(
  p_room_id uuid,
  p_claimant_seat_id uuid,
  p_session_secret text,
  p_expected_old_host_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
  v_current_host_id uuid;
begin
  if not exists (
    select 1
    from public.room_seats
    where id = p_claimant_seat_id
      and room_id = p_room_id
      and is_bot = false
  ) then
    raise exception 'Ghế yêu cầu nhận quyền Chủ phòng không hợp lệ';
  end if;

  if not public.verify_seat_secret(p_claimant_seat_id, p_session_secret) then
    raise exception 'Không thể xác thực quyền nhận Chủ phòng';
  end if;

  update public.rooms
  set host_seat_id = p_claimant_seat_id,
      updated_at = now(),
      last_active_at = now()
  where id = p_room_id
    and host_seat_id = p_expected_old_host_id
  returning * into v_room;

  if not found then
    select host_seat_id into v_current_host_id
    from public.rooms
    where id = p_room_id;

    return jsonb_build_object(
      'claimed', false,
      'host_seat_id', v_current_host_id,
      'room', null
    );
  end if;

  return jsonb_build_object(
    'claimed', true,
    'host_seat_id', v_room.host_seat_id,
    'room', to_jsonb(v_room)
  );
end;
$$;

-- 14) heartbeat_room
create or replace function public.heartbeat_room(
  p_room_id uuid,
  p_host_seat_id uuid,
  p_session_secret text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_last_active_at timestamptz;
begin
  if not public.verify_seat_secret(p_host_seat_id, p_session_secret) then
    raise exception 'Không thể xác thực Chủ phòng';
  end if;

  update public.rooms
  set last_active_at = now(),
      updated_at = now()
  where id = p_room_id
    and host_seat_id = p_host_seat_id
  returning last_active_at into v_last_active_at;

  if not found then
    raise exception 'Chỉ Chủ phòng hiện tại mới có thể gửi heartbeat';
  end if;

  return jsonb_build_object(
    'ok', true,
    'last_active_at', v_last_active_at
  );
end;
$$;

-- 15) list_public_rooms
create or replace function public.list_public_rooms()
returns table (
  id uuid,
  code text,
  name text,
  selected_game_id text,
  seat_count integer,
  max_players integer,
  host_display_name text,
  last_active_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Clean up stale rooms older than 24 hours
  delete from public.rooms
  where public.rooms.last_active_at < now() - interval '24 hours';

  return query
  select
    r.id,
    r.code,
    r.name,
    r.selected_game_id,
    count(s.id)::integer as seat_count,
    r.max_players,
    coalesce(max(case when s.id = r.host_seat_id then s.display_name end), '')::text as host_display_name,
    r.last_active_at
  from public.rooms r
  join public.room_seats s on s.room_id = r.id
  where r.is_public = true
    and r.status = 'lobby'
    and r.last_active_at > now() - interval '15 minutes'
  group by r.id
  having count(s.id) < r.max_players
  order by r.last_active_at desc
  limit 50;
end;
$$;

-- Grant RPC execution to anon and authenticated roles
grant execute on function public.create_room(text, boolean, text, text, text, text) to anon, authenticated;
grant execute on function public.join_room_by_code(text, text, text, text, text) to anon, authenticated;
grant execute on function public.leave_room(uuid, uuid, text, boolean) to anon, authenticated;
grant execute on function public.kick_seat(uuid, uuid, text, uuid) to anon, authenticated;
grant execute on function public.evict_offline_seat(uuid, uuid, text, uuid, boolean) to anon, authenticated;
grant execute on function public.toggle_ready(uuid, uuid, text, boolean) to anon, authenticated;
grant execute on function public.update_lobby_settings(uuid, uuid, text, text, jsonb, boolean, integer, boolean) to anon, authenticated;
grant execute on function public.add_bot(uuid, uuid, text, text, text, text) to anon, authenticated;
grant execute on function public.remove_bot(uuid, uuid, text, uuid) to anon, authenticated;
grant execute on function public.start_match(uuid, uuid, text, jsonb) to anon, authenticated;
grant execute on function public.return_to_lobby(uuid, uuid, text) to anon, authenticated;
grant execute on function public.persist_game_snapshot(uuid, uuid, text, integer, jsonb, integer) to anon, authenticated;
grant execute on function public.claim_host(uuid, uuid, text, uuid) to anon, authenticated;
grant execute on function public.heartbeat_room(uuid, uuid, text) to anon, authenticated;
grant execute on function public.list_public_rooms() to anon, authenticated;
