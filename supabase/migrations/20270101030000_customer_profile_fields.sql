-- Add extended client profile fields.
-- Run once in the Supabase SQL Editor.
alter table public.customers
  add column if not exists email text,
  add column if not exists birth_date date,
  add column if not exists treatment_area text;

comment on column public.customers.treatment_area is
  'Free-text treatment area or areas, entered by the physiotherapist or the client.';
