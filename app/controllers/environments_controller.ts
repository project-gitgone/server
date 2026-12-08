import { revokeLostKeys } from '#services/keyring'
import { audit } from '#services/audit'
import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import Project from '#models/project'
import Environment from '#models/environment'
import { permit, see } from '#abilities/main'
import { findEnvironment, snapshotsOf } from '#services/environments'
import { defaultProtection } from '#services/rbac/environments'
import { createEnvironmentValidator, updateEnvironmentValidator } from '#validators/environment'
import { confirmDeletionValidator } from '#validators/workspace'
import ProjectToken from '#models/project_token'
import { DateTime } from 'luxon'

async function managedProject({ params, bouncer, response }: HttpContext) {
  const project = await Project.findOrFail(params.id)
  if (await bouncer.denies(permit, 'project.environments.manage', { project })) {
    response.forbidden({ message: 'You cannot manage the environments of this project' })
    return null
  }
  return project
}

const canUnprotect = ({ bouncer }: HttpContext, project: Project, name: string) =>
  bouncer.allows(permit, 'env.write', { project, environment: { name, protected: true } })

export default class EnvironmentsController {
  async index({ params, bouncer, response }: HttpContext) {
    const project = await Project.findOrFail(params.id)
    if (await bouncer.denies(see, { project }))
      return response.forbidden({ message: 'Access denied' })

    const environments = await Environment.query().where('project_id', project.id).orderBy('name')
    const stats = await db
      .from('secret_snapshots')
      .where('project_id', project.id)
      .groupBy('environment')
      .select('environment')
      .count('* as total')
      .max('created_at as last_push_at')
    const byName = new Map(stats.map((s) => [s.environment, s]))

    return response.ok(
      environments.map((environment) => ({
        ...environment.serialize(),
        snapshotCount: Number(byName.get(environment.name)?.total ?? 0),
        lastPushAt: byName.get(environment.name)?.last_push_at ?? null,
      }))
    )
  }

  async store(ctx: HttpContext) {
    const { request, auth, response } = ctx
    const project = await managedProject(ctx)
    if (!project) return
    const payload = await request.validateUsing(createEnvironmentValidator)
    if (await findEnvironment(project.id, payload.name)) {
      return response.conflict({ message: 'This environment already exists' })
    }
    const isProtected = payload.protected ?? defaultProtection(payload.name)
    if (
      !isProtected &&
      defaultProtection(payload.name) &&
      !(await canUnprotect(ctx, project, payload.name))
    ) {
      return response.forbidden({ message: `You cannot create "${payload.name}" unprotected` })
    }
    const environment = await Environment.create({
      projectId: project.id,
      name: payload.name,
      protected: isProtected,
      retention: payload.retention ?? null,
    })
    await audit({ auth, request }, 'environments.create', {
      projectId: project.id,
      environment: environment.name,
      details: { protected: environment.protected, retention: environment.retention },
    })
    return response.created(environment)
  }

  async update(ctx: HttpContext) {
    const { request, auth, response } = ctx
    const found = await managedEnvironment(ctx)
    if (!found) return
    const { project, environment } = found
    const payload = await request.validateUsing(updateEnvironmentValidator)
    if (
      payload.protected === false &&
      environment.protected &&
      !(await canUnprotect(ctx, project, environment.name))
    ) {
      return response.forbidden({ message: `You cannot unprotect "${environment.name}"` })
    }
    environment.merge({
      ...(payload.protected !== undefined ? { protected: payload.protected } : {}),
      ...(payload.retention !== undefined ? { retention: payload.retention } : {}),
    })
    await environment.save()
    await audit({ auth, request }, 'environments.update', {
      projectId: project.id,
      environment: environment.name,
      details: { protected: environment.protected, retention: environment.retention },
    })
    const revoked = payload.protected !== undefined ? await revokeLostKeys([project]) : {}
    return response.ok({ ...environment.serialize(), ...revoked })
  }

  async archive(ctx: HttpContext) {
    return setArchived(ctx, true)
  }

  async unarchive(ctx: HttpContext) {
    return setArchived(ctx, false)
  }

  async destroy(ctx: HttpContext) {
    const { request, auth, response } = ctx
    const found = await managedEnvironment(ctx)
    if (!found) return
    const { project, environment } = found
    if (!environment.archivedAt) {
      return response.conflict({
        code: 'NOT_ARCHIVED',
        message: 'Archive the environment before deleting it.',
      })
    }
    const { name } = await request.validateUsing(confirmDeletionValidator)
    if (name !== environment.name) {
      return response.unprocessableEntity({
        code: 'NAME_MISMATCH',
        message: 'The name does not match the environment.',
      })
    }
    await db.transaction(async (trx) => {
      await snapshotsOf(project.id, environment.name).useTransaction(trx).delete()
      await ProjectToken.query({ client: trx })
        .where('project_id', project.id)
        .where('environment', environment.name)
        .delete()
      await environment.useTransaction(trx).delete()
    })
    await audit({ auth, request }, 'environments.delete', {
      projectId: project.id,
      environment: environment.name,
    })
    return response.noContent()
  }
}

async function managedEnvironment(ctx: HttpContext) {
  const project = await managedProject(ctx)
  if (!project) return null
  const environment = await Environment.query()
    .where('id', ctx.params.environmentId)
    .where('project_id', project.id)
    .firstOrFail()
  return { project, environment }
}

async function setArchived(ctx: HttpContext, archived: boolean) {
  const { request, auth, response } = ctx
  const found = await managedEnvironment(ctx)
  if (!found) return
  const { project, environment } = found
  if (!!environment.archivedAt !== archived) {
    environment.archivedAt = archived ? DateTime.now() : null
    await environment.save()
    await audit({ auth, request }, archived ? 'environments.archive' : 'environments.unarchive', {
      projectId: project.id,
      environment: environment.name,
    })
  }
  return response.ok(environment)
}
