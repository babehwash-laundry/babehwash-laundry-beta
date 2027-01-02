import type { OrganizationSetupState } from '@babehwash-laundry-beta/shared/contracts'
import { relations, sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

export const appRole = pgEnum('app_role', [
  'owner',
  'admin',
  'cashier',
  'workshop',
  'courier',
  'viewer',
])
export const auditAction = pgEnum('audit_action', ['create', 'update', 'delete'])

export const orderStatus = pgEnum('order_status', [
  'draft',
  'received',
  'in_production',
  'ready',
  'out_for_delivery',
  'completed',
  'void_pending',
  'voided',
])

export const paymentTiming = pgEnum('payment_timing', ['pay_now', 'down_payment', 'pay_later'])
export const paymentStatus = pgEnum('payment_status', ['unpaid', 'partial', 'paid', 'refunded'])
export const pricingUnit = pgEnum('pricing_unit', ['kg', 'piece', 'flat'])
export const fulfillmentType = pgEnum('fulfillment_type', ['in_store', 'pickup', 'delivery'])

export const productionStage = pgEnum('production_stage', [
  'input',
  'label',
  'sortir',
  'cleaning',
  'spotting',
  'detailing',
  'cuci',
  'kering',
  'setrika',
  'lipat',
  'pengemasan',
  'rak_penyimpanan',
])

export const deliveryTaskType = pgEnum('delivery_task_type', ['pickup', 'delivery'])
export const deliveryTaskStatus = pgEnum('delivery_task_status', [
  'assigned',
  'in_progress',
  'completed',
  'cancelled',
])

export const inventoryMovementType = pgEnum('inventory_movement_type', [
  'order_usage',
  'void_reversal',
  'restock',
  'manual_adjust',
])

export const voucherType = pgEnum('voucher_type', ['percent', 'fixed'])
export const notificationStatus = pgEnum('notification_status', ['pending', 'sent', 'failed'])

function createdAt() {
  return timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}

function updatedAt() {
  return timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}

export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    currency: text('currency').notNull().default('IDR'),
    currencyScale: smallint('currency_scale').notNull().default(0),
    setupState: jsonb('setup_state').$type<OrganizationSetupState | null>(),
    updatedBy: uuid('updated_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check('organizations_currency_code', sql`char_length(${table.currency}) = 3`),
    check(
      'organizations_currency_scale',
      sql`${table.currencyScale} >= 0 and ${table.currencyScale} <= 4`,
    ),
  ],
)

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey(),
    email: text('email').notNull(),
    fullName: text('full_name'),
    avatarPreset: text('avatar_preset').notNull().default('preset-01'),
    avatarObjectKey: text('avatar_object_key'),
    activeOrganizationId: uuid('active_organization_id').references(() => organizations.id, {
      onDelete: 'set null',
    }),
    updatedBy: uuid('updated_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      'users_avatar_preset_valid',
      sql`${table.avatarPreset} in ('preset-01', 'preset-02', 'preset-03', 'preset-04', 'preset-05', 'preset-06', 'preset-07', 'preset-08', 'preset-09', 'preset-10', 'preset-11', 'preset-12', 'preset-13', 'preset-14', 'preset-15')`,
    ),
  ],
)

export const outlets = pgTable(
  'outlets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    code: text('code').notNull(),
    address: text('address'),
    phone: text('phone'),
    whatsappNumber: text('whatsapp_number'),
    socialLinks: jsonb('social_links').$type<Record<string, string> | null>(),
    termsAndConditions: text('terms_and_conditions'),
    taxRateBps: integer('tax_rate_bps').notNull().default(0),
    serviceFee: integer('service_fee').notNull().default(0),
    logoObjectKey: text('logo_object_key'),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('outlets_org_code_unique')
      .on(table.organizationId, table.code)
      .where(sql`${table.deletedAt} is null`),
    index('outlets_org_idx').on(table.organizationId),
    check('outlets_tax_rate_bps', sql`${table.taxRateBps} >= 0 and ${table.taxRateBps} <= 10000`),
    check('outlets_service_fee', sql`${table.serviceFee} >= 0`),
  ],
)

export const memberships = pgTable(
  'memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: appRole('role').notNull(),
    outletId: uuid('outlet_id').references(() => outlets.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('memberships_org_user_unique').on(table.organizationId, table.userId),
    index('memberships_user_idx').on(table.userId),
    index('memberships_outlet_idx').on(table.outletId),
  ],
)

