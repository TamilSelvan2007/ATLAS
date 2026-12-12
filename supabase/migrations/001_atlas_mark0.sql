
-- ATLAS Mark 0: per-user workspace sync + owner-controlled Wish Constellation.
create extension if not exists pgcrypto;

create table if not exists public.atlas_user_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.atlas_user_data enable row level security;
create policy "Users manage only their own ATLAS data" on public.atlas_user_data
 for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.atlas_constellations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]{6,16}$'),
  title text not null default 'My Wish Constellation',
  created_at timestamptz not null default now(),
  unique(owner_id)
);
alter table public.atlas_constellations enable row level security;
create policy "Owners can read their constellation" on public.atlas_constellations
 for select using (auth.uid() = owner_id);
create policy "Owners can create their constellation" on public.atlas_constellations
 for insert with check (auth.uid() = owner_id);
create policy "Owners can update their constellation" on public.atlas_constellations
 for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create table if not exists public.atlas_wish_messages (
  id uuid primary key default gen_random_uuid(),
  constellation_id uuid not null references public.atlas_constellations(id) on delete cascade,
  sender_name text not null default '' check (char_length(sender_name) <= 50),
  body text not null check (char_length(body) between 1 and 1200),
  is_anonymous boolean not null default false,
  status text not null default 'pending' check (status in ('pending','revealed')),
  created_at timestamptz not null default now()
);
create index if not exists atlas_wish_messages_constellation_idx on public.atlas_wish_messages(constellation_id,created_at desc);
alter table public.atlas_wish_messages enable row level security;
create policy "Owners read their constellation messages" on public.atlas_wish_messages
 for select using (exists(select 1 from public.atlas_constellations c where c.id=constellation_id and c.owner_id=auth.uid()));
create policy "Owners reveal or remove their messages" on public.atlas_wish_messages
 for update using (exists(select 1 from public.atlas_constellations c where c.id=constellation_id and c.owner_id=auth.uid()))
 with check (exists(select 1 from public.atlas_constellations c where c.id=constellation_id and c.owner_id=auth.uid()));
create policy "Owners delete their messages" on public.atlas_wish_messages
 for delete using (exists(select 1 from public.atlas_constellations c where c.id=constellation_id and c.owner_id=auth.uid()));
-- No public INSERT or public SELECT policy. All guest submissions go through the Edge Function.
