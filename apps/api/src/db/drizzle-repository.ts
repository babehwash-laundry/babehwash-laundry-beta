import { createDrizzleCustomersRepository } from '../repositories/customers/createDrizzleCustomersRepository'
import { createDrizzleDeliveriesRepository } from '../repositories/deliveries/drizzle'
import { findAuditLogList } from '../repositories/audit-logs/findAuditLogList'
import { acceptInvitation } from '../repositories/invitations/acceptInvitation'
import { createInvitation } from '../repositories/invitations/createInvitation'
import { listPendingInvitationsByEmail } from '../repositories/invitations/listPendingInvitationsByEmail'
import { createMember } from '../repositories/members/createMember'
import { deleteMember } from '../repositories/members/deleteMember'
import { findMemberList } from '../repositories/members/findMemberList'
import { findMembershipOutletBindings } from '../repositories/members/findMembershipOutletBindings'
import { updateMember } from '../repositories/members/updateMember'
import { createNotificationLog } from '../repositories/notifications/createNotificationLog'
import { findNotificationLogListByOrder } from '../repositories/notifications/findNotificationLogListByOrder'
import { findOrderReceiptContext } from '../repositories/notifications/findOrderReceiptContext'
import { createDrizzleOrdersRepository } from '../repositories/orders/createDrizzleOrdersRepository'
import { createOrganization } from '../repositories/organizations/createOrganization'
import { setActiveOrganization } from '../repositories/organizations/setActiveOrganization'
import { createDrizzleProductionRepository } from '../repositories/production/drizzle'
import {
  getOrganizationSetupPending,
  getOrganizationSetupStatus,
  runOrganizationSetupStep,
} from '../repositories/setup/workspaceSetup'
import { findMemberAvatarByUser } from '../repositories/users/findMemberAvatarByUser'
import { findUserAvatarById } from '../repositories/users/findUserAvatarById'
import { updateUserAvatarObjectKey } from '../repositories/users/updateUserAvatarObjectKey'
import { updateUserProfile } from '../repositories/users/updateUserProfile'
import type { Database } from './client'
import type { AppRepository } from './types'

export function createDrizzleRepository(db: Database): AppRepository {
  return {
    getUserAvatar: (userId) => findUserAvatarById({ db, userId }),
    getOrganizationMemberAvatar: (organizationId, userId) =>
      findMemberAvatarByUser({ db, organizationId, userId }),
    updateUserProfile: (userId, input, actor) => updateUserProfile({ db, userId, input, actor }),
    setUserAvatarObjectKey: (userId, objectKey, actor) =>
      updateUserAvatarObjectKey({ db, userId, objectKey, actor }),
    listMembers: (organizationId) => findMemberList({ db, organizationId }),
    createMember: (organizationId, input, actor) =>
      createMember({ db, organizationId, input, actor }),
    updateMember: (organizationId, memberId, input, actor) =>
      updateMember({ db, organizationId, memberId, input, actor }),
    deleteMember: (organizationId, memberId, actor) =>
      deleteMember({ db, organizationId, memberId, actor }),
    listMembershipOutletBindings: (userId) => findMembershipOutletBindings({ db, userId }),
    createOrganization: (params) => createOrganization({ db, ...params }),
    setActiveOrganization: (params) => setActiveOrganization({ db, ...params }),
    getOrganizationSetupPending: (organizationId) =>
      getOrganizationSetupPending({ db, organizationId }),
    getOrganizationSetupStatus: (organizationId) =>
      getOrganizationSetupStatus({ db, organizationId }),
    runOrganizationSetupStep: (params) => runOrganizationSetupStep({ db, ...params }),
    createInvitation: (params) => createInvitation({ db, ...params }),
    listPendingInvitationsByEmail: (email) => listPendingInvitationsByEmail({ db, email }),
    acceptInvitation: (params) => acceptInvitation({ db, ...params }),
    listAuditLogs: (organizationId, query) => findAuditLogList({ db, organizationId, query }),
    customers: createDrizzleCustomersRepository(db),
    orders: createDrizzleOrdersRepository(db),
    production: createDrizzleProductionRepository(db),
    deliveries: createDrizzleDeliveriesRepository(db),
    notifications: {
      createNotificationLog: (input) => createNotificationLog({ db, input }),
      listNotificationLogsByOrder: (organizationId, orderId) =>
        findNotificationLogListByOrder({ db, organizationId, orderId }),
      findOrderReceiptContext: (organizationId, orderId) =>
        findOrderReceiptContext({ db, organizationId, orderId }),
    },
  }
}