export const organizationInvitations = pgTable(
  'organization_invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    tokenHash: text('token_hash').notNull(),
    role: appRole('role').notNull(),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('organization_invitations_token_hash_unique').on(table.tokenHash),
    uniqueIndex('organization_invitations_org_email_pending_unique')
      .on(table.organizationId, table.email)
      .where(sql`${table.acceptedAt} is null`),
    index('organization_invitations_org_idx').on(table.organizationId),
    index('organization_invitations_email_idx').on(table.email),
  ],
)

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'cascade',
    }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email'),
    actorFullName: text('actor_full_name'),
    action: auditAction('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    beforeData: jsonb('before_data').$type<Record<string, unknown> | null>(),
    afterData: jsonb('after_data').$type<Record<string, unknown> | null>(),
    metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
    createdAt: createdAt(),
  },
  (table) => [
    index('audit_logs_org_created_idx').on(table.organizationId, table.createdAt),
    index('audit_logs_org_entity_idx').on(table.organizationId, table.entityType, table.entityId),
    index('audit_logs_actor_idx').on(table.actorUserId, table.createdAt),
  ],
)

export const services = pgTable(
  'services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id').references(() => outlets.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    code: text('code').notNull(),
    pricingUnit: pricingUnit('pricing_unit').notNull(),
    unitPrice: integer('unit_price').notNull(),
    workflowSteps: jsonb('workflow_steps').$type<string[]>().notNull().default([]),
    estimatedHours: integer('estimated_hours'),
    termsAndConditions: text('terms_and_conditions'),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('services_org_code_unique')
      .on(table.organizationId, table.code)
      .where(sql`${table.deletedAt} is null`),
    index('services_org_idx').on(table.organizationId),
    index('services_outlet_idx').on(table.outletId),
    check('services_unit_price', sql`${table.unitPrice} >= 0`),
  ],
)

export const perfumes = pgTable(
  'perfumes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    code: text('code').notNull(),
    extraPrice: integer('extra_price').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('perfumes_org_code_unique')
      .on(table.organizationId, table.code)
      .where(sql`${table.deletedAt} is null`),
    index('perfumes_org_idx').on(table.organizationId),
    check('perfumes_extra_price', sql`${table.extraPrice} >= 0`),
  ],
)

export const itemCatalog = pgTable(
  'item_catalog',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    sku: text('sku').notNull(),
    category: text('category'),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('item_catalog_org_sku_unique')
      .on(table.organizationId, table.sku)
      .where(sql`${table.deletedAt} is null`),
    index('item_catalog_org_idx').on(table.organizationId),
  ],
)

export const inventoryItems = pgTable(
  'inventory_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    sku: text('sku').notNull(),
    unit: text('unit').notNull(),
    stockQty: doublePrecision('stock_qty').notNull().default(0),
    minStockQty: doublePrecision('min_stock_qty').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('inventory_items_outlet_sku_unique')
      .on(table.outletId, table.sku)
      .where(sql`${table.deletedAt} is null`),
    index('inventory_items_org_idx').on(table.organizationId),
    index('inventory_items_outlet_idx').on(table.outletId),
  ],
)

export const serviceInventoryUsages = pgTable(
  'service_inventory_usages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    inventoryItemId: uuid('inventory_item_id')
      .notNull()
      .references(() => inventoryItems.id, { onDelete: 'cascade' }),
    qtyPerUnit: doublePrecision('qty_per_unit').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('service_inventory_usages_unique').on(table.serviceId, table.inventoryItemId),
    index('service_inventory_usages_service_idx').on(table.serviceId),
    check('service_inventory_usages_qty', sql`${table.qtyPerUnit} >= 0`),
  ],
)

export const paymentMethods = pgTable(
  'payment_methods',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    code: text('code').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('payment_methods_org_code_unique')
      .on(table.organizationId, table.code)
      .where(sql`${table.deletedAt} is null`),
    index('payment_methods_org_idx').on(table.organizationId),
  ],
)

