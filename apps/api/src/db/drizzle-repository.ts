import { findAuditLogList } from '../repositories/audit-logs/findAuditLogList'
import { createMember } from '../repositories/members/createMember'
import { deleteMember } from '../repositories/members/deleteMember'
import { findMemberList } from '../repositories/members/findMemberList'
import { updateMember } from '../repositories/members/updateMember'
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
    listAuditLogs: (organizationId, query) => findAuditLogList({ db, organizationId, query }),
  }
}
