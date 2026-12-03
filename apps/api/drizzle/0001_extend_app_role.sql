-- Extend app_role with operational laundry roles.
-- Must be committed before later migrations reference the new labels.
-- Idempotent ADD VALUE IF NOT EXISTS is safe for retries and already-migrated DBs.
-- A commit barrier lives at the start of 0002 (drizzle-kit wraps pending files
-- in one transaction; Postgres cannot use new enum labels until commit).

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'cashier';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'workshop';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'courier';