export const vouchers = pgTable(
  'vouchers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    voucherType: voucherType('voucher_type').notNull(),
    value: integer('value').notNull(),
    minOrderAmount: integer('min_order_amount'),
    maxDiscountAmount: integer('max_discount_amount'),
    validFrom: timestamp('valid_from', { withTimezone: true }),
    validTo: timestamp('valid_to', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('vouchers_org_code_unique')
      .on(table.organizationId, table.code)
      .where(sql`${table.deletedAt} is null`),
    index('vouchers_org_idx').on(table.organizationId),
    check('vouchers_value', sql`${table.value} >= 0`),
  ],
)

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id').references(() => outlets.id, { onDelete: 'set null' }),
    fullName: text('full_name').notNull(),
    whatsappNumber: text('whatsapp_number').notNull(),
    address: text('address'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('customers_org_whatsapp_unique')
      .on(table.organizationId, table.whatsappNumber)
      .where(sql`${table.deletedAt} is null`),
    index('customers_org_name_idx').on(table.organizationId, table.fullName),
    index('customers_outlet_idx').on(table.outletId),
  ],
)

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    orderNumber: text('order_number').notNull(),
    status: orderStatus('status').notNull().default('received'),
    paymentStatus: paymentStatus('payment_status').notNull().default('unpaid'),
    paymentTiming: paymentTiming('payment_timing').notNull(),
    fulfillmentType: fulfillmentType('fulfillment_type').notNull().default('in_store'),
    qrCodePayload: text('qr_code_payload').notNull(),
    publicToken: text('public_token').notNull(),
    perfumeId: uuid('perfume_id').references(() => perfumes.id, { onDelete: 'set null' }),
    voucherId: uuid('voucher_id').references(() => vouchers.id, { onDelete: 'set null' }),
    subtotal: integer('subtotal').notNull().default(0),
    discount: integer('discount').notNull().default(0),
    tax: integer('tax').notNull().default(0),
    serviceFee: integer('service_fee').notNull().default(0),
    total: integer('total').notNull().default(0),
    paidAmount: integer('paid_amount').notNull().default(0),
    notes: text('notes'),
    voidReason: text('void_reason'),
    rackCode: text('rack_code'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('orders_org_number_unique').on(table.organizationId, table.orderNumber),
    uniqueIndex('orders_public_token_unique').on(table.publicToken),
    index('orders_org_created_idx').on(table.organizationId, table.createdAt),
    index('orders_outlet_status_idx').on(table.outletId, table.status),
    index('orders_customer_idx').on(table.customerId),
  ],
)

export const orderLines = pgTable(
  'order_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'restrict' }),
    serviceName: text('service_name').notNull(),
    pricingUnit: pricingUnit('pricing_unit').notNull(),
    quantity: doublePrecision('quantity').notNull(),
    unitPrice: integer('unit_price').notNull(),
    lineTotal: integer('line_total').notNull(),
    workflowSteps: jsonb('workflow_steps').$type<string[]>().notNull().default([]),
    termsAndConditions: text('terms_and_conditions'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('order_lines_order_idx').on(table.orderId),
    check('order_lines_quantity', sql`${table.quantity} > 0`),
    check('order_lines_unit_price', sql`${table.unitPrice} >= 0`),
  ],
)

export const orderItems = pgTable(
  'order_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderLineId: uuid('order_line_id')
      .notNull()
      .references(() => orderLines.id, { onDelete: 'cascade' }),
    itemCatalogId: uuid('item_catalog_id').references(() => itemCatalog.id, {
      onDelete: 'set null',
    }),
    name: text('name').notNull(),
    sku: text('sku'),
    photoObjectKey: text('photo_object_key'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('order_items_line_idx').on(table.orderLineId)],
)

export const orderPayments = pgTable(
  'order_payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    paymentMethodId: uuid('payment_method_id')
      .notNull()
      .references(() => paymentMethods.id, { onDelete: 'restrict' }),
    amount: integer('amount').notNull(),
    paidAt: timestamp('paid_at', { withTimezone: true }).notNull().defaultNow(),
    note: text('note'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    index('order_payments_order_idx').on(table.orderId),
    check('order_payments_amount', sql`${table.amount} > 0`),
  ],
)

