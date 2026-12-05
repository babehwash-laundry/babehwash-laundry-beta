-- Organization invitations table and Row-Level Security for 2-path tenant onboarding.

CREATE TABLE IF NOT EXISTS public.organization_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  token_hash text NOT NULL,
  role public.app_role NOT NULL,
  invited_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS organization_invitations_token_hash_unique
  ON public.organization_invitations (token_hash);
CREATE UNIQUE INDEX IF NOT EXISTS organization_invitations_org_email_pending_unique
  ON public.organization_invitations (organization_id, email)
  WHERE accepted_at IS NULL;
CREATE INDEX IF NOT EXISTS organization_invitations_org_idx
  ON public.organization_invitations (organization_id);
CREATE INDEX IF NOT EXISTS organization_invitations_email_idx
  ON public.organization_invitations (email);

ALTER TABLE public.organization_invitations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'organization_invitations'
      AND policyname = 'organization_invitations_admin_all'
  ) THEN
    CREATE POLICY organization_invitations_admin_all
      ON public.organization_invitations
      FOR ALL TO authenticated
      USING (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]))
      WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'organization_invitations'
      AND policyname = 'organization_invitations_invitee_select'
  ) THEN
    CREATE POLICY organization_invitations_invitee_select
      ON public.organization_invitations
      FOR SELECT TO authenticated
      USING (
        accepted_at IS NULL
        AND (
          lower(email) = lower(NULLIF(btrim(coalesce(auth.jwt() ->> 'email', '')), ''))
          OR EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = auth.uid()
              AND lower(u.email) = lower(organization_invitations.email)
          )
        )
      );
  END IF;
END
$$;
