import ArchivedException from '#exceptions/archived_exception'
import { permissionLevel, type Permission } from '#services/rbac/permissions'
import type { PermissionTarget } from '#services/rbac/resolve'

const ALLOWED_ON_ARCHIVED_PROJECT = new Set<Permission>([
  'project.manage',
  'project.audit.read',
  'env.history.read',
])
const ALLOWED_ON_ARCHIVED_ENVIRONMENT = new Set<Permission>(['env.history.read'])

export function assertNotArchived(permission: Permission, target?: PermissionTarget) {
  if (target?.project?.archivedAt && !ALLOWED_ON_ARCHIVED_PROJECT.has(permission)) {
    throw ArchivedException.project()
  }
  const environment = target?.environment
  if (
    typeof environment === 'object' &&
    environment.archived &&
    permissionLevel(permission) === 'env' &&
    !ALLOWED_ON_ARCHIVED_ENVIRONMENT.has(permission)
  ) {
    throw ArchivedException.environment(environment.name)
  }
}