export const inventoryMovements = pgTable(
  'inventory_movements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'cascade' }),
    inventoryItemId: uuid('inventory_item_id')
      .notNull()
      .references(() => inventoryItems.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    movementType: inventoryMovementType('movement_type').notNull(),
    quantity: doublePrecision('quantity').notNull(),
    note: text('note'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('inventory_movements_order_item_type_unique').on(
      table.orderId,
      table.inventoryItemId,
      table.movementType,
    ),
    index('inventory_movements_org_created_idx').on(table.organizationId, table.createdAt),
    index('inventory_movements_item_idx').on(table.inventoryItemId),
  ],
)

export const productionStageLogs = pgTable(
  'production_stage_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    stage: productionStage('stage').notNull(),
    completedBy: uuid('completed_by').references(() => users.id, { onDelete: 'set null' }),
    completedAt: timestamp('completed_at', { withTimezone: true }).notNull().defaultNow(),
    rackCode: text('rack_code'),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('production_stage_logs_order_stage_unique').on(table.orderId, table.stage),
    index('production_stage_logs_order_idx').on(table.orderId),
  ],
)

export const deliveryTasks = pgTable(
  'delivery_tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    courierUserId: uuid('courier_user_id').references(() => users.id, { onDelete: 'set null' }),
    taskType: deliveryTaskType('task_type').notNull(),
    status: deliveryTaskStatus('status').notNull().default('assigned'),
    address: text('address'),
    codAmount: integer('cod_amount'),
    proofPhotoObjectKey: text('proof_photo_object_key'),
    notes: text('notes'),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('delivery_tasks_org_status_idx').on(table.organizationId, table.status),
    index('delivery_tasks_courier_idx').on(table.courierUserId, table.status),
    index('delivery_tasks_order_idx').on(table.orderId),
  ],
)

export const notificationLogs = pgTable(
  'notification_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    channel: text('channel').notNull().default('whatsapp'),
    destination: text('destination').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown> | null>(),
    status: notificationStatus('status').notNull().default('pending'),
    providerResponse: jsonb('provider_response').$type<Record<string, unknown> | null>(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    index('notification_logs_org_created_idx').on(table.organizationId, table.createdAt),
    index('notification_logs_order_idx').on(table.orderId),
  ],
)

export const organizationsRelations = relations(organizations, ({ one, many }) => ({
  updatedByUser: one(users, {
    fields: [organizations.updatedBy],
    references: [users.id],
    relationName: 'organizations_updated_by',
  }),
  memberships: many(memberships),
  organizationInvitations: many(organizationInvitations),
  auditLogs: many(auditLogs),
  outlets: many(outlets),
  services: many(services),
  perfumes: many(perfumes),
  itemCatalog: many(itemCatalog),
  inventoryItems: many(inventoryItems),
  paymentMethods: many(paymentMethods),
  vouchers: many(vouchers),
  customers: many(customers),
  orders: many(orders),
  deliveryTasks: many(deliveryTasks),
  notificationLogs: many(notificationLogs),
}))

export const usersRelations = relations(users, ({ one, many }) => ({
  activeOrganization: one(organizations, {
    fields: [users.activeOrganizationId],
    references: [organizations.id],
  }),
  updatedByUser: one(users, {
    fields: [users.updatedBy],
    references: [users.id],
    relationName: 'users_updated_by',
  }),
  memberships: many(memberships),
  organizationInvitations: many(organizationInvitations, {
    relationName: 'organization_invitations_invited_by',
  }),
  auditLogs: many(auditLogs, { relationName: 'audit_logs_actor' }),
}))

export const outletsRelations = relations(outlets, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [outlets.organizationId],
    references: [organizations.id],
  }),
  memberships: many(memberships),
  services: many(services),
  inventoryItems: many(inventoryItems),
  customers: many(customers),
  orders: many(orders),
  deliveryTasks: many(deliveryTasks),
}))

export const membershipsRelations = relations(memberships, ({ one }) => ({
  organization: one(organizations, {
    fields: [memberships.organizationId],
    references: [organizations.id],
  }),
  user: one(users, {
    fields: [memberships.userId],
    references: [users.id],
  }),
  outlet: one(outlets, {
    fields: [memberships.outletId],
    references: [outlets.id],
  }),
  createdByUser: one(users, {
    fields: [memberships.createdBy],
    references: [users.id],
    relationName: 'memberships_created_by',
  }),
  updatedByUser: one(users, {
    fields: [memberships.updatedBy],
    references: [users.id],
    relationName: 'memberships_updated_by',
  }),
}))

