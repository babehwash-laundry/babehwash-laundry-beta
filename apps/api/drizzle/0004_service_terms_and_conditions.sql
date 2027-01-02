-- Add optional terms_and_conditions to services and snapshot column on order_lines.

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS terms_and_conditions text;

ALTER TABLE public.order_lines
  ADD COLUMN IF NOT EXISTS terms_and_conditions text;
