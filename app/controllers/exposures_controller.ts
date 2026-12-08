import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { DateTime } from 'luxon'
import Project from '#models/project'
import { permit } from '#abilities/main'
import { audit } from '#services/audit'
import { environmentRef } from '#services/environments'
import { openExposures } from '#services/exposures'
import { isEnvironmentName } from '#validators/environment'

const resolveExposuresValidator = vine.compile(
  vine.object({ ids: vine.array(vine.number().withoutDecimals().positive()).minLength(1) })
)

async function target({ params, response }: HttpContext) {
  if (!isEnvironmentName(params.environment)) {
    response.badRequest({ message: 'Invalid environment name' })
    return null
  }
  const project = await Project.findOrFail(params.id)
  return { project, environment: await environmentRef(project.id, params.environment) }
}

export default class ExposuresController {
  async index(ctx: HttpContext) {
    const resolved = await target(ctx)
    if (!resolved) return
    if (await ctx.bouncer.denies(permit, 'env.read', resolved)) {
      return ctx.response.forbidden({ message: 'Access denied' })
    }
    const exposures = await openExposures(resolved.project.id, resolved.environment.name)
    return ctx.response.ok(
      exposures.map((exposure) => ({
        id: exposure.id,
        user: exposure.userLabel,
        version: exposure.version,
        since: exposure.createdAt,
      }))
    )
  }

  async resolve(ctx: HttpContext) {
    const resolved = await target(ctx)
    if (!resolved) return
    if (
      (await ctx.bouncer.denies(permit, 'env.read', resolved)) ||
      (await ctx.bouncer.denies(permit, 'env.write', resolved))
    ) {
      return ctx.response.forbidden({ message: 'Access denied' })
    }
    const { ids } = await ctx.request.validateUsing(resolveExposuresValidator)
    const resolvedCount = await openExposures(resolved.project.id, resolved.environment.name)
      .whereIn('id', ids)
      .update({ resolved_at: DateTime.now().toSQL() })
    await audit(ctx, 'exposures.resolve', {
      projectId: resolved.project.id,
      environment: resolved.environment.name,
      details: { count: Number(resolvedCount[0] ?? 0) },
    })
    return ctx.response.ok({ resolved: Number(resolvedCount[0] ?? 0) })
  }
}
