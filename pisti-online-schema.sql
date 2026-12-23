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
create index if not exists pisti_rooms_waiting_idx on public.pisti_rooms(status, created_at);
alter table public.pisti_rooms enable row level security;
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

create or replace function public.pisti_submit_move(p_room_id uuid, p_card_id integer, p_move_no integer)
returns public.pisti_rooms
language plpgsql security definer set search_path = public
as $$
declare r public.pisti_rooms; expected uuid;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into r from public.pisti_rooms where id=p_room_id for update;
  if not found or r.status <> 'playing' then raise exception 'Oyun odası aktif değil.'; end if;
  if auth.uid() not in (r.host_id,r.guest_id) then raise exception 'Bu odada oyuncu değilsin.'; end if;
  if auth.uid() <> r.current_turn then raise exception 'Sıra sende değil.'; end if;
  if p_card_id < 0 or p_card_id > 51 then raise exception 'Geçersiz kart kimliği.'; end if;
  if p_move_no < 1 then raise exception 'Geçersiz hamle numarası.'; end if;
  if p_move_no <> jsonb_array_length(r.moves)+1 then raise exception 'Hamle sırası uyuşmuyor.'; end if;
  expected := case when auth.uid()=r.host_id then r.guest_id else r.host_id end;
  update public.pisti_rooms set moves=moves||jsonb_build_array(jsonb_build_object(
    'n',p_move_no,'player',auth.uid(),'card_id',p_card_id,'timeout',coalesce(r.turn_deadline < now(),false),'at',now())),
    current_turn=expected, turn_deadline=now()+interval '25 seconds', updated_at=now()
  where id=p_room_id returning * into r;
  return r;
end $$;
grant execute on function public.pisti_join_room(text) to authenticated;
grant execute on function public.pisti_submit_move(uuid,integer,integer) to authenticated;

-- Prevent direct browser edits; room mutations go through checked RPCs.
revoke update on public.pisti_rooms from authenticated;
