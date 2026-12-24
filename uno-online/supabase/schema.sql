-- Run this once in Supabase SQL Editor for the PlayTroop UNO server.
create table if not exists public.uno_server_state (
  id text primary key,
  state jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.uno_server_state enable row level security;

-- No anon/authenticated policies are created. The Node server accesses this
-- table only with the Supabase service-role key stored as a Render secret.
