-- Consolidated idempotent baseline schema for multi-tenant organizations,
-- users (random preset avatar + email prefix default full_name), RBAC memberships,
-- append-only audit logs, and Row-Level Security.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM ('owner', 'admin', 'viewer');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'audit_action') THEN
    CREATE TYPE public.audit_action AS ENUM ('create', 'update', 'delete');
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  currency text NOT NULL DEFAULT 'IDR',
  currency_scale smallint NOT NULL DEFAULT 0,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organizations_currency_code CHECK (char_length(currency) = 3),
  CONSTRAINT organizations_currency_scale CHECK (currency_scale >= 0 AND currency_scale <= 4)
);

CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  full_name text,
  avatar_preset text NOT NULL DEFAULT 'preset-01',
  avatar_object_key text,
  active_organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_avatar_preset_valid CHECK (
    avatar_preset IN (
      'preset-01', 'preset-02', 'preset-03', 'preset-04', 'preset-05',
      'preset-06', 'preset-07', 'preset-08', 'preset-09', 'preset-10',
      'preset-11', 'preset-12', 'preset-13', 'preset-14', 'preset-15'
    )
  )
);

CREATE TABLE IF NOT EXISTS public.memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS memberships_org_user_unique
  ON public.memberships (organization_id, user_id);
CREATE INDEX IF NOT EXISTS memberships_user_idx
  ON public.memberships (user_id);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  actor_email text,
  actor_full_name text,
  action public.audit_action NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  before_data jsonb,
  after_data jsonb,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_logs_org_created_idx
  ON public.audit_logs (organization_id, created_at);
CREATE INDEX IF NOT EXISTS audit_logs_org_entity_idx
  ON public.audit_logs (organization_id, entity_type, entity_id);
CREATE INDEX IF NOT EXISTS audit_logs_actor_idx
  ON public.audit_logs (actor_user_id, created_at);

CREATE OR REPLACE FUNCTION public.is_org_member(org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    WHERE m.organization_id = org_id
      AND m.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(org_id uuid, allowed_roles public.app_role[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    WHERE m.organization_id = org_id
      AND m.user_id = auth.uid()
      AND m.role = ANY(allowed_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  random_preset text;
  resolved_full_name text;
BEGIN
  random_preset := 'preset-' || lpad((floor(random() * 15) + 1)::int::text, 2, '0');
  resolved_full_name := NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), '');
  IF resolved_full_name IS NULL THEN
    resolved_full_name := LEFT(BTRIM(split_part(COALESCE(NEW.email, ''), '@', 1)), 120);
  END IF;

  INSERT INTO public.users (id, email, full_name, avatar_preset)
  VALUES (NEW.id, COALESCE(NEW.email, ''), NULLIF(resolved_full_name, ''), random_preset)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'organizations_set_updated_at') THEN
    CREATE TRIGGER organizations_set_updated_at
      BEFORE UPDATE ON public.organizations
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'users_set_updated_at') THEN
    CREATE TRIGGER users_set_updated_at
      BEFORE UPDATE ON public.users
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF to_regclass('auth.users') IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'on_auth_user_created') THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
  END IF;
END
$$;

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'organizations' AND policyname = 'organizations_member_select'
  ) THEN
    CREATE POLICY organizations_member_select ON public.organizations
      FOR SELECT TO authenticated
      USING (public.is_org_member(id));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'users' AND policyname = 'users_self_select'
  ) THEN
    CREATE POLICY users_self_select ON public.users
      FOR SELECT TO authenticated
      USING (id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'users' AND policyname = 'users_self_update'
  ) THEN
    CREATE POLICY users_self_update ON public.users
      FOR UPDATE TO authenticated
      USING (id = auth.uid())
      WITH CHECK (id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'memberships' AND policyname = 'memberships_member_select'
  ) THEN
    CREATE POLICY memberships_member_select ON public.memberships
      FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'memberships' AND policyname = 'memberships_owner_write'
  ) THEN
    CREATE POLICY memberships_owner_write ON public.memberships
      FOR ALL TO authenticated
      USING (public.has_org_role(organization_id, ARRAY['owner']::public.app_role[]))
      WITH CHECK (public.has_org_role(organization_id, ARRAY['owner']::public.app_role[]));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'audit_logs' AND policyname = 'audit_logs_owner_select'
  ) THEN
    CREATE POLICY audit_logs_owner_select ON public.audit_logs
      FOR SELECT TO authenticated
      USING (
        organization_id IS NOT NULL
        AND public.has_org_role(organization_id, ARRAY['owner']::public.app_role[])
      );
  END IF;
END
$$;
