-- Private, date-based patient progress notes.
-- Only the authenticated practice administrator can read or write these notes.
create table if not exists public.patient_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  note_date date not null default current_date,
  content text not null check (length(trim(content)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists patient_notes_customer_date_idx
  on public.patient_notes (customer_id, note_date desc, created_at desc);

alter table public.patient_notes enable row level security;

drop policy if exists "Admin can manage patient notes" on public.patient_notes;
create policy "Admin can manage patient notes"
  on public.patient_notes
  for all
  to authenticated
  using ((auth.jwt() ->> 'email') = 'fisioterapia@alexandersegui.es')
  with check ((auth.jwt() ->> 'email') = 'fisioterapia@alexandersegui.es');

grant select, insert, update, delete on public.patient_notes to authenticated;
