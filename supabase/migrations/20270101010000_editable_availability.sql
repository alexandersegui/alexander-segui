-- Editable availability: weekly defaults, date-specific overrides and blocked intervals.
alter table public.business_settings
  add column if not exists weekly_schedule jsonb not null default
  '{"1":[["540","840"],["960","1200"]],"2":[["540","840"],["960","1200"]],"3":[["540","840"],["960","1200"]],"4":[["540","840"],["960","1200"]],"5":[["540","840"]],"6":[],"0":[]}'::jsonb,
  add column if not exists min_notice_minutes integer not null default 120 check (min_notice_minutes between 0 and 10080),
  add column if not exists slot_step_minutes integer not null default 30 check (slot_step_minutes in (15,30,60)),
  add column if not exists buffer_minutes integer not null default 15 check (buffer_minutes between 0 and 120);

create table if not exists public.availability_overrides (
  id uuid primary key default gen_random_uuid(),
  service_date date not null unique,
  is_closed boolean not null default false,
  intervals jsonb not null default '[]'::jsonb,
  note text,
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(intervals) = 'array')
);
create table if not exists public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text not null default 'No disponible',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
alter table public.availability_overrides enable row level security;
alter table public.availability_blocks enable row level security;
drop policy if exists "admin manages availability overrides" on public.availability_overrides;
create policy "admin manages availability overrides" on public.availability_overrides
 for all to authenticated using ((auth.jwt()->>'email')='fisioterapia@alexandersegui.es')
 with check ((auth.jwt()->>'email')='fisioterapia@alexandersegui.es');
drop policy if exists "admin manages availability blocks" on public.availability_blocks;
create policy "admin manages availability blocks" on public.availability_blocks
 for all to authenticated using ((auth.jwt()->>'email')='fisioterapia@alexandersegui.es')
 with check ((auth.jwt()->>'email')='fisioterapia@alexandersegui.es');
grant select, insert, update, delete on public.availability_overrides, public.availability_blocks to authenticated;