export const organizationInvitationsRelations = relations(organizationInvitations, ({ one }) => ({
  organization: one(organizations, {
    fields: [organizationInvitations.organizationId],
    references: [organizations.id],
  }),
  invitedByUser: one(users, {
    fields: [organizationInvitations.invitedBy],
    references: [users.id],
    relationName: 'organization_invitations_invited_by',
  }),
}))

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  organization: one(organizations, {
    fields: [auditLogs.organizationId],
    references: [organizations.id],
  }),
  actor: one(users, {
    fields: [auditLogs.actorUserId],
    references: [users.id],
    relationName: 'audit_logs_actor',
  }),
}))

export const servicesRelations = relations(services, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [services.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [services.outletId],
    references: [outlets.id],
  }),
  usages: many(serviceInventoryUsages),
  orderLines: many(orderLines),
}))

export const perfumesRelations = relations(perfumes, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [perfumes.organizationId],
    references: [organizations.id],
  }),
  orders: many(orders),
}))

export const itemCatalogRelations = relations(itemCatalog, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [itemCatalog.organizationId],
    references: [organizations.id],
  }),
  orderItems: many(orderItems),
}))

export const inventoryItemsRelations = relations(inventoryItems, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [inventoryItems.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [inventoryItems.outletId],
    references: [outlets.id],
  }),
  usages: many(serviceInventoryUsages),
  movements: many(inventoryMovements),
}))

export const serviceInventoryUsagesRelations = relations(serviceInventoryUsages, ({ one }) => ({
  service: one(services, {
    fields: [serviceInventoryUsages.serviceId],
    references: [services.id],
  }),
  inventoryItem: one(inventoryItems, {
    fields: [serviceInventoryUsages.inventoryItemId],
    references: [inventoryItems.id],
  }),
}))

export const paymentMethodsRelations = relations(paymentMethods, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [paymentMethods.organizationId],
    references: [organizations.id],
  }),
  payments: many(orderPayments),
}))

export const vouchersRelations = relations(vouchers, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [vouchers.organizationId],
    references: [organizations.id],
  }),
  orders: many(orders),
}))

export const customersRelations = relations(customers, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [customers.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [customers.outletId],
    references: [outlets.id],
  }),
  orders: many(orders),
}))

export const ordersRelations = relations(orders, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [orders.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [orders.outletId],
    references: [outlets.id],
  }),
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id],
  }),
  perfume: one(perfumes, {
    fields: [orders.perfumeId],
    references: [perfumes.id],
  }),
  voucher: one(vouchers, {
    fields: [orders.voucherId],
    references: [vouchers.id],
  }),
  lines: many(orderLines),
  payments: many(orderPayments),
  movements: many(inventoryMovements),
  productionLogs: many(productionStageLogs),
  deliveryTasks: many(deliveryTasks),
  notificationLogs: many(notificationLogs),
}))

export const orderLinesRelations = relations(orderLines, ({ one, many }) => ({
  order: one(orders, {
    fields: [orderLines.orderId],
    references: [orders.id],
  }),
  service: one(services, {
    fields: [orderLines.serviceId],
    references: [services.id],
  }),
  items: many(orderItems),
}))

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  orderLine: one(orderLines, {
    fields: [orderItems.orderLineId],
    references: [orderLines.id],
  }),
  catalogItem: one(itemCatalog, {
    fields: [orderItems.itemCatalogId],
    references: [itemCatalog.id],
  }),
}))

export const orderPaymentsRelations = relations(orderPayments, ({ one }) => ({
  order: one(orders, {
    fields: [orderPayments.orderId],
    references: [orders.id],
  }),
  paymentMethod: one(paymentMethods, {
    fields: [orderPayments.paymentMethodId],
    references: [paymentMethods.id],
  }),
}))

