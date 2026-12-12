
-- ATLAS: Secure, one-time constellation ownership transfer.
-- Migration 003

-- 1. Tighten birthday unlock checks:
-- An authenticated user can only check unlock status for their own constellation.
create or replace function public.atlas_birthday_unlocked(
  p_constellation_id uuid,
  p_year integer
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.atlas_constellations c
    where c.id = p_constellation_id
      and c.owner_id = auth.uid()
      and c.birthday_month is not null
      and c.birthday_day is not null
      and p_year between 2000 and 2200
      and (
        timezone(c.birthday_timezone, now())::date >=
        make_date(
          p_year,
          c.birthday_month,
          case
            when c.birthday_month = 2
              and c.birthday_day = 29
              and not (
                p_year % 4 = 0
                and (p_year % 100 <> 0 or p_year % 400 = 0)
              )
            then 28
            else c.birthday_day
          end
        )
      )
  );
$$;

revoke all on function public.atlas_birthday_unlocked(uuid, integer)
  from public, anon;
grant execute on function public.atlas_birthday_unlocked(uuid, integer)
  to authenticated;


-- 2. Store ownership invitations.
-- Only the trusted Edge Function (service_role) can access this table.
create table if not exists public.atlas_ownership_invitations (
  id uuid primary key default gen_random_uuid(),

  constellation_id uuid not null
    references public.atlas_constellations(id) on delete cascade,

  inviter_id uuid not null
    references auth.users(id) on delete cascade,

  recipient_email text not null
    check (
      recipient_email = lower(btrim(recipient_email))
      and length(recipient_email) between 5 and 254
    ),

  token_hash text not null unique
    check (token_hash ~ '^[a-f0-9]{64}$'),

  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'revoked', 'expired')),

  expires_at timestamptz not null
    default (now() + interval '7 days'),

  created_at timestamptz not null default now(),

  accepted_at timestamptz,

  accepted_by uuid
    references auth.users(id) on delete set null
);

create index if not exists atlas_ownership_inviter_idx
  on public.atlas_ownership_invitations(inviter_id);

create index if not exists atlas_ownership_expiry_idx
  on public.atlas_ownership_invitations(expires_at)
  where status = 'pending';

create unique index if not exists atlas_one_pending_invite_per_recipient
  on public.atlas_ownership_invitations(constellation_id, recipient_email)
  where status = 'pending';

alter table public.atlas_ownership_invitations enable row level security;

revoke all on table public.atlas_ownership_invitations
  from public, anon, authenticated;

grant all on table public.atlas_ownership_invitations
  to service_role;


-- 3. Atomically complete an ownership transfer.
-- This function is callable only by the trusted service_role Edge Function.
create or replace function public.atlas_complete_ownership_transfer(
  p_invitation_id uuid,
  p_actor_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_invite public.atlas_ownership_invitations%rowtype;
  v_constellation public.atlas_constellations%rowtype;
  v_recipient_email text;
  v_email_confirmed_at timestamptz;
begin
  -- Lock the invitation so it cannot be accepted twice concurrently.
  select *
    into v_invite
    from public.atlas_ownership_invitations
    where id = p_invitation_id
    for update;

  if not found then
    raise exception 'Invitation not found.';
  end if;

  if v_invite.status <> 'pending' then
    raise exception 'This invitation is no longer available.';
  end if;

  if v_invite.expires_at <= now() then
    update public.atlas_ownership_invitations
      set status = 'expired'
      where id = p_invitation_id;

    raise exception 'This invitation has expired.';
  end if;

  -- Independently verify the recipient's real Supabase account.
  select lower(btrim(email)), email_confirmed_at
    into v_recipient_email, v_email_confirmed_at
    from auth.users
    where id = p_actor_user_id;

  if not found or v_email_confirmed_at is null then
    raise exception 'A confirmed ATLAS account is required.';
  end if;

  if v_recipient_email is distinct from v_invite.recipient_email then
    raise exception 'This invitation belongs to a different email address.';
  end if;

  -- Lock the constellation and ensure the original owner still owns it.
  select *
    into v_constellation
    from public.atlas_constellations
    where id = v_invite.constellation_id
    for update;

  if not found or v_constellation.owner_id <> v_invite.inviter_id then
    raise exception 'The original owner no longer controls this constellation.';
  end if;

  if p_actor_user_id = v_invite.inviter_id then
    raise exception 'The current owner cannot accept their own invitation.';
  end if;

  -- Migration 001 allows one constellation per account.
  -- Never overwrite or remove a constellation already owned by the recipient.
  if exists (
    select 1
    from public.atlas_constellations
    where owner_id = p_actor_user_id
      and id <> v_invite.constellation_id
  ) then
    raise exception 'The recipient account already owns an ATLAS constellation.';
  end if;

  -- Change only owner_id. The constellation ID, slug, birthday settings,
  -- and all associated wish messages remain unchanged.
  update public.atlas_constellations
    set owner_id = p_actor_user_id
    where id = v_invite.constellation_id;

  update public.atlas_ownership_invitations
    set status = 'accepted',
        accepted_at = now(),
        accepted_by = p_actor_user_id
    where id = p_invitation_id;

end;
$$;

revoke all on function public.atlas_complete_ownership_transfer(uuid, uuid)
  from public, anon, authenticated;

grant execute on function public.atlas_complete_ownership_transfer(uuid, uuid)
  to service_role;
