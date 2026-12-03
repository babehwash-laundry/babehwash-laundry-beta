-- Extend app_role with operational laundry roles.
-- Must be a separate committed migration before policies reference the new labels.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'app_role' AND e.enumlabel = 'cashier'
  ) THEN
    ALTER TYPE public.app_role ADD VALUE 'cashier';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'app_role' AND e.enumlabel = 'workshop'
  ) THEN
    ALTER TYPE public.app_role ADD VALUE 'workshop';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'app_role' AND e.enumlabel = 'courier'
  ) THEN
    ALTER TYPE public.app_role ADD VALUE 'courier';
  END IF;
END
$$;
