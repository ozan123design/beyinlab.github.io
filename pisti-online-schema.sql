-- PlayTroop Pişti online rooms — run once in Supabase SQL Editor.
create extension if not exists pgcrypto;
create table if not exists public.pisti_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  host_id uuid not null references auth.users(id) on delete cascade,
  guest_id uuid references auth.users(id) on delete set null,
  status text not null default 'waiting' check (status in ('waiting','playing','finished','cancelled')),
  seed bigint not null,
  moves jsonb not null default '[]'::jsonb,
  current_turn uuid,
  turn_deadline timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.pisti_rooms add column if not exists round_no integer not null default 1;
create index if not exists pisti_rooms_waiting_idx on public.pisti_rooms(status, created_at);
alter table public.pisti_rooms enable row level security;

-- Supabase API rol izinleri: RLS politikaları satırları ayrıca sınırlar.
grant select, insert on table public.pisti_rooms to authenticated;
drop policy if exists "Pişti players can read their rooms" on public.pisti_rooms;
create policy "Pişti players can read their rooms" on public.pisti_rooms for select to authenticated
using (status = 'waiting' or auth.uid() = host_id or auth.uid() = guest_id);
drop policy if exists "Players can create own Pişti room" on public.pisti_rooms;
create policy "Players can create own Pişti room" on public.pisti_rooms for insert to authenticated
with check (auth.uid() = host_id);
drop policy if exists "Players can update their Pişti room" on public.pisti_rooms;
create policy "Players can update their Pişti room" on public.pisti_rooms for update to authenticated
using (auth.uid() = host_id or auth.uid() = guest_id)
with check (auth.uid() = host_id or auth.uid() = guest_id);
alter table public.pisti_rooms replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.pisti_rooms;
exception when duplicate_object then null;
when undefined_object then null;
end $$;

-- Room membership and turn checks are performed in RPCs, not trusted to browser UI.
create or replace function public.pisti_join_room(p_code text)
returns public.pisti_rooms
language plpgsql security definer set search_path = public
as $$
declare r public.pisti_rooms;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into r from public.pisti_rooms where room_code = upper(trim(p_code)) for update;
  if not found or r.status <> 'waiting' or r.guest_id is not null then raise exception 'Oda bulunamadı veya dolu.'; end if;
  if r.host_id = auth.uid() then raise exception 'Kendi odana katılamazsın.'; end if;
  update public.pisti_rooms set guest_id=auth.uid(), status='playing',
    current_turn=host_id, turn_deadline=now()+interval '25 seconds', updated_at=now()
  where id=r.id returning * into r;
  return r;
end $$;


