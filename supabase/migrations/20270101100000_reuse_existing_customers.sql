-- Allow bookings to reuse a previously registered customer.
drop function if exists public.create_booking(
  text, text, text, text, date, text, text, text, text,
  timestamptz, timestamptz, integer, integer, integer
);

create or replace function public.create_booking(
  p_first_name text,
  p_surname text,
  p_phone text,
  p_email text,
  p_birth_date date,
  p_address text,
  p_locality text,
  p_postal_code text,
  p_customer_note text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_duration_minutes integer,
  p_base_price_cents integer,
  p_travel_fee_cents integer,
  p_existing_customer_id uuid default null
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
  if p_existing_customer_id is not null then
    select c.id into new_customer_id
    from public.customers c
    where c.id = p_existing_customer_id
      and lower(trim(c.first_name)) = lower(trim(p_first_name))
      and lower(trim(c.surname)) = lower(trim(p_surname));
    if new_customer_id is null then
      raise exception 'Customer not found' using errcode = '22023';
    end if;
  else
    if length(trim(p_first_name)) not between 1 and 80
      or length(trim(p_surname)) not between 1 and 120
      or length(trim(p_phone)) not between 8 and 24
      or length(trim(p_email)) not between 3 and 254
      or p_email !~* '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$'
      or p_birth_date is null or p_birth_date > current_date
      or length(trim(p_address)) not between 5 and 240
    then
      raise exception 'Invalid customer details' using errcode = '22023';
    end if;
    insert into public.customers(first_name,surname,phone,email,birth_date,address,locality,postal_code)
    values (trim(p_first_name),trim(p_surname),trim(p_phone),lower(trim(p_email)),p_birth_date,trim(p_address),trim(p_locality),p_postal_code)
    returning id into new_customer_id;
  end if;

  if length(trim(p_locality)) not between 2 and 100
    or p_postal_code not in ('03759','03790','03728','03729','03769','03778','03760','03795','03750','03700','03780')
    or p_duration_minutes not in (30,60)
    or p_base_price_cents not in (3000,5000)
    or p_travel_fee_cents not in (0,1000)
    or p_ends_at <= p_starts_at
    or p_ends_at <> p_starts_at + make_interval(mins => p_duration_minutes)
    or length(coalesce(p_customer_note,'')) > 1000
  then
    raise exception 'Invalid booking details' using errcode = '22023';
  end if;

  insert into public.appointments(customer_id,starts_at,ends_at,duration_minutes,base_price_cents,travel_fee_cents,status,customer_note)
  values (new_customer_id,p_starts_at,p_ends_at,p_duration_minutes,p_base_price_cents,p_travel_fee_cents,'pending',nullif(trim(coalesce(p_customer_note,'')),''))
  returning id into new_appointment_id;

  return query select new_appointment_id, p_base_price_cents + p_travel_fee_cents;
end;
$$;

revoke all on function public.create_booking(
  text, text, text, text, date, text, text, text, text,
  timestamptz, timestamptz, integer, integer, integer, uuid
) from public, anon, authenticated;
grant execute on function public.create_booking(
  text, text, text, text, date, text, text, text, text,
  timestamptz, timestamptz, integer, integer, integer, uuid
) to service_role;
