-- Reserve a 30-minute gap before and after each appointment.
alter table public.business_settings
  alter column buffer_minutes set default 30;

update public.business_settings
set buffer_minutes = 30,
    updated_at = now()
where id = true;