-- Same 32-bit xorshift/Fisher-Yates shuffle as pisti-rules.js.
create or replace function public.pisti_seeded_deck(p_seed bigint)
returns integer[] language plpgsql immutable as $$
declare d integer[]; x bigint; i integer; j integer; tmp integer;
begin
  select array_agg(n order by n) into d from generate_series(0,51) as n;
  x := p_seed & 4294967295;
  for i in reverse 52..2 loop
    x := (x # ((x << 13) & 4294967295)) & 4294967295;
    x := (x # (x >> 17)) & 4294967295;
    x := (x # ((x << 5) & 4294967295)) & 4294967295;
    j := floor((x::numeric / 4294967296) * i)::integer + 1;
    tmp := d[i]; d[i] := d[j]; d[j] := tmp;
  end loop;
  return d;
end $$;

create or replace function public.pisti_submit_move(p_room_id uuid, p_card_id integer, p_move_no integer)
returns public.pisti_rooms
language plpgsql security definer set search_path = public
as $$
declare r public.pisti_rooms; expected uuid; d integer[]; human_hand integer[]; cpu_hand integer[]; mv jsonb; processed integer := 0; batch_start integer;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into r from public.pisti_rooms where id=p_room_id for update;
  if not found or r.status <> 'playing' then raise exception 'Oyun odası aktif değil.'; end if;
  if auth.uid() not in (r.host_id,r.guest_id) then raise exception 'Bu odada oyuncu değilsin.'; end if;
  if auth.uid() <> r.current_turn then raise exception 'Sıra sende değil.'; end if;
  if p_card_id < 0 or p_card_id > 51 then raise exception 'Geçersiz kart kimliği.'; end if;
  if p_move_no < 1 then raise exception 'Geçersiz hamle numarası.'; end if;
  if p_move_no <> jsonb_array_length(r.moves)+1 then raise exception 'Hamle sırası uyuşmuyor.'; end if;
  d := public.pisti_seeded_deck(r.seed);
  human_hand := d[5:8]; cpu_hand := d[9:12];
  for mv in select value from jsonb_array_elements(r.moves) loop
    processed := processed + 1;
    if (mv->>'player')::uuid = r.host_id then
      human_hand := array_remove(human_hand, (mv->>'card_id')::integer);
    else
      cpu_hand := array_remove(cpu_hand, (mv->>'card_id')::integer);
    end if;
    if processed % 8 = 0 and processed < 48 then
      batch_start := 13 + ((processed / 8) - 1) * 8;
      human_hand := human_hand || d[batch_start:batch_start+3];
      cpu_hand := cpu_hand || d[batch_start+4:batch_start+7];
    end if;
  end loop;
  if auth.uid() = r.host_id and not (p_card_id = any(human_hand)) then raise exception 'Bu kart senin elinde değil.'; end if;
  if auth.uid() = r.guest_id and not (p_card_id = any(cpu_hand)) then raise exception 'Bu kart senin elinde değil.'; end if;
  expected := case when auth.uid()=r.host_id then r.guest_id else r.host_id end;
  update public.pisti_rooms set moves=moves||jsonb_build_array(jsonb_build_object(
    'n',p_move_no,'player',auth.uid(),'card_id',p_card_id,'timeout',coalesce(r.turn_deadline < now(),false),'at',now())),
    current_turn=expected, turn_deadline=now()+interval '25 seconds', updated_at=now()
  where id=p_room_id returning * into r;
  return r;
end $$;
create or replace function public.pisti_start_next_round(p_room_id uuid, p_seed bigint, p_expected_round integer)
returns public.pisti_rooms
language plpgsql security definer set search_path = public
as $pisti_round$
declare r public.pisti_rooms;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into r from public.pisti_rooms where id=p_room_id for update;
  if not found or r.status <> 'playing' then raise exception 'Oyun odası aktif değil.'; end if;
  if auth.uid() not in (r.host_id,r.guest_id) then raise exception 'Bu odada oyuncu değilsin.'; end if;
  -- İki oyuncu aynı anda "sonraki el"e basarsa ikinci istek mevcut yeni eli döndürür.
  if r.round_no > p_expected_round then return r; end if;
  if r.round_no <> p_expected_round or jsonb_array_length(r.moves) < 48 then
    raise exception 'Bu el henüz tamamlanmadı.';
  end if;
  update public.pisti_rooms
    set moves='[]'::jsonb, seed=p_seed, round_no=round_no+1,
        current_turn=host_id, turn_deadline=now()+interval '25 seconds', updated_at=now()
    where id=p_room_id returning * into r;
  return r;
end $pisti_round$;

grant execute on function public.pisti_join_room(text) to authenticated;
grant execute on function public.pisti_submit_move(uuid,integer,integer) to authenticated;
grant execute on function public.pisti_start_next_round(uuid,bigint,integer) to authenticated;

-- Prevent direct browser edits; room mutations go through checked RPCs.
revoke update on public.pisti_rooms from authenticated;

create or replace function public.pisti_timeout_move(p_room_id uuid)
returns public.pisti_rooms language plpgsql security definer set search_path = public as $$
declare r public.pisti_rooms; d integer[]; human_hand integer[]; cpu_hand integer[]; mv jsonb; processed integer := 0; batch_start integer; forced_card integer; expired_player uuid; next_player uuid;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into r from public.pisti_rooms where id=p_room_id for update;
  if not found or r.status <> 'playing' then raise exception 'Oyun odası aktif değil.'; end if;
  if auth.uid() not in (r.host_id,r.guest_id) then raise exception 'Bu odada oyuncu değilsin.'; end if;
  if r.turn_deadline is null or r.turn_deadline > now() then raise exception 'Hamle süresi henüz dolmadı.'; end if;
  expired_player := r.current_turn;
  d := public.pisti_seeded_deck(r.seed); human_hand := d[5:8]; cpu_hand := d[9:12];
  for mv in select value from jsonb_array_elements(r.moves) loop
    processed := processed + 1;
    if (mv->>'player')::uuid = r.host_id then human_hand := array_remove(human_hand,(mv->>'card_id')::integer);
    else cpu_hand := array_remove(cpu_hand,(mv->>'card_id')::integer); end if;
    if processed % 8 = 0 and processed < 48 then
      batch_start := 13 + ((processed / 8) - 1) * 8;
      human_hand := human_hand || d[batch_start:batch_start+3]; cpu_hand := cpu_hand || d[batch_start+4:batch_start+7];
    end if;
  end loop;
  if expired_player = r.host_id then forced_card := human_hand[1]; else forced_card := cpu_hand[1]; end if;
  if forced_card is null then raise exception 'Otomatik hamle için elde kart bulunamadı.'; end if;
  next_player := case when expired_player=r.host_id then r.guest_id else r.host_id end;
  update public.pisti_rooms set moves=moves||jsonb_build_array(jsonb_build_object('n',jsonb_array_length(moves)+1,'player',expired_player,'card_id',forced_card,'timeout',true,'at',now())),current_turn=next_player,turn_deadline=now()+interval '25 seconds',updated_at=now()
  where id=p_room_id returning * into r;
  return r;
end $$;
grant execute on function public.pisti_timeout_move(uuid) to authenticated;
grant execute on function public.pisti_start_next_round(uuid,bigint,integer) to authenticated;

-- RPCs are for signed-in players only; helper shuffle stays private to the definer functions.
revoke all on function public.pisti_seeded_deck(bigint) from public;
revoke all on function public.pisti_join_room(text) from public;
revoke all on function public.pisti_submit_move(uuid,integer,integer) from public;
revoke all on function public.pisti_start_next_round(uuid,bigint,integer) from public;
revoke all on function public.pisti_timeout_move(uuid) from public;
grant execute on function public.pisti_join_room(text) to authenticated;
grant execute on function public.pisti_submit_move(uuid,integer,integer) to authenticated;
grant execute on function public.pisti_timeout_move(uuid) to authenticated;
