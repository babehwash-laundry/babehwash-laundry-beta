-- Add nullable setup_state jsonb column to track post-onboarding workspace seeding.
-- Existing organizations keep setup_state = NULL (needsSetup: false, never backfilled).

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS setup_state jsonb;