export const inventoryMovementsRelations = relations(inventoryMovements, ({ one }) => ({
  organization: one(organizations, {
    fields: [inventoryMovements.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [inventoryMovements.outletId],
    references: [outlets.id],
  }),
  inventoryItem: one(inventoryItems, {
    fields: [inventoryMovements.inventoryItemId],
    references: [inventoryItems.id],
  }),
  order: one(orders, {
    fields: [inventoryMovements.orderId],
    references: [orders.id],
  }),
}))

export const productionStageLogsRelations = relations(productionStageLogs, ({ one }) => ({
  order: one(orders, {
    fields: [productionStageLogs.orderId],
    references: [orders.id],
  }),
  completedByUser: one(users, {
    fields: [productionStageLogs.completedBy],
    references: [users.id],
  }),
}))

export const deliveryTasksRelations = relations(deliveryTasks, ({ one }) => ({
  organization: one(organizations, {
    fields: [deliveryTasks.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [deliveryTasks.outletId],
    references: [outlets.id],
  }),
  order: one(orders, {
    fields: [deliveryTasks.orderId],
    references: [orders.id],
  }),
  courier: one(users, {
    fields: [deliveryTasks.courierUserId],
    references: [users.id],
  }),
}))

export const notificationLogsRelations = relations(notificationLogs, ({ one }) => ({
  organization: one(organizations, {
    fields: [notificationLogs.organizationId],
    references: [organizations.id],
  }),
  order: one(orders, {
    fields: [notificationLogs.orderId],
    references: [orders.id],
  }),
}))

const dbSchemaEntries = {
  appRole,
  auditAction,
  orderStatus,
  paymentTiming,
  paymentStatus,
  pricingUnit,
  fulfillmentType,
  productionStage,
  deliveryTaskType,
  deliveryTaskStatus,
  inventoryMovementType,
  voucherType,
  notificationStatus,
  organizations,
  users,
  outlets,
  memberships,
  organizationInvitations,
  auditLogs,
  services,
  perfumes,
  itemCatalog,
  inventoryItems,
  serviceInventoryUsages,
  paymentMethods,
  vouchers,
  customers,
  orders,
  orderLines,
  orderItems,
  orderPayments,
  inventoryMovements,
  productionStageLogs,
  deliveryTasks,
  notificationLogs,
  organizationsRelations,
  usersRelations,
  outletsRelations,
  membershipsRelations,
  organizationInvitationsRelations,
  auditLogsRelations,
  servicesRelations,
  perfumesRelations,
  itemCatalogRelations,
  inventoryItemsRelations,
  serviceInventoryUsagesRelations,
  paymentMethodsRelations,
  vouchersRelations,
  customersRelations,
  ordersRelations,
  orderLinesRelations,
  orderItemsRelations,
  orderPaymentsRelations,
  inventoryMovementsRelations,
  productionStageLogsRelations,
  deliveryTasksRelations,
  notificationLogsRelations,
}

export type DbSchema = typeof dbSchemaEntries & {
  readonly dbSchema: DbSchema
}

export const dbSchema: DbSchema = Object.defineProperty({ ...dbSchemaEntries }, 'dbSchema', {
  enumerable: false,
  get: (): DbSchema => dbSchema,
}) as DbSchema

export type OrganizationRowDTO = typeof organizations.$inferSelect
export type CreateOrganizationRowDTO = typeof organizations.$inferInsert
export type UserRowDTO = typeof users.$inferSelect
export type CreateUserRowDTO = typeof users.$inferInsert
export type MembershipRowDTO = typeof memberships.$inferSelect
export type CreateMembershipRowDTO = typeof memberships.$inferInsert
export type OrganizationInvitationRowDTO = typeof organizationInvitations.$inferSelect
export type CreateOrganizationInvitationRowDTO = typeof organizationInvitations.$inferInsert
export type AuditLogRowDTO = typeof auditLogs.$inferSelect
export type CreateAuditLogRowDTO = typeof auditLogs.$inferInsert
export type OutletRowDTO = typeof outlets.$inferSelect
export type ServiceRowDTO = typeof services.$inferSelect
export type PerfumeRowDTO = typeof perfumes.$inferSelect
export type ItemCatalogRowDTO = typeof itemCatalog.$inferSelect
export type InventoryItemRowDTO = typeof inventoryItems.$inferSelect
export type CustomerRowDTO = typeof customers.$inferSelect
export type OrderRowDTO = typeof orders.$inferSelect
export type OrderLineRowDTO = typeof orderLines.$inferSelect
export type OrderItemRowDTO = typeof orderItems.$inferSelect
export type OrderPaymentRowDTO = typeof orderPayments.$inferSelect
export type InventoryMovementRowDTO = typeof inventoryMovements.$inferSelect
export type ProductionStageLogRowDTO = typeof productionStageLogs.$inferSelect
export type DeliveryTaskRowDTO = typeof deliveryTasks.$inferSelect
export type NotificationLogRowDTO = typeof notificationLogs.$inferSelect
