import { relations, sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  check,
  index,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

export const appRole = pgEnum('app_role', ['owner', 'admin', 'viewer'])
export const auditAction = pgEnum('audit_action', ['create', 'update', 'delete'])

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
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('memberships_org_user_unique').on(table.organizationId, table.userId),
    index('memberships_user_idx').on(table.userId),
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

export const organizationsRelations = relations(organizations, ({ one, many }) => ({
  updatedByUser: one(users, {
    fields: [organizations.updatedBy],
    references: [users.id],
    relationName: 'organizations_updated_by',
  }),
  memberships: many(memberships),
  auditLogs: many(auditLogs),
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
  auditLogs: many(auditLogs, { relationName: 'audit_logs_actor' }),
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

const dbSchemaEntries = {
  appRole,
  auditAction,
  organizations,
  users,
  memberships,
  auditLogs,
  organizationsRelations,
  usersRelations,
  membershipsRelations,
  auditLogsRelations,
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
export type AuditLogRowDTO = typeof auditLogs.$inferSelect
export type CreateAuditLogRowDTO = typeof auditLogs.$inferInsert
