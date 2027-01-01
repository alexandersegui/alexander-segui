alter table public.appointments
  add column if not exists attended boolean null;

comment on column public.appointments.attended is
  'Attendance outcome: true attended, false did not attend, null not yet recorded.';
