import Environment from '#models/environment'
import SecretExposure from '#models/secret_exposure'
import SecretSnapshot from '#models/secret_snapshot'
import User from '#models/user'

async function latestVersions(projectId: string, environments?: string[]) {
  const query = SecretSnapshot.query()
    .where('project_id', projectId)
    .groupBy('environment')
    .select('environment')
    .max('version as latest')
  if (environments) query.whereIn('environment', environments)
  const rows = await query
  return rows.map((row) => ({
    environment: row.environment,
    version: Number(row.$extras.latest),
  }))
}

export async function projectKeyEnvironments(projectId: string) {
  const separated = await Environment.query()
    .where('project_id', projectId)
    .whereNotNull('key_version')
    .select('name')
  const names = new Set(separated.map((environment) => environment.name))
  const versions = await latestVersions(projectId)
  return versions.filter((entry) => !names.has(entry.environment)).map((entry) => entry.environment)
}

export async function recordExposures(
  projectId: string,
  environments: string[],
  userIds: string[]
) {
  if (environments.length === 0 || userIds.length === 0) return
  const users = await User.query().whereIn('id', userIds).select('id', 'email')
  const versions = await latestVersions(projectId, environments)
  const rows = users.flatMap((user) =>
    versions.map((entry) => ({
      projectId,
      environment: entry.environment,
      userId: user.id,
      userLabel: user.email,
      version: entry.version,
    }))
  )
  if (rows.length > 0) await SecretExposure.createMany(rows)
}

export const openExposures = (projectId: string, environment: string) =>
  SecretExposure.query()
    .where('project_id', projectId)
    .where('environment', environment)
    .whereNull('resolved_at')
    .orderBy('version')
