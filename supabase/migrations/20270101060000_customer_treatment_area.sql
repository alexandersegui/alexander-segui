-- Add the treatment area field used by the admin customer records.
ALTER TABLE public.customers
ADD COLUMN IF NOT EXISTS treatment_area text;
