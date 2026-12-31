-- Alexander Segui Fisioterapia: secure initial schema
create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (length(trim(first_name)) between 1 and 80),
  surname text not null check (length(trim(surname)) between 1 and 120),
  phone text not null check (length(phone) between 8 and 24),
  address text not null check (length(trim(address)) between 5 and 240),
  locality text not null check (length(trim(locality)) between 2 and 100),
  postal_code text not null check (postal_code in
    ('03759','03790','03728','03729','03769','03778','03760','03795','03750','03700','03780')),
  created_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes in (30,60)),
  base_price_cents integer not null check (base_price_cents in (3000,5000)),
  travel_fee_cents integer not null default 0 check (travel_fee_cents in (0,1000)),
  total_price_cents integer generated always as (base_price_cents + travel_fee_cents) stored,
  status text not null default 'pending' check (status in ('pending','confirmed','rejected','cancelled')),
  customer_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at = starts_at + make_interval(mins => duration_minutes))
);

-- Prevent overlapping pending or confirmed appointments, even under concurrent requests.
alter table public.appointments drop constraint if exists appointments_no_overlap;
alter table public.appointments add constraint appointments_no_overlap
  exclude using gist (tstzrange(starts_at, ends_at, '[)') with &&)
  where (status in ('pending','confirmed'));

create table if not exists public.business_settings (
  id boolean primary key default true check (id),
  admin_email text not null default 'fisioterapia@alexandersegui.es',
  price_30_cents integer not null default 3000,
  price_60_cents integer not null default 5000,
  travel_fee_cents integer not null default 1000,
  booking_horizon_days integer not null default 45,
  updated_at timestamptz not null default now()
);
insert into public.business_settings (id) values (true) on conflict (id) do nothing;

alter table public.customers enable row level security;
alter table public.appointments enable row level security;
alter table public.business_settings enable row level security;

-- Admin-only reads and writes. No customer PII is selectable by anonymous visitors.
drop policy if exists "admin manages customers" on public.customers;
create policy "admin manages customers" on public.customers
for all to authenticated
using ((auth.jwt() ->> 'email') = 'fisioterapia@alexandersegui.es')
with check ((auth.jwt() ->> 'email') = 'fisioterapia@alexandersegui.es');

drop policy if exists "admin manages appointments" on public.appointments;
create policy "admin manages appointments" on public.appointments
for all to authenticated
using ((auth.jwt() ->> 'email') = 'fisioterapia@alexandersegui.es')
with check ((auth.jwt() ->> 'email') = 'fisioterapia@alexandersegui.es');

drop policy if exists "admin manages settings" on public.business_settings;
create policy "admin manages settings" on public.business_settings
for all to authenticated
using ((auth.jwt() ->> 'email') = 'fisioterapia@alexandersegui.es')
with check ((auth.jwt() ->> 'email') = 'fisioterapia@alexandersegui.es');

-- Public browser clients receive no SELECT or UPDATE policies.
-- Public booking/customer creation will be added through validated server endpoints,
-- not direct table access, so personal data and booking rules stay server-controlled.
revoke all on public.customers from anon, authenticated;
revoke all on public.appointments from anon, authenticated;
revoke all on public.business_settings from anon, authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.appointments to authenticated;
grant select, update on public.business_settings to authenticated;


-- Atomic public booking: customer and appointment are created in one transaction.
-- Only the server-side service role may execute this function.
create or replace function public.create_booking(
  p_first_name text,
  p_surname text,
  p_phone text,
  p_address text,
  p_locality text,
  p_postal_code text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_duration_minutes integer,
  p_base_price_cents integer,
  p_travel_fee_cents integer
)
returns table (appointment_id uuid, total_price_cents integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  new_customer_id uuid;
  new_appointment_id uuid;
begin
  if length(trim(p_first_name)) not between 1 and 80
    or length(trim(p_surname)) not between 1 and 120
    or length(trim(p_phone)) not between 8 and 24
    or length(trim(p_address)) not between 5 and 240
    or length(trim(p_locality)) not between 2 and 100
    or p_postal_code not in ('03759','03790','03728','03729','03769','03778','03760','03795','03750','03700','03780')
    or p_duration_minutes not in (30,60)
    or p_base_price_cents not in (3000,5000)
    or p_travel_fee_cents not in (0,1000)
    or p_ends_at <= p_starts_at
    or p_ends_at <> p_starts_at + make_interval(mins => p_duration_minutes)
  then
    raise exception 'Invalid booking details' using errcode = '22023';
  end if;

  insert into public.customers(first_name,surname,phone,address,locality,postal_code)
  values (trim(p_first_name),trim(p_surname),trim(p_phone),trim(p_address),trim(p_locality),p_postal_code)
  returning id into new_customer_id;

  insert into public.appointments(customer_id,starts_at,ends_at,duration_minutes,base_price_cents,travel_fee_cents,status)
  values (new_customer_id,p_starts_at,p_ends_at,p_duration_minutes,p_base_price_cents,p_travel_fee_cents,'pending')
  returning id into new_appointment_id;

  return query select new_appointment_id, p_base_price_cents + p_travel_fee_cents;
end;
$$;

revoke all on function public.create_booking(text,text,text,text,text,text,timestamptz,timestamptz,integer,integer,integer) from public, anon, authenticated;
grant execute on function public.create_booking(text,text,text,text,text,text,timestamptz,timestamptz,integer,integer,integer) to service_role;
