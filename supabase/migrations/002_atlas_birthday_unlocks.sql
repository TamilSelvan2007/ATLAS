-- ATLAS Wish Constellation: annual, permanent birthday collection unlocks.
alter table public.atlas_constellations
  add column if not exists birthday_month integer,
  add column if not exists birthday_day integer,
  add column if not exists birthday_timezone text not null default 'Asia/Kolkata';

alter table public.atlas_wish_messages
  add column if not exists birthday_year integer;

-- Existing messages are assigned to the current year; change this assignment if migrating
-- a real constellation whose older messages belong to a different birthday collection.
update public.atlas_wish_messages set birthday_year=extract(year from now())::integer where birthday_year is null;
alter table public.atlas_wish_messages alter column birthday_year set not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='atlas_wish_birthday_year_check' and conrelid='public.atlas_wish_messages'::regclass) then
    alter table public.atlas_wish_messages add constraint atlas_wish_birthday_year_check check (birthday_year between 2000 and 2200);
  end if;
  if not exists (select 1 from pg_constraint where conname='atlas_birthday_date_check' and conrelid='public.atlas_constellations'::regclass) then
    alter table public.atlas_constellations add constraint atlas_birthday_date_check check (
      (birthday_month is null and birthday_day is null) or
      (birthday_month is not null and birthday_day is not null and birthday_month between 1 and 12 and birthday_day between 1 and 31 and
       (birthday_month in (1,3,5,7,8,10,12) and birthday_day<=31 or
        birthday_month in (4,6,9,11) and birthday_day<=30 or
        birthday_month=2 and birthday_day<=29))
    );
  end if;
end $$;

create or replace function public.atlas_birthday_unlocked(p_constellation_id uuid,p_year integer)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(
    select 1 from public.atlas_constellations c
    where c.id=p_constellation_id and c.birthday_month is not null and c.birthday_day is not null
      and p_year between 2000 and 2200
      and (timezone(c.birthday_timezone,now())::date >=
        make_date(p_year,c.birthday_month,
          case when c.birthday_month=2 and c.birthday_day=29 and not
            (p_year%4=0 and (p_year%100<>0 or p_year%400=0)) then 28
          else c.birthday_day end))
  );
$$;
revoke all on function public.atlas_birthday_unlocked(uuid,integer) from public;
grant execute on function public.atlas_birthday_unlocked(uuid,integer) to authenticated;

-- Remove the broad owner policies from migration 001 and replace them with date-gated rules.
drop policy if exists "Owners read their constellation messages" on public.atlas_wish_messages;
drop policy if exists "Owners reveal or remove their messages" on public.atlas_wish_messages;
create policy "Owners read only unlocked birthday collections" on public.atlas_wish_messages
 for select using (
  exists(select 1 from public.atlas_constellations c where c.id=constellation_id and c.owner_id=auth.uid())
  and public.atlas_birthday_unlocked(constellation_id,birthday_year)
 );
create policy "Owners update only unlocked birthday messages" on public.atlas_wish_messages
 for update using (
  exists(select 1 from public.atlas_constellations c where c.id=constellation_id and c.owner_id=auth.uid())
  and public.atlas_birthday_unlocked(constellation_id,birthday_year)
 ) with check (
  exists(select 1 from public.atlas_constellations c where c.id=constellation_id and c.owner_id=auth.uid())
  and public.atlas_birthday_unlocked(constellation_id,birthday_year)
 );
-- Existing owner delete policy remains; it does not grant read access to future messages.

create or replace function public.atlas_validate_birthday_timezone()
returns trigger language plpgsql set search_path=public as $$
begin
  if not exists(select 1 from pg_timezone_names where name=new.birthday_timezone) then
    raise exception 'Invalid IANA timezone: %', new.birthday_timezone;
  end if;
  return new;
end;
$$;
drop trigger if exists atlas_validate_birthday_timezone_trigger on public.atlas_constellations;
create trigger atlas_validate_birthday_timezone_trigger
before insert or update of birthday_timezone on public.atlas_constellations
for each row execute function public.atlas_validate_birthday_timezone();
