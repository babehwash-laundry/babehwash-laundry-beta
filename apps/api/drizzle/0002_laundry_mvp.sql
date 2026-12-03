-- Babehwash Laundry MVP domain schema: outlets, master data, orders,
-- production, deliveries, inventory ledger, notifications, and RLS.
-- Prerequisite: 0001_extend_app_role.sql must already be applied/committed.
--
-- drizzle-kit migrate runs pending files in one transaction. Postgres forbids
-- using enum labels added earlier in that same transaction, so force a commit
-- barrier before RLS policies reference cashier/workshop/courier.
COMMIT;
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
    CREATE TYPE public.order_status AS ENUM (
      'draft', 'received', 'in_production', 'ready', 'out_for_delivery',
      'completed', 'void_pending', 'voided'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_timing') THEN
    CREATE TYPE public.payment_timing AS ENUM ('pay_now', 'down_payment', 'pay_later');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
    CREATE TYPE public.payment_status AS ENUM ('unpaid', 'partial', 'paid', 'refunded');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'pricing_unit') THEN
    CREATE TYPE public.pricing_unit AS ENUM ('kg', 'piece', 'flat');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fulfillment_type') THEN
    CREATE TYPE public.fulfillment_type AS ENUM ('in_store', 'pickup', 'delivery');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'production_stage') THEN
    CREATE TYPE public.production_stage AS ENUM (
      'input', 'label', 'sortir', 'cleaning', 'spotting', 'detailing',
      'cuci', 'kering', 'setrika', 'lipat', 'pengemasan', 'rak_penyimpanan'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'delivery_task_type') THEN
    CREATE TYPE public.delivery_task_type AS ENUM ('pickup', 'delivery');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'delivery_task_status') THEN
    CREATE TYPE public.delivery_task_status AS ENUM (
      'assigned', 'in_progress', 'completed', 'cancelled'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'inventory_movement_type') THEN
    CREATE TYPE public.inventory_movement_type AS ENUM (
      'order_usage', 'void_reversal', 'restock', 'manual_adjust'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'voucher_type') THEN
    CREATE TYPE public.voucher_type AS ENUM ('percent', 'fixed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_status') THEN
    CREATE TYPE public.notification_status AS ENUM ('pending', 'sent', 'failed');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.outlets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NOT NULL,
  address text,
  phone text,
  whatsapp_number text,
  social_links jsonb,
  terms_and_conditions text,
  tax_rate_bps integer NOT NULL DEFAULT 0,
  service_fee integer NOT NULL DEFAULT 0,
  logo_object_key text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT outlets_tax_rate_bps CHECK (tax_rate_bps >= 0 AND tax_rate_bps <= 10000),
  CONSTRAINT outlets_service_fee CHECK (service_fee >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS outlets_org_code_unique
  ON public.outlets (organization_id, code) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS outlets_org_idx ON public.outlets (organization_id);

ALTER TABLE public.memberships
  ADD COLUMN IF NOT EXISTS outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS memberships_outlet_idx ON public.memberships (outlet_id);

CREATE TABLE IF NOT EXISTS public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL,
  name text NOT NULL,
  code text NOT NULL,
  pricing_unit public.pricing_unit NOT NULL,
  unit_price integer NOT NULL,
  workflow_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  estimated_hours integer,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT services_unit_price CHECK (unit_price >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS services_org_code_unique
  ON public.services (organization_id, code) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS services_org_idx ON public.services (organization_id);
CREATE INDEX IF NOT EXISTS services_outlet_idx ON public.services (outlet_id);

CREATE TABLE IF NOT EXISTS public.perfumes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NOT NULL,
  extra_price integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT perfumes_extra_price CHECK (extra_price >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS perfumes_org_code_unique
  ON public.perfumes (organization_id, code) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS perfumes_org_idx ON public.perfumes (organization_id);

CREATE TABLE IF NOT EXISTS public.item_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  sku text NOT NULL,
  category text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS item_catalog_org_sku_unique
  ON public.item_catalog (organization_id, sku) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS item_catalog_org_idx ON public.item_catalog (organization_id);

CREATE TABLE IF NOT EXISTS public.inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE CASCADE,
  name text NOT NULL,
  sku text NOT NULL,
  unit text NOT NULL,
  stock_qty double precision NOT NULL DEFAULT 0,
  min_stock_qty double precision NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS inventory_items_outlet_sku_unique
  ON public.inventory_items (outlet_id, sku) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS inventory_items_org_idx ON public.inventory_items (organization_id);
CREATE INDEX IF NOT EXISTS inventory_items_outlet_idx ON public.inventory_items (outlet_id);

CREATE TABLE IF NOT EXISTS public.service_inventory_usages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  inventory_item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  qty_per_unit double precision NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT service_inventory_usages_qty CHECK (qty_per_unit >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS service_inventory_usages_unique
  ON public.service_inventory_usages (service_id, inventory_item_id);
CREATE INDEX IF NOT EXISTS service_inventory_usages_service_idx
  ON public.service_inventory_usages (service_id);

CREATE TABLE IF NOT EXISTS public.payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_methods_org_code_unique
  ON public.payment_methods (organization_id, code) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS payment_methods_org_idx ON public.payment_methods (organization_id);

CREATE TABLE IF NOT EXISTS public.vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  voucher_type public.voucher_type NOT NULL,
  value integer NOT NULL,
  min_order_amount integer,
  max_discount_amount integer,
  valid_from timestamptz,
  valid_to timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT vouchers_value CHECK (value >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS vouchers_org_code_unique
  ON public.vouchers (organization_id, code) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS vouchers_org_idx ON public.vouchers (organization_id);

CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  whatsapp_number text NOT NULL,
  address text,
  notes text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS customers_org_whatsapp_unique
  ON public.customers (organization_id, whatsapp_number) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS customers_org_name_idx ON public.customers (organization_id, full_name);
CREATE INDEX IF NOT EXISTS customers_outlet_idx ON public.customers (outlet_id);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  order_number text NOT NULL,
  status public.order_status NOT NULL DEFAULT 'received',
  payment_status public.payment_status NOT NULL DEFAULT 'unpaid',
  payment_timing public.payment_timing NOT NULL,
  fulfillment_type public.fulfillment_type NOT NULL DEFAULT 'in_store',
  qr_code_payload text NOT NULL,
  public_token text NOT NULL,
  perfume_id uuid REFERENCES public.perfumes(id) ON DELETE SET NULL,
  voucher_id uuid REFERENCES public.vouchers(id) ON DELETE SET NULL,
  subtotal integer NOT NULL DEFAULT 0,
  discount integer NOT NULL DEFAULT 0,
  tax integer NOT NULL DEFAULT 0,
  service_fee integer NOT NULL DEFAULT 0,
  total integer NOT NULL DEFAULT 0,
  paid_amount integer NOT NULL DEFAULT 0,
  notes text,
  void_reason text,
  rack_code text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS orders_org_number_unique
  ON public.orders (organization_id, order_number);
CREATE UNIQUE INDEX IF NOT EXISTS orders_public_token_unique ON public.orders (public_token);
CREATE INDEX IF NOT EXISTS orders_org_created_idx ON public.orders (organization_id, created_at);
CREATE INDEX IF NOT EXISTS orders_outlet_status_idx ON public.orders (outlet_id, status);
CREATE INDEX IF NOT EXISTS orders_customer_idx ON public.orders (customer_id);

CREATE TABLE IF NOT EXISTS public.order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
  service_name text NOT NULL,
  pricing_unit public.pricing_unit NOT NULL,
  quantity double precision NOT NULL,
  unit_price integer NOT NULL,
  line_total integer NOT NULL,
  workflow_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_lines_quantity CHECK (quantity > 0),
  CONSTRAINT order_lines_unit_price CHECK (unit_price >= 0)
);

CREATE INDEX IF NOT EXISTS order_lines_order_idx ON public.order_lines (order_id);

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_line_id uuid NOT NULL REFERENCES public.order_lines(id) ON DELETE CASCADE,
  item_catalog_id uuid REFERENCES public.item_catalog(id) ON DELETE SET NULL,
  name text NOT NULL,
  sku text,
  photo_object_key text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_items_line_idx ON public.order_items (order_line_id);

CREATE TABLE IF NOT EXISTS public.order_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  payment_method_id uuid NOT NULL REFERENCES public.payment_methods(id) ON DELETE RESTRICT,
  amount integer NOT NULL,
  paid_at timestamptz NOT NULL DEFAULT now(),
  note text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_payments_amount CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS order_payments_order_idx ON public.order_payments (order_id);

CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE CASCADE,
  inventory_item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  movement_type public.inventory_movement_type NOT NULL,
  quantity double precision NOT NULL,
  note text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS inventory_movements_order_item_type_unique
  ON public.inventory_movements (order_id, inventory_item_id, movement_type);
CREATE INDEX IF NOT EXISTS inventory_movements_org_created_idx
  ON public.inventory_movements (organization_id, created_at);
CREATE INDEX IF NOT EXISTS inventory_movements_item_idx
  ON public.inventory_movements (inventory_item_id);

CREATE TABLE IF NOT EXISTS public.production_stage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  stage public.production_stage NOT NULL,
  completed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  rack_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS production_stage_logs_order_stage_unique
  ON public.production_stage_logs (order_id, stage);
CREATE INDEX IF NOT EXISTS production_stage_logs_order_idx
  ON public.production_stage_logs (order_id);

CREATE TABLE IF NOT EXISTS public.delivery_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  courier_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  task_type public.delivery_task_type NOT NULL,
  status public.delivery_task_status NOT NULL DEFAULT 'assigned',
  address text,
  cod_amount integer,
  proof_photo_object_key text,
  notes text,
  completed_at timestamptz,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS delivery_tasks_org_status_idx
  ON public.delivery_tasks (organization_id, status);
CREATE INDEX IF NOT EXISTS delivery_tasks_courier_idx
  ON public.delivery_tasks (courier_user_id, status);
CREATE INDEX IF NOT EXISTS delivery_tasks_order_idx ON public.delivery_tasks (order_id);

CREATE TABLE IF NOT EXISTS public.notification_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  channel text NOT NULL DEFAULT 'whatsapp',
  destination text NOT NULL,
  payload jsonb,
  status public.notification_status NOT NULL DEFAULT 'pending',
  provider_response jsonb,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notification_logs_org_created_idx
  ON public.notification_logs (organization_id, created_at);
CREATE INDEX IF NOT EXISTS notification_logs_order_idx ON public.notification_logs (order_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'outlets_set_updated_at') THEN
    CREATE TRIGGER outlets_set_updated_at BEFORE UPDATE ON public.outlets
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'services_set_updated_at') THEN
    CREATE TRIGGER services_set_updated_at BEFORE UPDATE ON public.services
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'perfumes_set_updated_at') THEN
    CREATE TRIGGER perfumes_set_updated_at BEFORE UPDATE ON public.perfumes
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'item_catalog_set_updated_at') THEN
    CREATE TRIGGER item_catalog_set_updated_at BEFORE UPDATE ON public.item_catalog
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'inventory_items_set_updated_at') THEN
    CREATE TRIGGER inventory_items_set_updated_at BEFORE UPDATE ON public.inventory_items
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'service_inventory_usages_set_updated_at') THEN
    CREATE TRIGGER service_inventory_usages_set_updated_at BEFORE UPDATE ON public.service_inventory_usages
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'payment_methods_set_updated_at') THEN
    CREATE TRIGGER payment_methods_set_updated_at BEFORE UPDATE ON public.payment_methods
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'vouchers_set_updated_at') THEN
    CREATE TRIGGER vouchers_set_updated_at BEFORE UPDATE ON public.vouchers
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'customers_set_updated_at') THEN
    CREATE TRIGGER customers_set_updated_at BEFORE UPDATE ON public.customers
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'orders_set_updated_at') THEN
    CREATE TRIGGER orders_set_updated_at BEFORE UPDATE ON public.orders
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'order_lines_set_updated_at') THEN
    CREATE TRIGGER order_lines_set_updated_at BEFORE UPDATE ON public.order_lines
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'order_items_set_updated_at') THEN
    CREATE TRIGGER order_items_set_updated_at BEFORE UPDATE ON public.order_items
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'delivery_tasks_set_updated_at') THEN
    CREATE TRIGGER delivery_tasks_set_updated_at BEFORE UPDATE ON public.delivery_tasks
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.get_public_receipt(p_token text)
RETURNS TABLE (
  order_number text,
  outlet_name text,
  customer_name text,
  status public.order_status,
  payment_status public.payment_status,
  fulfillment_type public.fulfillment_type,
  subtotal integer,
  discount integer,
  tax integer,
  service_fee integer,
  total integer,
  paid_amount integer,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    o.order_number,
    ot.name AS outlet_name,
    c.full_name AS customer_name,
    o.status,
    o.payment_status,
    o.fulfillment_type,
    o.subtotal,
    o.discount,
    o.tax,
    o.service_fee,
    o.total,
    o.paid_amount,
    o.created_at
  FROM public.orders o
  JOIN public.outlets ot ON ot.id = o.outlet_id
  JOIN public.customers c ON c.id = o.customer_id
  WHERE o.public_token = p_token
    AND o.deleted_at IS NULL
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_public_receipt(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_receipt(text) TO anon, authenticated;

ALTER TABLE public.outlets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perfumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_inventory_usages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_stage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- Generic org-member read / management write helpers via has_org_role
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'outlets' AND policyname = 'outlets_member_select') THEN
    CREATE POLICY outlets_member_select ON public.outlets FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id) AND deleted_at IS NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'outlets' AND policyname = 'outlets_admin_write') THEN
    CREATE POLICY outlets_admin_write ON public.outlets FOR ALL TO authenticated
      USING (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]))
      WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'services' AND policyname = 'services_member_select') THEN
    CREATE POLICY services_member_select ON public.services FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id) AND deleted_at IS NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'services' AND policyname = 'services_admin_write') THEN
    CREATE POLICY services_admin_write ON public.services FOR ALL TO authenticated
      USING (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]))
      WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'perfumes' AND policyname = 'perfumes_member_select') THEN
    CREATE POLICY perfumes_member_select ON public.perfumes FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id) AND deleted_at IS NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'perfumes' AND policyname = 'perfumes_admin_write') THEN
    CREATE POLICY perfumes_admin_write ON public.perfumes FOR ALL TO authenticated
      USING (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]))
      WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'item_catalog' AND policyname = 'item_catalog_member_select') THEN
    CREATE POLICY item_catalog_member_select ON public.item_catalog FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id) AND deleted_at IS NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'item_catalog' AND policyname = 'item_catalog_admin_write') THEN
    CREATE POLICY item_catalog_admin_write ON public.item_catalog FOR ALL TO authenticated
      USING (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]))
      WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'inventory_items' AND policyname = 'inventory_items_member_select') THEN
    CREATE POLICY inventory_items_member_select ON public.inventory_items FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id) AND deleted_at IS NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'inventory_items' AND policyname = 'inventory_items_admin_write') THEN
    CREATE POLICY inventory_items_admin_write ON public.inventory_items FOR ALL TO authenticated
      USING (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]))
      WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'service_inventory_usages' AND policyname = 'service_inventory_usages_member_select') THEN
    CREATE POLICY service_inventory_usages_member_select ON public.service_inventory_usages FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.services s
          WHERE s.id = service_id AND public.is_org_member(s.organization_id)
        )
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'service_inventory_usages' AND policyname = 'service_inventory_usages_admin_write') THEN
    CREATE POLICY service_inventory_usages_admin_write ON public.service_inventory_usages FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.services s
          WHERE s.id = service_id
            AND public.has_org_role(s.organization_id, ARRAY['owner','admin']::public.app_role[])
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.services s
          WHERE s.id = service_id
            AND public.has_org_role(s.organization_id, ARRAY['owner','admin']::public.app_role[])
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'payment_methods' AND policyname = 'payment_methods_member_select') THEN
    CREATE POLICY payment_methods_member_select ON public.payment_methods FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id) AND deleted_at IS NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'payment_methods' AND policyname = 'payment_methods_admin_write') THEN
    CREATE POLICY payment_methods_admin_write ON public.payment_methods FOR ALL TO authenticated
      USING (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]))
      WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'vouchers' AND policyname = 'vouchers_member_select') THEN
    CREATE POLICY vouchers_member_select ON public.vouchers FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id) AND deleted_at IS NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'vouchers' AND policyname = 'vouchers_admin_write') THEN
    CREATE POLICY vouchers_admin_write ON public.vouchers FOR ALL TO authenticated
      USING (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]))
      WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin']::public.app_role[]));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'customers' AND policyname = 'customers_member_select') THEN
    CREATE POLICY customers_member_select ON public.customers FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id) AND deleted_at IS NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'customers' AND policyname = 'customers_staff_write') THEN
    CREATE POLICY customers_staff_write ON public.customers FOR ALL TO authenticated
      USING (
        public.has_org_role(
          organization_id,
          ARRAY['owner','admin','cashier']::public.app_role[]
        )
      )
      WITH CHECK (
        public.has_org_role(
          organization_id,
          ARRAY['owner','admin','cashier']::public.app_role[]
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'orders' AND policyname = 'orders_member_select') THEN
    CREATE POLICY orders_member_select ON public.orders FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id) AND deleted_at IS NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'orders' AND policyname = 'orders_staff_write') THEN
    CREATE POLICY orders_staff_write ON public.orders FOR ALL TO authenticated
      USING (
        public.has_org_role(
          organization_id,
          ARRAY['owner','admin','cashier','workshop','courier']::public.app_role[]
        )
      )
      WITH CHECK (
        public.has_org_role(
          organization_id,
          ARRAY['owner','admin','cashier','workshop','courier']::public.app_role[]
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'order_lines' AND policyname = 'order_lines_member_all') THEN
    CREATE POLICY order_lines_member_all ON public.order_lines FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.orders o
          WHERE o.id = order_id AND public.is_org_member(o.organization_id)
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.orders o
          WHERE o.id = order_id AND public.is_org_member(o.organization_id)
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'order_items' AND policyname = 'order_items_member_all') THEN
    CREATE POLICY order_items_member_all ON public.order_items FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.order_lines ol
          JOIN public.orders o ON o.id = ol.order_id
          WHERE ol.id = order_line_id AND public.is_org_member(o.organization_id)
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.order_lines ol
          JOIN public.orders o ON o.id = ol.order_id
          WHERE ol.id = order_line_id AND public.is_org_member(o.organization_id)
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'order_payments' AND policyname = 'order_payments_member_all') THEN
    CREATE POLICY order_payments_member_all ON public.order_payments FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.orders o
          WHERE o.id = order_id AND public.is_org_member(o.organization_id)
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.orders o
          WHERE o.id = order_id AND public.is_org_member(o.organization_id)
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'inventory_movements' AND policyname = 'inventory_movements_member_select') THEN
    CREATE POLICY inventory_movements_member_select ON public.inventory_movements FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'inventory_movements' AND policyname = 'inventory_movements_staff_insert') THEN
    CREATE POLICY inventory_movements_staff_insert ON public.inventory_movements FOR INSERT TO authenticated
      WITH CHECK (
        public.has_org_role(
          organization_id,
          ARRAY['owner','admin','cashier']::public.app_role[]
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'production_stage_logs' AND policyname = 'production_stage_logs_member_all') THEN
    CREATE POLICY production_stage_logs_member_all ON public.production_stage_logs FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.orders o
          WHERE o.id = order_id AND public.is_org_member(o.organization_id)
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.orders o
          WHERE o.id = order_id
            AND public.has_org_role(
              o.organization_id,
              ARRAY['owner','admin','workshop']::public.app_role[]
            )
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'delivery_tasks' AND policyname = 'delivery_tasks_member_all') THEN
    CREATE POLICY delivery_tasks_member_all ON public.delivery_tasks FOR ALL TO authenticated
      USING (public.is_org_member(organization_id))
      WITH CHECK (
        public.has_org_role(
          organization_id,
          ARRAY['owner','admin','courier','cashier']::public.app_role[]
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'notification_logs' AND policyname = 'notification_logs_member_select') THEN
    CREATE POLICY notification_logs_member_select ON public.notification_logs FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'notification_logs' AND policyname = 'notification_logs_staff_insert') THEN
    CREATE POLICY notification_logs_staff_insert ON public.notification_logs FOR INSERT TO authenticated
      WITH CHECK (
        public.has_org_role(
          organization_id,
          ARRAY['owner','admin','cashier']::public.app_role[]
        )
      );
  END IF;
END
$$;
